import { getFirestoreDb } from "@/lib/firebase-admin";
import {
  COLLECTIONS,
  docToDailyReconciliation,
  docToExpense,
  docToInvoice,
  docToLedgerEntry,
  type DbDailyReconciliation,
  type DbExpense,
  type DbInvoice,
  type DbLedgerEntry,
} from "@/lib/db-types";
import { readSequenceCounter } from "@/lib/db/counters";
import { HttpAppError } from "@/lib/db/errors";
import { round2 } from "@/lib/gst";

export async function listExpenses(order: "asc" | "desc" = "desc"): Promise<DbExpense[]> {
  const db = getFirestoreDb();
  const snap = await db
    .collection(COLLECTIONS.EXPENSES)
    .orderBy("expenseDate", order)
    .get();
  return snap.docs.map(docToExpense);
}

export async function createExpense(input: {
  expenseDate: Date;
  type: "SHOP_EXPENSE" | "SUPPLIER_PURCHASE";
  category: string;
  title: string;
  vendorName?: string | null;
  billNumber?: string | null;
  amount: number;
  gstAmount: number;
  paidAmount: number;
  totalAmount: number;
  paymentStatus: string;
  paymentMode: string;
  notes?: string | null;
  createdById: string;
}): Promise<DbExpense> {
  const db = getFirestoreDb();
  const expCol = db.collection(COLLECTIONS.EXPENSES);
  const ledgerCol = db.collection(COLLECTIONS.LEDGER_ENTRIES);

  return db.runTransaction(async (tx) => {
    const seqState = await readSequenceCounter(tx, db, "expenses", expCol, 82);
    const now = new Date();
    const expenseNumber = `EXP-${now.getFullYear()}-${String(seqState.seq).padStart(3, "0")}`;
    const ref = expCol.doc();

    const data = {
      expenseNumber,
      expenseDate: input.expenseDate,
      type: input.type,
      category: input.category.trim(),
      title: input.title.trim(),
      vendorName: input.vendorName?.trim() || null,
      billNumber: input.billNumber?.trim() || null,
      amount: round2(input.amount),
      gstAmount: round2(input.gstAmount),
      totalAmount: input.totalAmount,
      paidAmount: input.paidAmount,
      paymentStatus: input.paymentStatus,
      paymentMode: input.paymentMode,
      notes: input.notes?.trim() || null,
      createdById: input.createdById,
      createdAt: now,
      updatedAt: now,
    };

    seqState.commitCounter();
    tx.set(ref, data);

    if (input.type === "SUPPLIER_PURCHASE" && data.vendorName) {
      tx.set(ledgerCol.doc(), {
        entryDate: input.expenseDate,
        partyType: "SUPPLIER",
        partyName: data.vendorName,
        partyPhone: null,
        entryType: "CREDIT",
        transactionKind: "PURCHASE_BILL",
        amount: input.totalAmount,
        paymentMode: "CREDIT",
        reference: data.billNumber || data.expenseNumber,
        notes: data.title,
        invoiceId: null,
        expenseId: ref.id,
        createdAt: now,
      });

      if (input.paidAmount > 0) {
        tx.set(ledgerCol.doc(), {
          entryDate: input.expenseDate,
          partyType: "SUPPLIER",
          partyName: data.vendorName,
          partyPhone: null,
          entryType: "DEBIT",
          transactionKind: "SUPPLIER_PAYMENT",
          amount: input.paidAmount,
          paymentMode:
            input.paymentMode === "CREDIT" ? "BANK_TRANSFER" : input.paymentMode,
          reference: data.billNumber || data.expenseNumber,
          notes: `Paid against ${data.billNumber || data.expenseNumber}`,
          invoiceId: null,
          expenseId: ref.id,
          createdAt: now,
        });
      }
    }

    return { id: ref.id, ...data };
  });
}

export async function deleteExpense(id: string): Promise<DbExpense> {
  const db = getFirestoreDb();
  const expRef = db.collection(COLLECTIONS.EXPENSES).doc(id);
  const ledgerCol = db.collection(COLLECTIONS.LEDGER_ENTRIES);

  return db.runTransaction(async (tx) => {
    const [expSnap, ledgerSnap] = await Promise.all([
      tx.get(expRef),
      tx.get(ledgerCol.where("expenseId", "==", id)),
    ]);

    if (!expSnap.exists) {
      throw new HttpAppError(404, "Expense record not found");
    }

    const existing = docToExpense(expSnap);
    for (const lDoc of ledgerSnap.docs) {
      tx.delete(lDoc.ref);
    }
    tx.delete(expRef);
    return existing;
  });
}

export async function listLedgerEntries(limit?: number): Promise<DbLedgerEntry[]> {
  const db = getFirestoreDb();
  const baseQuery = db.collection(COLLECTIONS.LEDGER_ENTRIES).orderBy("entryDate", "desc");
  const snap = limit ? await baseQuery.limit(limit).get() : await baseQuery.get();
  return snap.docs.map(docToLedgerEntry);
}

export async function getOpenInvoices(): Promise<DbInvoice[]> {
  const db = getFirestoreDb();
  const snap = await db
    .collection(COLLECTIONS.INVOICES)
    .where("balanceDue", ">", 0)
    .get();
  return snap.docs
    .map((d) => docToInvoice(d))
    .sort((a, b) => a.invoiceDate.getTime() - b.invoiceDate.getTime());
}

export async function getOpenSupplierBills(): Promise<DbExpense[]> {
  const db = getFirestoreDb();
  const snap = await db
    .collection(COLLECTIONS.EXPENSES)
    .where("type", "==", "SUPPLIER_PURCHASE")
    .get();
  return snap.docs
    .map(docToExpense)
    .filter((e) => e.paymentStatus === "UNPAID" || e.paymentStatus === "PARTIAL")
    .sort((a, b) => a.expenseDate.getTime() - b.expenseDate.getTime());
}

export async function getShopExpenses(): Promise<DbExpense[]> {
  const db = getFirestoreDb();
  const snap = await db
    .collection(COLLECTIONS.EXPENSES)
    .where("type", "==", "SHOP_EXPENSE")
    .get();
  return snap.docs
    .map(docToExpense)
    .sort((a, b) => b.expenseDate.getTime() - a.expenseDate.getTime());
}

export async function postLedgerAction(input: {
  action: "SETTLE_CUSTOMER" | "SETTLE_SUPPLIER" | "MANUAL_ENTRY";
  partyType?: "CUSTOMER" | "SUPPLIER";
  partyName: string;
  partyPhone?: string | null;
  entryType?: "DEBIT" | "CREDIT";
  amount: number;
  paymentMode: "CASH" | "UPI" | "BANK_TRANSFER" | "CREDIT";
  invoiceId?: string | null;
  expenseId?: string | null;
  reference?: string | null;
  notes?: string | null;
}): Promise<DbLedgerEntry> {
  const db = getFirestoreDb();
  const invCol = db.collection(COLLECTIONS.INVOICES);
  const expCol = db.collection(COLLECTIONS.EXPENSES);
  const ledgerCol = db.collection(COLLECTIONS.LEDGER_ENTRIES);
  const payAmount = round2(input.amount);
  const now = new Date();

  return db.runTransaction(async (tx) => {
    if (input.action === "SETTLE_CUSTOMER") {
      const invSnap = input.invoiceId
        ? await tx.get(invCol.doc(input.invoiceId))
        : await tx.get(invCol.where("balanceDue", ">", 0));

      const rawInvoices = input.invoiceId
        ? (invSnap as FirebaseFirestore.DocumentSnapshot).exists
          ? [docToInvoice(invSnap as FirebaseFirestore.DocumentSnapshot)]
          : []
        : (invSnap as FirebaseFirestore.QuerySnapshot).docs.map((d) => docToInvoice(d));

      const matching = rawInvoices
        .filter(
          (i) =>
            i.customerName.trim().toLowerCase() ===
              input.partyName.trim().toLowerCase() && i.balanceDue > 0
        )
        .sort((a, b) => a.invoiceDate.getTime() - b.invoiceDate.getTime());

      let remaining = payAmount;
      let firstInvoiceId: string | null = null;
      let firstRef: string | null = input.reference ?? null;

      for (const inv of matching) {
        if (remaining <= 0) break;
        const apply = round2(Math.min(remaining, inv.balanceDue));
        const newPaid = round2(inv.paidAmount + apply);
        const newBalance = round2(Math.max(0, inv.grandTotal - newPaid));
        const newStatus = newBalance <= 0 ? "PAID" : "PARTIAL";

        tx.update(invCol.doc(inv.id), {
          paidAmount: newPaid,
          balanceDue: newBalance,
          paymentStatus: newStatus,
          paymentMode: input.paymentMode,
          updatedAt: now,
        });

        if (!firstInvoiceId) {
          firstInvoiceId = inv.id;
          if (!firstRef) firstRef = inv.invoiceNumber;
        }
        remaining = round2(remaining - apply);
      }

      const ledgerRef = ledgerCol.doc();
      const entryData = {
        entryDate: now,
        partyType: "CUSTOMER",
        partyName: input.partyName.trim(),
        partyPhone: input.partyPhone?.trim() || null,
        entryType: "CREDIT",
        transactionKind: "CUSTOMER_PAYMENT",
        amount: payAmount,
        paymentMode: input.paymentMode === "CREDIT" ? "CASH" : input.paymentMode,
        reference: firstRef || "UDHAAR-SETTLEMENT",
        notes: input.notes?.trim() || "Customer credit payment received",
        invoiceId: firstInvoiceId,
        expenseId: null,
        createdAt: now,
      };
      tx.set(ledgerRef, entryData);
      return { id: ledgerRef.id, ...entryData };
    }

    if (input.action === "SETTLE_SUPPLIER") {
      const expSnap = input.expenseId
        ? await tx.get(expCol.doc(input.expenseId))
        : await tx.get(expCol.where("type", "==", "SUPPLIER_PURCHASE"));

      const rawBills = input.expenseId
        ? (expSnap as FirebaseFirestore.DocumentSnapshot).exists
          ? [docToExpense(expSnap as FirebaseFirestore.DocumentSnapshot)]
          : []
        : (expSnap as FirebaseFirestore.QuerySnapshot).docs
            .map(docToExpense)
            .filter(
              (b) => b.paymentStatus === "UNPAID" || b.paymentStatus === "PARTIAL"
            );

      const matchingBills = rawBills
        .filter(
          (b) =>
            (b.vendorName ?? "").trim().toLowerCase() ===
            input.partyName.trim().toLowerCase()
        )
        .sort((a, b) => a.expenseDate.getTime() - b.expenseDate.getTime());

      let remaining = payAmount;
      let firstExpenseId: string | null = null;
      let firstRef: string | null = input.reference ?? null;

      for (const bill of matchingBills) {
        if (remaining <= 0) break;
        const due = round2(Math.max(0, bill.totalAmount - bill.paidAmount));
        if (due <= 0) continue;
        const apply = round2(Math.min(remaining, due));
        const newPaid = round2(bill.paidAmount + apply);
        const newStatus = newPaid >= bill.totalAmount ? "PAID" : "PARTIAL";

        tx.update(expCol.doc(bill.id), {
          paidAmount: newPaid,
          paymentStatus: newStatus,
          updatedAt: now,
        });

        if (!firstExpenseId) {
          firstExpenseId = bill.id;
          if (!firstRef) firstRef = bill.billNumber || bill.expenseNumber;
        }
        remaining = round2(remaining - apply);
      }

      const ledgerRef = ledgerCol.doc();
      const entryData = {
        entryDate: now,
        partyType: "SUPPLIER",
        partyName: input.partyName.trim(),
        partyPhone: input.partyPhone?.trim() || null,
        entryType: "DEBIT",
        transactionKind: "SUPPLIER_PAYMENT",
        amount: payAmount,
        paymentMode:
          input.paymentMode === "CREDIT" ? "BANK_TRANSFER" : input.paymentMode,
        reference: firstRef || "SUPPLIER-PAYOUT",
        notes: input.notes?.trim() || `Paid to supplier ${input.partyName.trim()}`,
        invoiceId: null,
        expenseId: firstExpenseId,
        createdAt: now,
      };
      tx.set(ledgerRef, entryData);
      return { id: ledgerRef.id, ...entryData };
    }

    // MANUAL_ENTRY
    const partyType = input.partyType ?? "CUSTOMER";
    const entryType =
      input.entryType ?? (partyType === "CUSTOMER" ? "DEBIT" : "CREDIT");

    const ledgerRef = ledgerCol.doc();
    const entryData = {
      entryDate: now,
      partyType,
      partyName: input.partyName.trim(),
      partyPhone: input.partyPhone?.trim() || null,
      entryType,
      transactionKind: "OPENING_BALANCE",
      amount: payAmount,
      paymentMode: input.paymentMode,
      reference: input.reference?.trim() || "MANUAL-ENTRY",
      notes: input.notes?.trim() || "Manual ledger adjustment",
      invoiceId: null,
      expenseId: null,
      createdAt: now,
    };
    tx.set(ledgerRef, entryData);
    return { id: ledgerRef.id, ...entryData };
  });
}

export async function getDailyReconciliation(
  dateKey: string
): Promise<DbDailyReconciliation | null> {
  const db = getFirestoreDb();
  const snap = await db.collection(COLLECTIONS.DAILY_RECONCILIATIONS).doc(dateKey).get();
  if (!snap.exists) return null;
  return docToDailyReconciliation(snap);
}

export async function upsertDailyReconciliation(input: {
  dateKey: string;
  systemCash: number;
  systemUpi: number;
  systemBank: number;
  physicalCash: number;
  variance: number;
  status: string;
  notes: string | null;
  reconciledById: string;
  reconciledByName: string;
}): Promise<DbDailyReconciliation> {
  const db = getFirestoreDb();
  const ref = db.collection(COLLECTIONS.DAILY_RECONCILIATIONS).doc(input.dateKey);

  return db.runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    const now = new Date();
    const createdAt = existing.exists
      ? docToDailyReconciliation(existing).createdAt
      : now;

    const payload = {
      dateKey: input.dateKey,
      systemCash: input.systemCash,
      systemUpi: input.systemUpi,
      systemBank: input.systemBank,
      physicalCash: input.physicalCash,
      variance: input.variance,
      status: input.status,
      notes: input.notes,
      reconciledById: input.reconciledById,
      reconciledByName: input.reconciledByName,
      createdAt,
      updatedAt: now,
    };

    tx.set(ref, payload);
    return { id: ref.id, ...payload };
  });
}

