import { getFirestoreDb } from "@/lib/firebase-admin";
import {
  COLLECTIONS,
  docToInvoice,
  docToProduct,
  docToWorkJob,
  type DbWorkJob,
  type DbWorkJobInvoiceSummary,
  type DbWorkJobItem,
} from "@/lib/db-types";
import {
  fetchDocsByIds,
  generateId,
  readSequenceCounter,
} from "@/lib/db/counters";
import { HttpAppError } from "@/lib/db/errors";

export interface WorkJobItemInput {
  productId?: string | null;
  itemName: string;
  sku?: string | null;
  quantity: number;
  unitPrice: number;
  gstRate: number;
}

export async function listWorkJobs(options?: {
  unbilledCompletedOnly?: boolean;
  orderByField?: "deadline" | "createdAt" | "completedAt";
}): Promise<DbWorkJob[]> {
  const db = getFirestoreDb();
  const [workSnap, linkedInvSnap] = await Promise.all([
    db.collection(COLLECTIONS.WORK_JOBS).get(),
    db.collection(COLLECTIONS.INVOICES).where("workJobId", "!=", null).get(),
  ]);

  const invByWorkId = new Map<string, DbWorkJobInvoiceSummary>();
  for (const doc of linkedInvSnap.docs) {
    const inv = docToInvoice(doc);
    if (inv.workJobId) {
      invByWorkId.set(inv.workJobId, {
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        grandTotal: inv.grandTotal,
        paymentStatus: inv.paymentStatus,
      });
    }
  }

  let works = workSnap.docs.map((doc) =>
    docToWorkJob(doc, invByWorkId.get(doc.id) ?? null)
  );

  if (options?.unbilledCompletedOnly) {
    works = works.filter((w) => w.status === "COMPLETED" && !w.invoice);
  }

  const orderBy = options?.orderByField ?? "deadline";
  works.sort((a, b) => {
    if (orderBy === "createdAt") {
      return b.createdAt.getTime() - a.createdAt.getTime();
    }
    if (orderBy === "completedAt") {
      return (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0);
    }
    const diff = a.deadline.getTime() - b.deadline.getTime();
    return diff !== 0 ? diff : b.createdAt.getTime() - a.createdAt.getTime();
  });

  return works;
}

export async function getWorkJobById(id: string): Promise<DbWorkJob | null> {
  if (!id) return null;
  const db = getFirestoreDb();
  const [workSnap, invSnap] = await Promise.all([
    db.collection(COLLECTIONS.WORK_JOBS).doc(id).get(),
    db
      .collection(COLLECTIONS.INVOICES)
      .where("workJobId", "==", id)
      .limit(1)
      .get(),
  ]);

  if (!workSnap.exists) return null;
  const inv = invSnap.empty ? null : docToInvoice(invSnap.docs[0]);
  const summary: DbWorkJobInvoiceSummary | null = inv
    ? {
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        grandTotal: inv.grandTotal,
        paymentStatus: inv.paymentStatus,
      }
    : null;

  return docToWorkJob(workSnap, summary);
}

export async function createWorkJob(data: {
  vehicleNumber: string;
  customerName: string;
  customerPhone: string;
  carMakeModel: string;
  accessoriesSummary: string;
  laborCharge: number;
  laborGstRate: number;
  assignedTechnician: string;
  priority: string;
  deadline: Date;
  notes?: string | null;
  items: WorkJobItemInput[];
}): Promise<DbWorkJob> {
  const db = getFirestoreDb();
  const workCol = db.collection(COLLECTIONS.WORK_JOBS);
  const prodCol = db.collection(COLLECTIONS.PRODUCTS);

  return db.runTransaction(async (tx) => {
    const seqState = await readSequenceCounter(tx, db, "workJobs", workCol, 101);

    const uniqueProdIds = Array.from(
      new Set(
        data.items.map((i) => i.productId).filter((id): id is string => Boolean(id))
      )
    );
    const prodSnaps =
      uniqueProdIds.length > 0
        ? await tx.getAll(...uniqueProdIds.map((pid) => prodCol.doc(pid)))
        : [];
    const prodMap = new Map(
      prodSnaps.filter((s) => s.exists).map((s) => [s.id, docToProduct(s)])
    );

    const reqQtyByProd = new Map<string, number>();
    for (const item of data.items) {
      if (!item.productId) continue;
      const prod = prodMap.get(item.productId);
      if (!prod) {
        throw new HttpAppError(
          400,
          `Selected product (${item.itemName}) no longer exists`
        );
      }
      reqQtyByProd.set(
        item.productId,
        (reqQtyByProd.get(item.productId) ?? 0) + item.quantity
      );
    }

    for (const [pid, qty] of reqQtyByProd.entries()) {
      const prod = prodMap.get(pid)!;
      if (prod.stock < qty) {
        throw new HttpAppError(
          400,
          `Insufficient stock for ${prod.name} (Available: ${prod.stock}, Requested: ${qty})`
        );
      }
    }

    const now = new Date();
    const year = now.getFullYear();
    const jobNumber = `JOB-${year}-${String(seqState.seq).padStart(3, "0")}`;
    const newRef = workCol.doc();

    const embeddedItems: DbWorkJobItem[] = data.items.map((i) => ({
      id: generateId(db, COLLECTIONS.WORK_JOBS),
      workJobId: newRef.id,
      productId: i.productId ?? null,
      itemName: i.itemName,
      sku: i.sku ?? null,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      gstRate: i.gstRate,
    }));

    seqState.commitCounter();
    for (const [pid, qty] of reqQtyByProd.entries()) {
      const prod = prodMap.get(pid)!;
      tx.update(prodCol.doc(pid), {
        stock: prod.stock - qty,
        updatedAt: now,
      });
    }

    const docData = {
      jobNumber,
      vehicleNumber: data.vehicleNumber.trim().toUpperCase(),
      customerName: data.customerName.trim(),
      customerPhone: data.customerPhone.trim(),
      carMakeModel: data.carMakeModel.trim(),
      accessoriesSummary: data.accessoriesSummary.trim(),
      laborCharge: data.laborCharge,
      laborGstRate: data.laborGstRate,
      assignedTechnician: data.assignedTechnician.trim(),
      assignedStaffId: null,
      priority: data.priority,
      status: "PENDING",
      deadline: data.deadline,
      completedAt: null,
      notes: data.notes?.trim() || null,
      stockDeducted: data.items.some((i) => Boolean(i.productId)),
      items: embeddedItems,
      itemProductIds: uniqueProdIds,
      createdAt: now,
      updatedAt: now,
    };

    tx.set(newRef, docData);
    return {
      id: newRef.id,
      ...docData,
      invoice: null,
    };
  });
}

export async function updateWorkJob(
  id: string,
  data: {
    status?: string;
    vehicleNumber?: string;
    customerName?: string;
    customerPhone?: string;
    carMakeModel?: string;
    accessoriesSummary?: string;
    laborCharge?: number;
    assignedTechnician?: string;
    priority?: string;
    deadline?: Date;
    notes?: string | null;
    items?: WorkJobItemInput[];
  }
): Promise<DbWorkJob> {
  const db = getFirestoreDb();
  const workRef = db.collection(COLLECTIONS.WORK_JOBS).doc(id);
  const invCol = db.collection(COLLECTIONS.INVOICES);
  const prodCol = db.collection(COLLECTIONS.PRODUCTS);

  return db.runTransaction(async (tx) => {
    const [workSnap, invSnap] = await Promise.all([
      tx.get(workRef),
      tx.get(invCol.where("workJobId", "==", id).limit(1)),
    ]);

    if (!workSnap.exists) {
      throw new HttpAppError(404, "Work job not found");
    }

    const linkedInv = invSnap.empty ? null : docToInvoice(invSnap.docs[0]);
    const existing = docToWorkJob(
      workSnap,
      linkedInv
        ? {
            id: linkedInv.id,
            invoiceNumber: linkedInv.invoiceNumber,
            grandTotal: linkedInv.grandTotal,
            paymentStatus: linkedInv.paymentStatus,
          }
        : null
    );

    if (data.items && linkedInv) {
      throw new HttpAppError(
        400,
        "Cannot change accessories on a job that already has a GST Invoice"
      );
    }

    const netDelta = new Map<string, number>();
    const prodIdsToRead = new Set<string>();

    if (data.items) {
      if (existing.stockDeducted) {
        for (const prev of existing.items) {
          if (prev.productId) {
            prodIdsToRead.add(prev.productId);
            netDelta.set(
              prev.productId,
              (netDelta.get(prev.productId) ?? 0) + prev.quantity
            );
          }
        }
      }
      for (const nextItem of data.items) {
        if (nextItem.productId) {
          prodIdsToRead.add(nextItem.productId);
          netDelta.set(
            nextItem.productId,
            (netDelta.get(nextItem.productId) ?? 0) - nextItem.quantity
          );
        }
      }
    }

    const prodList = Array.from(prodIdsToRead);
    const prodSnaps =
      prodList.length > 0
        ? await tx.getAll(...prodList.map((pid) => prodCol.doc(pid)))
        : [];
    const prodMap = new Map(
      prodSnaps.filter((s) => s.exists).map((s) => [s.id, docToProduct(s)])
    );

    if (data.items) {
      for (const nextItem of data.items) {
        if (nextItem.productId && !prodMap.has(nextItem.productId)) {
          throw new HttpAppError(400, `Product ${nextItem.itemName} not found`);
        }
      }
      for (const [pid, delta] of netDelta.entries()) {
        const prod = prodMap.get(pid);
        if (!prod) continue;
        if (prod.stock + delta < 0) {
          throw new HttpAppError(
            400,
            `Insufficient stock for ${prod.name} (Available: ${prod.stock})`
          );
        }
      }
    }

    const now = new Date();
    let completedAtValue = existing.completedAt;
    if (data.status && data.status !== existing.status) {
      if (data.status === "COMPLETED") completedAtValue = now;
      else if (existing.status === "COMPLETED") completedAtValue = null;
    }

    if (data.items) {
      for (const [pid, delta] of netDelta.entries()) {
        const prod = prodMap.get(pid);
        if (!prod || delta === 0) continue;
        tx.update(prodCol.doc(pid), {
          stock: prod.stock + delta,
          updatedAt: now,
        });
      }
    }

    const nextItems: DbWorkJobItem[] = data.items
      ? data.items.map((i) => ({
          id: generateId(db, COLLECTIONS.WORK_JOBS),
          workJobId: id,
          productId: i.productId ?? null,
          itemName: i.itemName,
          sku: i.sku ?? null,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          gstRate: i.gstRate,
        }))
      : existing.items;

    const updates: Record<string, unknown> = {
      updatedAt: now,
      completedAt: completedAtValue,
    };
    if (data.status !== undefined) updates.status = data.status;
    if (data.vehicleNumber !== undefined) {
      updates.vehicleNumber = data.vehicleNumber.trim().toUpperCase();
    }
    if (data.customerName !== undefined) updates.customerName = data.customerName.trim();
    if (data.customerPhone !== undefined) {
      updates.customerPhone = data.customerPhone.trim();
    }
    if (data.carMakeModel !== undefined) updates.carMakeModel = data.carMakeModel.trim();
    if (data.accessoriesSummary !== undefined) {
      updates.accessoriesSummary = data.accessoriesSummary.trim();
    }
    if (data.laborCharge !== undefined) updates.laborCharge = data.laborCharge;
    if (data.assignedTechnician !== undefined) {
      updates.assignedTechnician = data.assignedTechnician.trim();
    }
    if (data.priority !== undefined) updates.priority = data.priority;
    if (data.deadline !== undefined) updates.deadline = data.deadline;
    if (data.notes !== undefined) updates.notes = data.notes?.trim() || null;
    if (data.items !== undefined) {
      updates.stockDeducted = data.items.some((i) => Boolean(i.productId));
      updates.items = nextItems;
      updates.itemProductIds = Array.from(
        new Set(
          data.items.map((i) => i.productId).filter((pid): pid is string => Boolean(pid))
        )
      );
    }

    tx.update(workRef, updates);

    return {
      ...existing,
      ...updates,
      items: nextItems,
      invoice: existing.invoice,
    } as DbWorkJob;
  });
}

export async function deleteWorkJob(id: string): Promise<DbWorkJob> {
  const db = getFirestoreDb();
  const workRef = db.collection(COLLECTIONS.WORK_JOBS).doc(id);
  const invCol = db.collection(COLLECTIONS.INVOICES);
  const prodCol = db.collection(COLLECTIONS.PRODUCTS);

  return db.runTransaction(async (tx) => {
    const [workSnap, invSnap] = await Promise.all([
      tx.get(workRef),
      tx.get(invCol.where("workJobId", "==", id).limit(1)),
    ]);

    if (!workSnap.exists) {
      throw new HttpAppError(404, "Work job not found");
    }
    const linkedInv = invSnap.empty ? null : docToInvoice(invSnap.docs[0]);
    const existing = docToWorkJob(workSnap);
    if (linkedInv) {
      throw new HttpAppError(
        400,
        `Cannot delete ${existing.jobNumber} because invoice ${linkedInv.invoiceNumber} is linked`
      );
    }

    const restoreByProd = new Map<string, number>();
    if (existing.stockDeducted) {
      for (const item of existing.items) {
        if (item.productId) {
          restoreByProd.set(
            item.productId,
            (restoreByProd.get(item.productId) ?? 0) + item.quantity
          );
        }
      }
    }

    const prodIds = Array.from(restoreByProd.keys());
    const prodSnaps =
      prodIds.length > 0
        ? await tx.getAll(...prodIds.map((pid) => prodCol.doc(pid)))
        : [];
    const prodMap = new Map(
      prodSnaps.filter((s) => s.exists).map((s) => [s.id, docToProduct(s)])
    );

    const now = new Date();
    for (const [pid, qty] of restoreByProd.entries()) {
      const prod = prodMap.get(pid);
      if (prod) {
        tx.update(prodCol.doc(pid), {
          stock: prod.stock + qty,
          updatedAt: now,
        });
      }
    }

    tx.delete(workRef);
    return existing;
  });
}

export { fetchDocsByIds };

