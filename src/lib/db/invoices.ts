import { getFirestoreDb } from "@/lib/firebase-admin";
import {
  COLLECTIONS,
  docToInvoice,
  docToLedgerEntry,
  docToProduct,
  docToWorkJob,
  type DbInvoice,
  type DbInvoiceItem,
  type DbInvoiceWorkSummary,
  type DbLedgerEntry,
} from "@/lib/db-types";
import {
  fetchDocsByIds,
  generateId,
  readSequenceCounter,
} from "@/lib/db/counters";
import { HttpAppError } from "@/lib/db/errors";
import { calculateGstInvoice, round2, type GstLineInput } from "@/lib/gst";
import type { PaymentMode, TaxType, UserRole } from "@/types";

export async function listInvoices(order: "asc" | "desc" = "desc"): Promise<DbInvoice[]> {
  const db = getFirestoreDb();
  const snap = await db
    .collection(COLLECTIONS.INVOICES)
    .orderBy("invoiceDate", order)
    .get();

  const workIds = snap.docs
    .map((d) => d.data()?.workJobId)
    .filter((id): id is string => typeof id === "string" && id.length > 0);
  const workSnaps = await fetchDocsByIds(db, COLLECTIONS.WORK_JOBS, workIds);
  const workMap = new Map<string, DbInvoiceWorkSummary>();

  for (const ws of workSnaps) {
    if (!ws.exists) continue;
    const w = docToWorkJob(ws);
    workMap.set(w.id, {
      id: w.id,
      jobNumber: w.jobNumber,
      assignedTechnician: w.assignedTechnician,
      completedAt: w.completedAt,
    });
  }

  return snap.docs.map((doc) => {
    const workId = doc.data()?.workJobId as string | null | undefined;
    return docToInvoice(doc, workId ? workMap.get(workId) ?? null : null);
  });
}

export async function getInvoiceById(
  id: string,
  includeLedger = false
): Promise<(DbInvoice & { ledgerEntries?: DbLedgerEntry[] }) | null> {
  if (!id) return null;
  const db = getFirestoreDb();
  const snap = await db.collection(COLLECTIONS.INVOICES).doc(id).get();
  if (!snap.exists) return null;

  const workId = snap.data()?.workJobId as string | null | undefined;
  const [workSnap, ledgerSnap] = await Promise.all([
    workId ? db.collection(COLLECTIONS.WORK_JOBS).doc(workId).get() : Promise.resolve(null),
    includeLedger
      ? db
          .collection(COLLECTIONS.LEDGER_ENTRIES)
          .where("invoiceId", "==", id)
          .get()
      : Promise.resolve(null),
  ]);

  let workSummary: DbInvoiceWorkSummary | null = null;
  if (workSnap && workSnap.exists) {
    const w = docToWorkJob(workSnap);
    workSummary = {
      id: w.id,
      jobNumber: w.jobNumber,
      assignedTechnician: w.assignedTechnician,
      completedAt: w.completedAt,
    };
  }

  const invoice = docToInvoice(snap, workSummary);
  if (!includeLedger) return invoice;

  const ledgerEntries = ledgerSnap
    ? ledgerSnap.docs
        .map(docToLedgerEntry)
        .sort((a, b) => b.entryDate.getTime() - a.entryDate.getTime())
    : [];

  return { ...invoice, ledgerEntries };
}

export async function createInvoice(input: {
  userId: string;
  userRole: UserRole;
  workJobId?: string | null;
  customerName: string;
  customerPhone: string;
  customerGstin?: string | null;
  vehicleNumber?: string | null;
  carMakeModel?: string | null;
  taxType: TaxType;
  placeOfSupply: string;
  discount: number;
  paidAmount?: number;
  paymentMode: PaymentMode;
  notes?: string | null;
  items: GstLineInput[];
}): Promise<DbInvoice> {
  const db = getFirestoreDb();
  const invCol = db.collection(COLLECTIONS.INVOICES);
  const workCol = db.collection(COLLECTIONS.WORK_JOBS);
  const prodCol = db.collection(COLLECTIONS.PRODUCTS);
  const ledgerCol = db.collection(COLLECTIONS.LEDGER_ENTRIES);

  const uniqueProductIds = Array.from(
    new Set(
      input.items.map((i) => i.productId).filter((id): id is string => Boolean(id))
    )
  );

  return db.runTransaction(async (tx) => {
    const seqState = await readSequenceCounter(tx, db, "invoices", invCol, 144);

    const [workSnap, existingInvForWorkSnap, prodSnaps] = await Promise.all([
      input.workJobId ? tx.get(workCol.doc(input.workJobId)) : Promise.resolve(null),
      input.workJobId
        ? tx.get(invCol.where("workJobId", "==", input.workJobId).limit(1))
        : Promise.resolve(null),
      uniqueProductIds.length > 0
        ? tx.getAll(...uniqueProductIds.map((pid) => prodCol.doc(pid)))
        : Promise.resolve([]),
    ]);

    if (input.workJobId && (!workSnap || !workSnap.exists)) {
      throw new HttpAppError(404, "Linked Work Job not found");
    }

    const linkedWork = workSnap && workSnap.exists ? docToWorkJob(workSnap) : null;
    if (existingInvForWorkSnap && !existingInvForWorkSnap.empty) {
      const existingInv = docToInvoice(existingInvForWorkSnap.docs[0]);
      throw new HttpAppError(
        409,
        `Work job ${linkedWork?.jobNumber ?? input.workJobId} already has invoice ${existingInv.invoiceNumber}`
      );
    }

    const prodMap = new Map(
      prodSnaps.filter((s) => s.exists).map((s) => [s.id, docToProduct(s)])
    );

    const normalizedLines: GstLineInput[] = [];
    for (const line of input.items) {
      if (line.productId) {
        const dbProd = prodMap.get(line.productId);
        if (!dbProd || !dbProd.isActive) {
          throw new HttpAppError(
            400,
            `Selected product "${line.name}" is unavailable in catalog`
          );
        }
        if (input.userRole === "ACCOUNTANT") {
          if (dbProd.sellingPrice <= 0) {
            throw new HttpAppError(
              400,
              `Product "${dbProd.name}" is awaiting an Admin selling price before it can be billed.`
            );
          }
          normalizedLines.push({
            productId: dbProd.id,
            sku: dbProd.sku,
            name: dbProd.name,
            hsnCode: dbProd.hsnCode,
            quantity: line.quantity,
            unitPrice: dbProd.sellingPrice,
            gstRate: dbProd.gstRate,
          });
        } else {
          normalizedLines.push({
            productId: dbProd.id,
            sku: dbProd.sku,
            name: line.name,
            hsnCode: line.hsnCode || dbProd.hsnCode,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            gstRate: line.gstRate,
          });
        }
      } else {
        if (input.userRole === "ACCOUNTANT") {
          const isApprovedWorkLabor =
            linkedWork &&
            linkedWork.laborCharge > 0 &&
            Math.abs(line.unitPrice - linkedWork.laborCharge) < 0.01 &&
            line.quantity === 1;
          const matchingWorkItem = linkedWork?.items.find(
            (wi) =>
              wi.itemName === line.name &&
              Math.abs(wi.unitPrice - line.unitPrice) < 0.01
          );
          if (!isApprovedWorkLabor && !matchingWorkItem) {
            throw new HttpAppError(
              403,
              "Only Admins can add custom prices. Please select a product from the catalog."
            );
          }
        }
        normalizedLines.push(line);
      }
    }

    const calc = calculateGstInvoice(normalizedLines, input.discount, input.taxType);
    if (calc.grandTotal <= 0) {
      throw new HttpAppError(400, "Invoice grand total must be greater than ₹0");
    }

    const paidAmount =
      input.paymentMode === "CREDIT"
        ? 0
        : input.paidAmount !== undefined
          ? round2(Math.min(Math.max(0, input.paidAmount), calc.grandTotal))
          : calc.grandTotal;

    const balanceDue = round2(Math.max(0, calc.grandTotal - paidAmount));
    const paymentStatus =
      balanceDue <= 0 ? "PAID" : paidAmount > 0 ? "PARTIAL" : "UNPAID";

    if (
      balanceDue > 0 &&
      (input.customerName === "Walk-in Customer" || input.customerPhone === "Walk-in")
    ) {
      throw new HttpAppError(
        400,
        "Customer Name and Phone are required for Credit / Partial Udhaar bills"
      );
    }

    const skipStockDeduction = linkedWork?.stockDeducted ?? false;
    const deductByProd = new Map<string, number>();

    if (!skipStockDeduction) {
      for (const item of calc.items) {
        if (item.productId && prodMap.has(item.productId)) {
          deductByProd.set(
            item.productId,
            (deductByProd.get(item.productId) ?? 0) + item.quantity
          );
        }
      }
      for (const [pid, qty] of deductByProd.entries()) {
        const prod = prodMap.get(pid)!;
        if (prod.stock < qty) {
          throw new HttpAppError(
            400,
            `Insufficient stock for ${prod.name} (Available: ${prod.stock}, Requested: ${qty})`
          );
        }
      }
    }

    const now = new Date();
    const year = now.getFullYear();
    const invoiceNumber = `CZ-${year}-${String(seqState.seq).padStart(4, "0")}`;
    const invRef = invCol.doc();

    const embeddedItems: DbInvoiceItem[] = calc.items.map((i) => ({
      id: generateId(db, COLLECTIONS.INVOICES),
      invoiceId: invRef.id,
      productId: i.productId,
      sku: i.sku,
      name: i.name,
      hsnCode: i.hsnCode,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      gstRate: i.gstRate,
      taxableValue: i.taxableValue,
      cgst: i.cgst,
      sgst: i.sgst,
      igst: i.igst,
      total: i.total,
    }));

    seqState.commitCounter();
    for (const [pid, qty] of deductByProd.entries()) {
      const prod = prodMap.get(pid)!;
      tx.update(prodCol.doc(pid), {
        stock: prod.stock - qty,
        updatedAt: now,
      });
    }

    const itemProductIds = Array.from(
      new Set(
        embeddedItems
          .map((i) => i.productId)
          .filter((pid): pid is string => Boolean(pid))
      )
    );

    const invoiceData = {
      invoiceNumber,
      invoiceDate: now,
      workJobId: input.workJobId ?? null,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      customerGstin: input.customerGstin?.trim().toUpperCase() || null,
      vehicleNumber: input.vehicleNumber?.trim().toUpperCase() || null,
      carMakeModel: input.carMakeModel?.trim() || null,
      taxType: input.taxType,
      placeOfSupply: input.placeOfSupply.trim(),
      subtotal: calc.subtotal,
      discount: calc.discount,
      taxableAmount: calc.taxableAmount,
      cgstAmount: calc.cgstAmount,
      sgstAmount: calc.sgstAmount,
      igstAmount: calc.igstAmount,
      totalGst: calc.totalGst,
      roundOff: calc.roundOff,
      grandTotal: calc.grandTotal,
      paidAmount,
      balanceDue,
      paymentStatus,
      paymentMode: input.paymentMode,
      notes: input.notes?.trim() || null,
      createdById: input.userId,
      items: embeddedItems,
      itemProductIds,
      createdAt: now,
      updatedAt: now,
    };

    tx.set(invRef, invoiceData);

    tx.set(ledgerCol.doc(), {
      entryDate: now,
      partyType: "CUSTOMER",
      partyName: invoiceData.customerName,
      partyPhone: invoiceData.customerPhone,
      entryType: "DEBIT",
      transactionKind: "INVOICE_BILLED",
      amount: invoiceData.grandTotal,
      paymentMode: "CREDIT",
      reference: invoiceData.invoiceNumber,
      notes: `GST Invoice ${invoiceData.invoiceNumber}`,
      invoiceId: invRef.id,
      expenseId: null,
      createdAt: now,
    });

    if (paidAmount > 0) {
      tx.set(ledgerCol.doc(), {
        entryDate: now,
        partyType: "CUSTOMER",
        partyName: invoiceData.customerName,
        partyPhone: invoiceData.customerPhone,
        entryType: "CREDIT",
        transactionKind: "CUSTOMER_PAYMENT",
        amount: paidAmount,
        paymentMode: input.paymentMode === "CREDIT" ? "CASH" : input.paymentMode,
        reference: invoiceData.invoiceNumber,
        notes: `Initial payment for ${invoiceData.invoiceNumber}`,
        invoiceId: invRef.id,
        expenseId: null,
        createdAt: now,
      });
    }

    const workJobSummary: DbInvoiceWorkSummary | null = linkedWork
      ? {
          id: linkedWork.id,
          jobNumber: linkedWork.jobNumber,
          assignedTechnician: linkedWork.assignedTechnician,
          completedAt: linkedWork.completedAt,
        }
      : null;

    return {
      id: invRef.id,
      ...invoiceData,
      workJob: workJobSummary,
    };
  });
}

export async function recordInvoicePayment(
  id: string,
  input: {
    amount: number;
    paymentMode: "CASH" | "UPI" | "BANK_TRANSFER";
    notes?: string;
  }
): Promise<{ invoice: DbInvoice; payAmt: number }> {
  const db = getFirestoreDb();
  const invRef = db.collection(COLLECTIONS.INVOICES).doc(id);
  const ledgerCol = db.collection(COLLECTIONS.LEDGER_ENTRIES);

  return db.runTransaction(async (tx) => {
    const invSnap = await tx.get(invRef);
    if (!invSnap.exists) {
      throw new HttpAppError(404, "Invoice not found");
    }

    const raw = docToInvoice(invSnap);
    if (raw.balanceDue <= 0) {
      throw new HttpAppError(400, "This invoice is already fully paid");
    }

    const workSnap = raw.workJobId
      ? await tx.get(db.collection(COLLECTIONS.WORK_JOBS).doc(raw.workJobId))
      : null;
    const workSummary: DbInvoiceWorkSummary | null =
      workSnap && workSnap.exists
        ? (() => {
            const w = docToWorkJob(workSnap);
            return {
              id: w.id,
              jobNumber: w.jobNumber,
              assignedTechnician: w.assignedTechnician,
              completedAt: w.completedAt,
            };
          })()
        : null;

    const payAmt = round2(Math.min(input.amount, raw.balanceDue));
    const newPaid = round2(raw.paidAmount + payAmt);
    const newBalance = round2(Math.max(0, raw.grandTotal - newPaid));
    const newStatus = newBalance <= 0 ? "PAID" : "PARTIAL";
    const now = new Date();

    const patch = {
      paidAmount: newPaid,
      balanceDue: newBalance,
      paymentStatus: newStatus,
      paymentMode: input.paymentMode,
      updatedAt: now,
    };
    tx.update(invRef, patch);

    tx.set(ledgerCol.doc(), {
      entryDate: now,
      partyType: "CUSTOMER",
      partyName: raw.customerName,
      partyPhone: raw.customerPhone,
      entryType: "CREDIT",
      transactionKind: "CUSTOMER_PAYMENT",
      amount: payAmt,
      paymentMode: input.paymentMode,
      reference: raw.invoiceNumber,
      notes: input.notes?.trim() || `Balance payment against ${raw.invoiceNumber}`,
      invoiceId: raw.id,
      expenseId: null,
      createdAt: now,
    });

    return {
      payAmt,
      invoice: {
        ...raw,
        ...patch,
        workJob: workSummary,
      },
    };
  });
}

