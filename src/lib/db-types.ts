import type { QueryDocumentSnapshot, DocumentData } from "firebase-admin/firestore";

export const COLLECTIONS = {
  USERS: "users",
  PRODUCTS: "products",
  WORK_JOBS: "workJobs",
  INVOICES: "invoices",
  EXPENSES: "expenses",
  LEDGER_ENTRIES: "ledgerEntries",
  AUDIT_LOGS: "auditLogs",
  DAILY_RECONCILIATIONS: "dailyReconciliations",
  COUNTERS: "counters",
  SETTINGS: "settings",
} as const;

export interface DbShopSettings {
  upiId: string;
  payeeName: string;
  updatedAt: Date;
}

export interface DbUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  passwordHash: string;
  role: string;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DbProduct {
  id: string;
  sku: string;
  name: string;
  category: string;
  compatibleModels: string;
  hsnCode: string;
  purchasePrice: number;
  sellingPrice: number;
  gstRate: number;
  stock: number;
  lowStockThreshold: number;
  unit: string;
  supplierName: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface DbWorkJobItem {
  id: string;
  workJobId: string;
  productId: string | null;
  itemName: string;
  sku: string | null;
  quantity: number;
  unitPrice: number;
  gstRate: number;
}

export interface DbWorkJobInvoiceSummary {
  id: string;
  invoiceNumber: string;
  grandTotal: number;
  paymentStatus: string;
}

export interface DbWorkJob {
  id: string;
  jobNumber: string;
  vehicleNumber: string;
  customerName: string;
  customerPhone: string;
  carMakeModel: string;
  accessoriesSummary: string;
  laborCharge: number;
  laborGstRate: number;
  assignedTechnician: string;
  assignedStaffId: string | null;
  priority: string;
  status: string;
  deadline: Date;
  completedAt: Date | null;
  notes: string | null;
  stockDeducted: boolean;
  createdAt: Date;
  updatedAt: Date;
  items: DbWorkJobItem[];
  invoice: DbWorkJobInvoiceSummary | null;
}

export interface DbInvoiceItem {
  id: string;
  invoiceId: string;
  productId: string | null;
  sku: string | null;
  name: string;
  hsnCode: string;
  quantity: number;
  unitPrice: number;
  gstRate: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
}

export interface DbInvoiceWorkSummary {
  id: string;
  jobNumber: string;
  assignedTechnician: string;
  completedAt: Date | null;
}

export interface DbInvoice {
  id: string;
  invoiceNumber: string;
  invoiceDate: Date;
  workJobId: string | null;
  customerName: string;
  customerPhone: string;
  customerGstin: string | null;
  vehicleNumber: string | null;
  carMakeModel: string | null;
  taxType: string;
  placeOfSupply: string;
  subtotal: number;
  discount: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalGst: number;
  roundOff: number;
  grandTotal: number;
  paidAmount: number;
  balanceDue: number;
  paymentStatus: string;
  paymentMode: string;
  notes: string | null;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
  items: DbInvoiceItem[];
  workJob: DbInvoiceWorkSummary | null;
}

export interface DbExpense {
  id: string;
  expenseNumber: string;
  expenseDate: Date;
  type: string;
  category: string;
  title: string;
  vendorName: string | null;
  billNumber: string | null;
  amount: number;
  gstAmount: number;
  totalAmount: number;
  paidAmount: number;
  paymentStatus: string;
  paymentMode: string;
  notes: string | null;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DbLedgerEntry {
  id: string;
  entryDate: Date;
  partyType: string;
  partyName: string;
  partyPhone: string | null;
  entryType: string;
  transactionKind: string;
  amount: number;
  paymentMode: string;
  reference: string | null;
  notes: string | null;
  invoiceId: string | null;
  expenseId: string | null;
  createdAt: Date;
}

export interface DbAuditLog {
  id: string;
  userId: string | null;
  userName: string;
  userRole: string;
  action: string;
  entityType: string;
  entityId: string | null;
  details: string;
  createdAt: Date;
}

export interface DbDailyReconciliation {
  id: string;
  dateKey: string;
  systemCash: number;
  systemUpi: number;
  systemBank: number;
  physicalCash: number;
  variance: number;
  status: string;
  notes: string | null;
  reconciledById: string | null;
  reconciledByName: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export function toDate(value: unknown, fallback = new Date()): Date {
  if (!value) return fallback;
  if (value instanceof Date) return value;
  if (typeof value === "object" && value !== null && "toDate" in value) {
    const ts = value as { toDate: () => Date };
    return ts.toDate();
  }
  if (typeof value === "string" || typeof value === "number") {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? fallback : d;
  }
  return fallback;
}

export function toNullableDate(value: unknown): Date | null {
  if (value === null || value === undefined) return null;
  return toDate(value);
}

export function docToUser(
  snap: QueryDocumentSnapshot<DocumentData> | { id: string; data: () => DocumentData | undefined }
): DbUser {
  const d = snap.data() ?? {};
  return {
    id: snap.id,
    name: String(d.name ?? ""),
    email: String(d.email ?? ""),
    phone: d.phone ? String(d.phone) : null,
    passwordHash: String(d.passwordHash ?? ""),
    role: String(d.role ?? "ACCOUNTANT"),
    isActive: d.isActive !== false,
    lastLoginAt: toNullableDate(d.lastLoginAt),
    createdAt: toDate(d.createdAt),
    updatedAt: toDate(d.updatedAt),
  };
}

export function docToProduct(
  snap: QueryDocumentSnapshot<DocumentData> | { id: string; data: () => DocumentData | undefined }
): DbProduct {
  const d = snap.data() ?? {};
  return {
    id: snap.id,
    sku: String(d.sku ?? ""),
    name: String(d.name ?? ""),
    category: String(d.category ?? ""),
    compatibleModels: String(d.compatibleModels ?? ""),
    hsnCode: String(d.hsnCode ?? "8708"),
    purchasePrice: Number(d.purchasePrice ?? 0),
    sellingPrice: Number(d.sellingPrice ?? 0),
    gstRate: Number(d.gstRate ?? 18),
    stock: Number(d.stock ?? 0),
    lowStockThreshold: Number(d.lowStockThreshold ?? 5),
    unit: String(d.unit ?? "PCS"),
    supplierName: d.supplierName ? String(d.supplierName) : null,
    isActive: d.isActive !== false,
    createdAt: toDate(d.createdAt),
    updatedAt: toDate(d.updatedAt),
  };
}

export function docToWorkJob(
  snap: QueryDocumentSnapshot<DocumentData> | { id: string; data: () => DocumentData | undefined },
  invoiceSummary: DbWorkJobInvoiceSummary | null = null
): DbWorkJob {
  const d = snap.data() ?? {};
  const rawItems = Array.isArray(d.items) ? (d.items as Record<string, unknown>[]) : [];
  const items: DbWorkJobItem[] = rawItems.map((i, idx) => ({
    id: String(i.id ?? `${snap.id}-item-${idx}`),
    workJobId: snap.id,
    productId: i.productId ? String(i.productId) : null,
    itemName: String(i.itemName ?? ""),
    sku: i.sku ? String(i.sku) : null,
    quantity: Number(i.quantity ?? 1),
    unitPrice: Number(i.unitPrice ?? 0),
    gstRate: Number(i.gstRate ?? 18),
  }));

  return {
    id: snap.id,
    jobNumber: String(d.jobNumber ?? ""),
    vehicleNumber: String(d.vehicleNumber ?? ""),
    customerName: String(d.customerName ?? ""),
    customerPhone: String(d.customerPhone ?? ""),
    carMakeModel: String(d.carMakeModel ?? ""),
    accessoriesSummary: String(d.accessoriesSummary ?? ""),
    laborCharge: Number(d.laborCharge ?? 0),
    laborGstRate: Number(d.laborGstRate ?? 18),
    assignedTechnician: String(d.assignedTechnician ?? ""),
    assignedStaffId: d.assignedStaffId ? String(d.assignedStaffId) : null,
    priority: String(d.priority ?? "MEDIUM"),
    status: String(d.status ?? "PENDING"),
    deadline: toDate(d.deadline),
    completedAt: toNullableDate(d.completedAt),
    notes: d.notes ? String(d.notes) : null,
    stockDeducted: Boolean(d.stockDeducted),
    createdAt: toDate(d.createdAt),
    updatedAt: toDate(d.updatedAt),
    items,
    invoice: invoiceSummary,
  };
}

export function docToInvoice(
  snap: QueryDocumentSnapshot<DocumentData> | { id: string; data: () => DocumentData | undefined },
  workJobSummary: DbInvoiceWorkSummary | null = null
): DbInvoice {
  const d = snap.data() ?? {};
  const rawItems = Array.isArray(d.items) ? (d.items as Record<string, unknown>[]) : [];
  const items: DbInvoiceItem[] = rawItems.map((i, idx) => ({
    id: String(i.id ?? `${snap.id}-item-${idx}`),
    invoiceId: snap.id,
    productId: i.productId ? String(i.productId) : null,
    sku: i.sku ? String(i.sku) : null,
    name: String(i.name ?? ""),
    hsnCode: String(i.hsnCode ?? "8708"),
    quantity: Number(i.quantity ?? 1),
    unitPrice: Number(i.unitPrice ?? 0),
    gstRate: Number(i.gstRate ?? 18),
    taxableValue: Number(i.taxableValue ?? 0),
    cgst: Number(i.cgst ?? 0),
    sgst: Number(i.sgst ?? 0),
    igst: Number(i.igst ?? 0),
    total: Number(i.total ?? 0),
  }));

  return {
    id: snap.id,
    invoiceNumber: String(d.invoiceNumber ?? ""),
    invoiceDate: toDate(d.invoiceDate),
    workJobId: d.workJobId ? String(d.workJobId) : null,
    customerName: String(d.customerName ?? ""),
    customerPhone: String(d.customerPhone ?? ""),
    customerGstin: d.customerGstin ? String(d.customerGstin) : null,
    vehicleNumber: d.vehicleNumber ? String(d.vehicleNumber) : null,
    carMakeModel: d.carMakeModel ? String(d.carMakeModel) : null,
    taxType: String(d.taxType ?? "INTRA_STATE"),
    placeOfSupply: String(d.placeOfSupply ?? "Kerala (32)"),
    subtotal: Number(d.subtotal ?? 0),
    discount: Number(d.discount ?? 0),
    taxableAmount: Number(d.taxableAmount ?? 0),
    cgstAmount: Number(d.cgstAmount ?? 0),
    sgstAmount: Number(d.sgstAmount ?? 0),
    igstAmount: Number(d.igstAmount ?? 0),
    totalGst: Number(d.totalGst ?? 0),
    roundOff: Number(d.roundOff ?? 0),
    grandTotal: Number(d.grandTotal ?? 0),
    paidAmount: Number(d.paidAmount ?? 0),
    balanceDue: Number(d.balanceDue ?? 0),
    paymentStatus: String(d.paymentStatus ?? "UNPAID"),
    paymentMode: String(d.paymentMode ?? "CASH"),
    notes: d.notes ? String(d.notes) : null,
    createdById: d.createdById ? String(d.createdById) : null,
    createdAt: toDate(d.createdAt),
    updatedAt: toDate(d.updatedAt),
    items,
    workJob: workJobSummary,
  };
}

export function docToExpense(
  snap: QueryDocumentSnapshot<DocumentData> | { id: string; data: () => DocumentData | undefined }
): DbExpense {
  const d = snap.data() ?? {};
  return {
    id: snap.id,
    expenseNumber: String(d.expenseNumber ?? ""),
    expenseDate: toDate(d.expenseDate),
    type: String(d.type ?? "SHOP_EXPENSE"),
    category: String(d.category ?? ""),
    title: String(d.title ?? ""),
    vendorName: d.vendorName ? String(d.vendorName) : null,
    billNumber: d.billNumber ? String(d.billNumber) : null,
    amount: Number(d.amount ?? 0),
    gstAmount: Number(d.gstAmount ?? 0),
    totalAmount: Number(d.totalAmount ?? 0),
    paidAmount: Number(d.paidAmount ?? 0),
    paymentStatus: String(d.paymentStatus ?? "PAID"),
    paymentMode: String(d.paymentMode ?? "CASH"),
    notes: d.notes ? String(d.notes) : null,
    createdById: d.createdById ? String(d.createdById) : null,
    createdAt: toDate(d.createdAt),
    updatedAt: toDate(d.updatedAt),
  };
}

export function docToLedgerEntry(
  snap: QueryDocumentSnapshot<DocumentData> | { id: string; data: () => DocumentData | undefined }
): DbLedgerEntry {
  const d = snap.data() ?? {};
  return {
    id: snap.id,
    entryDate: toDate(d.entryDate),
    partyType: String(d.partyType ?? "CUSTOMER"),
    partyName: String(d.partyName ?? ""),
    partyPhone: d.partyPhone ? String(d.partyPhone) : null,
    entryType: String(d.entryType ?? "DEBIT"),
    transactionKind: String(d.transactionKind ?? "OPENING_BALANCE"),
    amount: Number(d.amount ?? 0),
    paymentMode: String(d.paymentMode ?? "CASH"),
    reference: d.reference ? String(d.reference) : null,
    notes: d.notes ? String(d.notes) : null,
    invoiceId: d.invoiceId ? String(d.invoiceId) : null,
    expenseId: d.expenseId ? String(d.expenseId) : null,
    createdAt: toDate(d.createdAt),
  };
}

export function docToAuditLog(
  snap: QueryDocumentSnapshot<DocumentData> | { id: string; data: () => DocumentData | undefined }
): DbAuditLog {
  const d = snap.data() ?? {};
  return {
    id: snap.id,
    userId: d.userId ? String(d.userId) : null,
    userName: String(d.userName ?? "System"),
    userRole: String(d.userRole ?? "SYSTEM"),
    action: String(d.action ?? ""),
    entityType: String(d.entityType ?? ""),
    entityId: d.entityId ? String(d.entityId) : null,
    details: String(d.details ?? ""),
    createdAt: toDate(d.createdAt),
  };
}

export function docToDailyReconciliation(
  snap: QueryDocumentSnapshot<DocumentData> | { id: string; data: () => DocumentData | undefined }
): DbDailyReconciliation {
  const d = snap.data() ?? {};
  return {
    id: snap.id,
    dateKey: String(d.dateKey ?? snap.id),
    systemCash: Number(d.systemCash ?? 0),
    systemUpi: Number(d.systemUpi ?? 0),
    systemBank: Number(d.systemBank ?? 0),
    physicalCash: Number(d.physicalCash ?? 0),
    variance: Number(d.variance ?? 0),
    status: String(d.status ?? "RECONCILED"),
    notes: d.notes ? String(d.notes) : null,
    reconciledById: d.reconciledById ? String(d.reconciledById) : null,
    reconciledByName: d.reconciledByName ? String(d.reconciledByName) : null,
    createdAt: toDate(d.createdAt),
    updatedAt: toDate(d.updatedAt),
  };
}

