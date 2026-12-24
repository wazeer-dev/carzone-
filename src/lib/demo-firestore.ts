import { AsyncLocalStorage } from "node:async_hooks";
import bcrypt from "bcryptjs";
import type { Firestore } from "firebase-admin/firestore";
import { COLLECTIONS } from "@/lib/db-types";
import { calculateGstInvoice, round2 } from "@/lib/gst";

type StoredDoc = Record<string, unknown>;
type WhereOp = "==" | "!=" | "in" | ">";

const DEMO_SNAPSHOT_VERSION = 1;
const DATE_TAG = "__carzoneDate";

interface WhereClause {
  field: string;
  op: WhereOp;
  value: unknown;
}

interface OrderClause {
  field: string;
  direction: "asc" | "desc";
}

function cloneValue<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return new Date(value.getTime()) as unknown as T;
  if (Array.isArray(value)) {
    return value.map((item) => cloneValue(item)) as unknown as T;
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) out[k] = cloneValue(v);
    }
    return out as T;
  }
  return value;
}

function encodeValue(value: unknown): unknown {
  if (value instanceof Date) {
    return { [DATE_TAG]: value.toISOString() };
  }
  if (Array.isArray(value)) {
    return value.map((item) => encodeValue(item));
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) out[k] = encodeValue(v);
    }
    return out;
  }
  return value;
}

function decodeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => decodeValue(item));
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record);
    if (keys.length === 1 && keys[0] === DATE_TAG && typeof record[DATE_TAG] === "string") {
      const parsed = new Date(record[DATE_TAG]);
      return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(record)) {
      out[k] = decodeValue(v);
    }
    return out;
  }
  return value;
}

function comparableValue(value: unknown): number | string | boolean | null {
  if (value instanceof Date) return value.getTime();
  if (
    typeof value === "number" ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  if (value === null || value === undefined) return null;
  return String(value);
}

function matchesClause(docData: StoredDoc, clause: WhereClause): boolean {
  const actual = docData[clause.field];
  if (clause.op === "==") {
    if (actual instanceof Date && clause.value instanceof Date) {
      return actual.getTime() === clause.value.getTime();
    }
    return actual === clause.value;
  }
  if (clause.op === "!=") {
    if (clause.value === null) return actual !== null && actual !== undefined;
    if (actual instanceof Date && clause.value instanceof Date) {
      return actual.getTime() !== clause.value.getTime();
    }
    return actual !== clause.value;
  }
  if (clause.op === "in") {
    return Array.isArray(clause.value) && clause.value.includes(actual);
  }
  if (clause.op === ">") {
    const a = comparableValue(actual);
    const b = comparableValue(clause.value);
    if (typeof a === "number" && typeof b === "number") return a > b;
    if (typeof a === "string" && typeof b === "string") return a > b;
    return false;
  }
  return false;
}

function compareDocs(a: StoredDoc, b: StoredDoc, orders: OrderClause[]): number {
  for (const order of orders) {
    const av = comparableValue(a[order.field]);
    const bv = comparableValue(b[order.field]);
    let cmp = 0;
    if (av === bv) cmp = 0;
    else if (av === null) cmp = -1;
    else if (bv === null) cmp = 1;
    else if (typeof av === "number" && typeof bv === "number") cmp = av - bv;
    else cmp = String(av).localeCompare(String(bv));

    if (cmp !== 0) {
      return order.direction === "desc" ? -cmp : cmp;
    }
  }
  return 0;
}

class DemoDocumentSnapshot {
  constructor(
    public readonly id: string,
    public readonly ref: DemoDocumentReference,
    private readonly raw: StoredDoc | undefined
  ) {}

  get exists(): boolean {
    return this.raw !== undefined;
  }

  data(): StoredDoc | undefined {
    return this.raw ? cloneValue(this.raw) : undefined;
  }
}

class DemoQuerySnapshot {
  constructor(public readonly docs: DemoDocumentSnapshot[]) {}

  get empty(): boolean {
    return this.docs.length === 0;
  }

  get size(): number {
    return this.docs.length;
  }
}

class DemoDocumentReference {
  constructor(
    private readonly db: DemoFirestore,
    public readonly collectionName: string,
    public readonly id: string
  ) {}

  get path(): string {
    return `${this.collectionName}/${this.id}`;
  }

  async get(): Promise<DemoDocumentSnapshot> {
    return this.db.readDoc(this);
  }

  async set(data: StoredDoc, options?: { merge?: boolean }): Promise<void> {
    this.db.writeDoc(this, data, Boolean(options?.merge));
  }

  async update(patch: StoredDoc): Promise<void> {
    this.db.updateDoc(this, patch);
  }

  async delete(): Promise<void> {
    this.db.deleteDoc(this);
  }
}

class DemoQuery {
  constructor(
    protected readonly db: DemoFirestore,
    public readonly collectionName: string,
    protected readonly wheres: WhereClause[] = [],
    protected readonly orders: OrderClause[] = [],
    protected readonly limitCount?: number
  ) {}

  where(field: string, op: WhereOp, value: unknown): DemoQuery {
    return new DemoQuery(
      this.db,
      this.collectionName,
      [...this.wheres, { field, op, value }],
      this.orders,
      this.limitCount
    );
  }

  orderBy(field: string, direction: "asc" | "desc" = "asc"): DemoQuery {
    return new DemoQuery(
      this.db,
      this.collectionName,
      this.wheres,
      [...this.orders, { field, direction }],
      this.limitCount
    );
  }

  limit(n: number): DemoQuery {
    return new DemoQuery(this.db, this.collectionName, this.wheres, this.orders, n);
  }

  select(): DemoQuery {
    return this;
  }

  async get(): Promise<DemoQuerySnapshot> {
    return this.db.executeQuery(
      this.collectionName,
      this.wheres,
      this.orders,
      this.limitCount
    );
  }
}

class DemoCollectionReference extends DemoQuery {
  doc(id?: string): DemoDocumentReference {
    const docId = id && id.length > 0 ? id : this.db.nextId();
    return new DemoDocumentReference(this.db, this.collectionName, docId);
  }
}

class DemoWriteBatch {
  private readonly ops: Array<() => void> = [];

  set(ref: DemoDocumentReference, data: StoredDoc, options?: { merge?: boolean }): DemoWriteBatch {
    const snapshot = cloneValue(data);
    this.ops.push(() => {
      void ref.set(snapshot, options);
    });
    return this;
  }

  update(ref: DemoDocumentReference, patch: StoredDoc): DemoWriteBatch {
    const snapshot = cloneValue(patch);
    this.ops.push(() => {
      void ref.update(snapshot);
    });
    return this;
  }

  delete(ref: DemoDocumentReference): DemoWriteBatch {
    this.ops.push(() => {
      void ref.delete();
    });
    return this;
  }

  async commit(): Promise<void> {
    for (const op of this.ops) {
      op();
    }
    this.ops.length = 0;
  }
}

class DemoTransaction {
  constructor(private readonly db: DemoFirestore) {}

  async get(
    target: DemoDocumentReference | DemoQuery
  ): Promise<DemoDocumentSnapshot | DemoQuerySnapshot> {
    return target.get();
  }

  async getAll(...refs: DemoDocumentReference[]): Promise<DemoDocumentSnapshot[]> {
    return this.db.getAll(...refs);
  }

  set(ref: DemoDocumentReference, data: StoredDoc, options?: { merge?: boolean }): DemoTransaction {
    this.db.writeDoc(ref, data, Boolean(options?.merge));
    return this;
  }

  update(ref: DemoDocumentReference, patch: StoredDoc): DemoTransaction {
    this.db.updateDoc(ref, patch);
    return this;
  }

  delete(ref: DemoDocumentReference): DemoTransaction {
    this.db.deleteDoc(ref);
    return this;
  }
}

export class DemoFirestore {
  private readonly collections = new Map<string, Map<string, StoredDoc>>();
  private idCounter = 1;
  private txChain: Promise<void> = Promise.resolve();

  nextId(): string {
    return `demo_${this.idCounter++}_${Date.now().toString(36)}`;
  }

  settings(): void {
    // No-op in demo mode
  }

  collection(name: string): DemoCollectionReference {
    return new DemoCollectionReference(this, name);
  }

  private getMap(name: string): Map<string, StoredDoc> {
    let col = this.collections.get(name);
    if (!col) {
      col = new Map<string, StoredDoc>();
      this.collections.set(name, col);
    }
    return col;
  }

  readDoc(ref: DemoDocumentReference): DemoDocumentSnapshot {
    const raw = this.getMap(ref.collectionName).get(ref.id);
    return new DemoDocumentSnapshot(ref.id, ref, raw);
  }

  writeDoc(ref: DemoDocumentReference, data: StoredDoc, merge: boolean): void {
    const col = this.getMap(ref.collectionName);
    const cloned = cloneValue(data);
    if (merge) {
      const existing = col.get(ref.id) ?? {};
      col.set(ref.id, { ...cloneValue(existing), ...cloned });
    } else {
      col.set(ref.id, cloned);
    }
  }

  updateDoc(ref: DemoDocumentReference, patch: StoredDoc): void {
    const col = this.getMap(ref.collectionName);
    const existing = col.get(ref.id);
    if (!existing) {
      throw new Error(`Demo document not found: ${ref.path}`);
    }
    col.set(ref.id, { ...cloneValue(existing), ...cloneValue(patch) });
  }

  deleteDoc(ref: DemoDocumentReference): void {
    this.getMap(ref.collectionName).delete(ref.id);
  }

  executeQuery(
    collectionName: string,
    wheres: WhereClause[],
    orders: OrderClause[],
    limitCount?: number
  ): DemoQuerySnapshot {
    const col = this.getMap(collectionName);
    let entries = Array.from(col.entries()).filter(([, doc]) =>
      wheres.every((w) => matchesClause(doc, w))
    );

    if (orders.length > 0) {
      entries.sort(([, a], [, b]) => compareDocs(a, b, orders));
    }

    if (limitCount !== undefined && limitCount >= 0) {
      entries = entries.slice(0, limitCount);
    }

    const docs = entries.map(
      ([id, data]) =>
        new DemoDocumentSnapshot(
          id,
          new DemoDocumentReference(this, collectionName, id),
          data
        )
    );
    return new DemoQuerySnapshot(docs);
  }

  async getAll(...refs: DemoDocumentReference[]): Promise<DemoDocumentSnapshot[]> {
    return refs.map((ref) => this.readDoc(ref));
  }

  batch(): DemoWriteBatch {
    return new DemoWriteBatch();
  }

  async runTransaction<T>(fn: (tx: DemoTransaction) => Promise<T>): Promise<T> {
    let release!: () => void;
    const prev = this.txChain;
    this.txChain = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await fn(new DemoTransaction(this));
    } finally {
      release();
    }
  }

  exportSnapshot(): string {
    const collectionsObj: Record<string, Record<string, unknown>> = {};
    for (const [colName, docs] of this.collections.entries()) {
      const colObj: Record<string, unknown> = {};
      for (const [docId, docData] of docs.entries()) {
        colObj[docId] = encodeValue(docData);
      }
      collectionsObj[colName] = colObj;
    }
    return JSON.stringify({
      v: DEMO_SNAPSHOT_VERSION,
      idCounter: this.idCounter,
      collections: collectionsObj,
    });
  }

  importSnapshot(raw: string): boolean {
    try {
      const parsed = JSON.parse(raw) as {
        v?: number;
        idCounter?: number;
        collections?: Record<string, Record<string, unknown>>;
      };
      if (parsed.v !== DEMO_SNAPSHOT_VERSION || !parsed.collections) {
        return false;
      }
      this.collections.clear();
      this.idCounter =
        typeof parsed.idCounter === "number" && parsed.idCounter > 0
          ? parsed.idCounter
          : 1;
      for (const [colName, docs] of Object.entries(parsed.collections)) {
        if (!docs || typeof docs !== "object") continue;
        const map = new Map<string, StoredDoc>();
        for (const [docId, encodedDoc] of Object.entries(docs)) {
          const decoded = decodeValue(encodedDoc);
          if (decoded && typeof decoded === "object" && !Array.isArray(decoded)) {
            map.set(docId, decoded as StoredDoc);
          }
        }
        this.collections.set(colName, map);
      }
      return true;
    } catch {
      return false;
    }
  }
}

function hoursFromNow(hours: number): Date {
  return new Date(Date.now() + hours * 60 * 60 * 1000);
}

function daysAgo(days: number, hour = 11, minute = 30): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, minute, 0, 0);
  return d;
}

function dateKeyDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function seedDemoDatabase(db: DemoFirestore): void {
  const now = new Date();
  const year = now.getFullYear();
  const adminHash = bcrypt.hashSync("Admin@123", 8);
  const accountsHash = bcrypt.hashSync("Accounts@123", 8);

  const put = (col: string, id: string, data: StoredDoc) => {
    db.writeDoc(new DemoDocumentReference(db, col, id), data, false);
  };

  // Fixed IDs keep JWT sessions valid across serverless instances
  put(COLLECTIONS.USERS, "demo-user-admin", {
    name: "Arjun Menon",
    email: "admin@carzonepro.in",
    phone: "+91 98470 54321",
    passwordHash: adminHash,
    role: "ADMIN",
    isActive: true,
    lastLoginAt: hoursFromNow(-2),
    createdAt: daysAgo(90),
    updatedAt: now,
  });
  put(COLLECTIONS.USERS, "demo-user-accounts", {
    name: "Meera Nair",
    email: "accounts@carzonepro.in",
    phone: "+91 98471 88210",
    passwordHash: accountsHash,
    role: "ACCOUNTANT",
    isActive: true,
    lastLoginAt: hoursFromNow(-1),
    createdAt: daysAgo(90),
    updatedAt: now,
  });
  put(COLLECTIONS.USERS, "demo-user-rahul", {
    name: "Rahul Krishnan",
    email: "rahul.accounts@carzonepro.in",
    phone: "+91 97450 33190",
    passwordHash: accountsHash,
    role: "ACCOUNTANT",
    isActive: true,
    lastLoginAt: null,
    createdAt: daysAgo(60),
    updatedAt: now,
  });

  const products = [
    { id: "demo-prod-1", sku: "AUD-SNY-XAV3200", name: 'Sony XAV-AX3200 6.95" CarPlay Stereo', category: "Audio & Infotainment", compatibleModels: "Universal 2-DIN", hsnCode: "8527", purchasePrice: 14500, sellingPrice: 19990, gstRate: 18, stock: 8, lowStockThreshold: 4, unit: "PCS", supplierName: "Apex Auto Audio" },
    { id: "demo-prod-2", sku: "AUD-JBL-STAGE3", name: "JBL Stage3 627F Coaxial Speakers (Pair)", category: "Audio & Infotainment", compatibleModels: "Creta, Seltos, Swift, Baleno", hsnCode: "8518", purchasePrice: 3100, sellingPrice: 4490, gstRate: 18, stock: 14, lowStockThreshold: 5, unit: "PAIR", supplierName: "Apex Auto Audio" },
    { id: "demo-prod-3", sku: "LGT-H4-LED120", name: "Osram 120W Dual-Beam LED Headlight Kit", category: "Lighting", compatibleModels: "Swift, i20, Dzire, Innova", hsnCode: "8512", purchasePrice: 2800, sellingPrice: 4200, gstRate: 18, stock: 3, lowStockThreshold: 5, unit: "SET", supplierName: "LumaTech Auto" },
    { id: "demo-prod-4", sku: "INT-7D-CRETA", name: "Custom 7D Diamond Floor Mats (Black/Beige)", category: "Interior", compatibleModels: "Hyundai Creta / Kia Seltos", hsnCode: "8708", purchasePrice: 2900, sellingPrice: 4800, gstRate: 18, stock: 6, lowStockThreshold: 3, unit: "SET", supplierName: "Royal Auto Trim" },
    { id: "demo-prod-5", sku: "INT-SEAT-NAPA", name: "Artisan Nappa Leather Seat Covers", category: "Interior", compatibleModels: "Innova Hycross, XUV700, Hector", hsnCode: "9401", purchasePrice: 8200, sellingPrice: 12900, gstRate: 18, stock: 2, lowStockThreshold: 3, unit: "SET", supplierName: "Royal Auto Trim" },
    { id: "demo-prod-6", sku: "DET-CER-9H", name: "9H Nano Ceramic Coating Kit (50ml)", category: "Detailing & Care", compatibleModels: "All Vehicles", hsnCode: "3405", purchasePrice: 3400, sellingPrice: 6500, gstRate: 18, stock: 9, lowStockThreshold: 4, unit: "KIT", supplierName: "GlossPro Supplies" },
    { id: "demo-prod-7", sku: "SEC-70M-A810", name: "70mai A810 4K Dual-Channel Dashcam", category: "Safety & Cameras", compatibleModels: "All Vehicles", hsnCode: "8525", purchasePrice: 11200, sellingPrice: 15490, gstRate: 18, stock: 4, lowStockThreshold: 3, unit: "PCS", supplierName: "Apex Auto Audio" },
    { id: "demo-prod-8", sku: "SEC-CAM-360", name: "HD 360-Degree Surround Camera System", category: "Safety & Cameras", compatibleModels: "SUVs & Sedans", hsnCode: "8525", purchasePrice: 9500, sellingPrice: 14500, gstRate: 18, stock: 2, lowStockThreshold: 4, unit: "KIT", supplierName: "LumaTech Auto" },
    { id: "demo-prod-9", sku: "EXT-PPF-MATTE", name: "Self-Healing TPU PPF Roll (Full Body)", category: "Exterior & Protection", compatibleModels: "All Vehicles", hsnCode: "3919", purchasePrice: 28000, sellingPrice: 45000, gstRate: 18, stock: 5, lowStockThreshold: 2, unit: "ROLL", supplierName: "GlossPro Supplies" },
    { id: "demo-prod-10", sku: "EXT-SUN-FILM", name: "Ceramic IR Heat-Rejection Sun Film", category: "Exterior & Protection", compatibleModels: "All Vehicles", hsnCode: "3919", purchasePrice: 4600, sellingPrice: 7800, gstRate: 18, stock: 11, lowStockThreshold: 4, unit: "ROLL", supplierName: "GlossPro Supplies" },
    { id: "demo-prod-11", sku: "UTL-BOSCH-WPR", name: "Bosch AeroTwin Wiper Blade Set", category: "Utility & Spares", compatibleModels: "Universal", hsnCode: "8512", purchasePrice: 680, sellingPrice: 1150, gstRate: 18, stock: 18, lowStockThreshold: 6, unit: "SET", supplierName: "LumaTech Auto" },
    { id: "demo-prod-12", sku: "LGT-AMB-64", name: "64-Color Fiber Ambient Interior Light Kit", category: "Lighting", compatibleModels: "All Cars", hsnCode: "8512", purchasePrice: 3600, sellingPrice: 6200, gstRate: 18, stock: 3, lowStockThreshold: 4, unit: "KIT", supplierName: "LumaTech Auto" },
  ];

  for (const p of products) {
    put(COLLECTIONS.PRODUCTS, p.id, {
      sku: p.sku,
      name: p.name,
      category: p.category,
      compatibleModels: p.compatibleModels,
      hsnCode: p.hsnCode,
      purchasePrice: p.purchasePrice,
      sellingPrice: p.sellingPrice,
      gstRate: p.gstRate,
      stock: p.stock,
      lowStockThreshold: p.lowStockThreshold,
      unit: p.unit,
      supplierName: p.supplierName,
      isActive: true,
      createdAt: daysAgo(45),
      updatedAt: daysAgo(2),
    });
  }

  const jobs = [
    {
      id: "demo-job-101",
      jobNumber: `JOB-${year}-101`,
      vehicleNumber: "KL-07-CZ-4821",
      customerName: "Anandhu Vijayan",
      customerPhone: "+91 98470 11223",
      carMakeModel: "Hyundai Creta SX(O)",
      accessoriesSummary: "Sony CarPlay Stereo + JBL Speakers + 7D Mats",
      laborCharge: 2500,
      laborGstRate: 18,
      assignedTechnician: "Suresh Babu",
      priority: "HIGH",
      status: "IN_PROGRESS",
      deadline: hoursFromNow(5),
      completedAt: null,
      stockDeducted: true,
      notes: "Customer requested delivery before 6 PM.",
      createdAt: hoursFromNow(-6),
      items: [
        { id: "ji-1", workJobId: "demo-job-101", productId: "demo-prod-1", itemName: products[0].name, sku: products[0].sku, quantity: 1, unitPrice: 19990, gstRate: 18 },
        { id: "ji-2", workJobId: "demo-job-101", productId: "demo-prod-2", itemName: products[1].name, sku: products[1].sku, quantity: 1, unitPrice: 4490, gstRate: 18 },
        { id: "ji-3", workJobId: "demo-job-101", productId: "demo-prod-4", itemName: products[3].name, sku: products[3].sku, quantity: 1, unitPrice: 4800, gstRate: 18 },
      ],
    },
    {
      id: "demo-job-102",
      jobNumber: `JOB-${year}-102`,
      vehicleNumber: "KL-01-BM-9012",
      customerName: "Priya George",
      customerPhone: "+91 94471 55678",
      carMakeModel: "Toyota Innova Hycross",
      accessoriesSummary: "Nappa Seat Covers + 70mai 4K Dashcam",
      laborCharge: 3000,
      laborGstRate: 18,
      assignedTechnician: "Nithin Raj",
      priority: "MEDIUM",
      status: "PENDING",
      deadline: hoursFromNow(22),
      completedAt: null,
      stockDeducted: false,
      notes: "Hardwire dashcam kit with parking monitor.",
      createdAt: hoursFromNow(-3),
      items: [
        { id: "ji-4", workJobId: "demo-job-102", productId: "demo-prod-5", itemName: products[4].name, sku: products[4].sku, quantity: 1, unitPrice: 12900, gstRate: 18 },
        { id: "ji-5", workJobId: "demo-job-102", productId: "demo-prod-7", itemName: products[6].name, sku: products[6].sku, quantity: 1, unitPrice: 15490, gstRate: 18 },
      ],
    },
    {
      id: "demo-job-103",
      jobNumber: `JOB-${year}-103`,
      vehicleNumber: "KL-42-K-7734",
      customerName: "Deepak Thomas",
      customerPhone: "+91 99951 44321",
      carMakeModel: "Mahindra XUV700 AX7",
      accessoriesSummary: "360 Camera Kit + 64-Color Ambient Lighting",
      laborCharge: 3500,
      laborGstRate: 18,
      assignedTechnician: "Suresh Babu",
      priority: "HIGH",
      status: "COMPLETED",
      deadline: hoursFromNow(2),
      completedAt: hoursFromNow(-1),
      stockDeducted: true,
      notes: "Ready for POS billing and customer pickup.",
      createdAt: daysAgo(1, 10, 0),
      items: [
        { id: "ji-6", workJobId: "demo-job-103", productId: "demo-prod-8", itemName: products[7].name, sku: products[7].sku, quantity: 1, unitPrice: 14500, gstRate: 18 },
        { id: "ji-7", workJobId: "demo-job-103", productId: "demo-prod-12", itemName: products[11].name, sku: products[11].sku, quantity: 1, unitPrice: 6200, gstRate: 18 },
      ],
    },
    {
      id: "demo-job-104",
      jobNumber: `JOB-${year}-104`,
      vehicleNumber: "KL-08-AW-3310",
      customerName: "Sreelakshmi Nair",
      customerPhone: "+91 98950 77812",
      carMakeModel: "Maruti Swift ZXi+",
      accessoriesSummary: "Osram LED Headlight Kit + Sun Film",
      laborCharge: 1200,
      laborGstRate: 18,
      assignedTechnician: "Kiran Das",
      priority: "LOW",
      status: "COMPLETED",
      deadline: daysAgo(2, 17, 0),
      completedAt: daysAgo(2, 15, 30),
      stockDeducted: true,
      notes: "Billed and handed over.",
      createdAt: daysAgo(3, 10, 15),
      items: [
        { id: "ji-8", workJobId: "demo-job-104", productId: "demo-prod-3", itemName: products[2].name, sku: products[2].sku, quantity: 1, unitPrice: 4200, gstRate: 18 },
        { id: "ji-9", workJobId: "demo-job-104", productId: "demo-prod-10", itemName: products[9].name, sku: products[9].sku, quantity: 1, unitPrice: 7800, gstRate: 18 },
      ],
    },
    {
      id: "demo-job-105",
      jobNumber: `JOB-${year}-105`,
      vehicleNumber: "KL-07-DF-2104",
      customerName: "Muhammed Faisal",
      customerPhone: "+91 97440 99018",
      carMakeModel: "Kia Seltos GTX+",
      accessoriesSummary: "9H Ceramic Coating + Bosch Wiper Set",
      laborCharge: 4000,
      laborGstRate: 18,
      assignedTechnician: "Kiran Das",
      priority: "MEDIUM",
      status: "COMPLETED",
      deadline: daysAgo(1, 18, 0),
      completedAt: daysAgo(1, 16, 45),
      stockDeducted: true,
      notes: "Billed via UPI.",
      createdAt: daysAgo(2, 9, 30),
      items: [
        { id: "ji-10", workJobId: "demo-job-105", productId: "demo-prod-6", itemName: products[5].name, sku: products[5].sku, quantity: 1, unitPrice: 6500, gstRate: 18 },
        { id: "ji-11", workJobId: "demo-job-105", productId: "demo-prod-11", itemName: products[10].name, sku: products[10].sku, quantity: 1, unitPrice: 1150, gstRate: 18 },
      ],
    },
    {
      id: "demo-job-106",
      jobNumber: `JOB-${year}-106`,
      vehicleNumber: "TN-09-CQ-8840",
      customerName: "Vikram Sundar",
      customerPhone: "+91 98401 66234",
      carMakeModel: "BMW X1 sDrive18i",
      accessoriesSummary: "Full Body Self-Healing TPU PPF",
      laborCharge: 12000,
      laborGstRate: 18,
      assignedTechnician: "Nithin Raj",
      priority: "HIGH",
      status: "PENDING",
      deadline: hoursFromNow(48),
      completedAt: null,
      stockDeducted: false,
      notes: "Inter-state registration — apply IGST when invoicing.",
      createdAt: daysAgo(0, 9, 15),
      items: [
        { id: "ji-12", workJobId: "demo-job-106", productId: "demo-prod-9", itemName: products[8].name, sku: products[8].sku, quantity: 1, unitPrice: 45000, gstRate: 18 },
      ],
    },
  ];

  for (const job of jobs) {
    put(COLLECTIONS.WORK_JOBS, job.id, {
      ...job,
      assignedStaffId: null,
      updatedAt: job.completedAt ?? job.createdAt,
    });
  }

  const createSeedInvoice = (cfg: {
    id: string;
    invoiceNumber: string;
    invoiceDate: Date;
    workJobId: string | null;
    customerName: string;
    customerPhone: string;
    customerGstin?: string | null;
    vehicleNumber: string | null;
    carMakeModel: string | null;
    taxType: "INTRA_STATE" | "INTER_STATE";
    placeOfSupply: string;
    discount: number;
    paidRatio: number;
    paymentMode: string;
    notes: string | null;
    lines: Array<{ productId?: string | null; sku?: string | null; name: string; hsnCode?: string; quantity: number; unitPrice: number; gstRate: number }>;
  }) => {
    const calc = calculateGstInvoice(cfg.lines, cfg.discount, cfg.taxType);
    const paidAmount = round2(calc.grandTotal * cfg.paidRatio);
    const balanceDue = round2(Math.max(0, calc.grandTotal - paidAmount));
    const paymentStatus = balanceDue === 0 ? "PAID" : paidAmount > 0 ? "PARTIAL" : "UNPAID";

    put(COLLECTIONS.INVOICES, cfg.id, {
      invoiceNumber: cfg.invoiceNumber,
      invoiceDate: cfg.invoiceDate,
      workJobId: cfg.workJobId,
      customerName: cfg.customerName,
      customerPhone: cfg.customerPhone,
      customerGstin: cfg.customerGstin ?? null,
      vehicleNumber: cfg.vehicleNumber,
      carMakeModel: cfg.carMakeModel,
      taxType: cfg.taxType,
      placeOfSupply: cfg.placeOfSupply,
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
      paymentMode: cfg.paymentMode,
      notes: cfg.notes,
      createdById: "demo-user-accounts",
      createdAt: cfg.invoiceDate,
      updatedAt: cfg.invoiceDate,
      items: calc.items.map((item, idx) => ({
        id: `${cfg.id}-item-${idx + 1}`,
        invoiceId: cfg.id,
        ...item,
      })),
    });

    put(COLLECTIONS.LEDGER_ENTRIES, `demo-led-inv-${cfg.id}`, {
      entryDate: cfg.invoiceDate,
      partyType: "CUSTOMER",
      partyName: cfg.customerName,
      partyPhone: cfg.customerPhone,
      entryType: "DEBIT",
      transactionKind: "INVOICE_BILLED",
      amount: calc.grandTotal,
      paymentMode: "CREDIT",
      reference: cfg.invoiceNumber,
      notes: `Invoice ${cfg.invoiceNumber}`,
      invoiceId: cfg.id,
      expenseId: null,
      createdAt: cfg.invoiceDate,
    });

    if (paidAmount > 0) {
      put(COLLECTIONS.LEDGER_ENTRIES, `demo-led-pay-${cfg.id}`, {
        entryDate: cfg.invoiceDate,
        partyType: "CUSTOMER",
        partyName: cfg.customerName,
        partyPhone: cfg.customerPhone,
        entryType: "CREDIT",
        transactionKind: "CUSTOMER_PAYMENT",
        amount: paidAmount,
        paymentMode: cfg.paymentMode === "CREDIT" ? "CASH" : cfg.paymentMode,
        reference: cfg.invoiceNumber,
        notes: `Payment received against ${cfg.invoiceNumber}`,
        invoiceId: cfg.id,
        expenseId: null,
        createdAt: cfg.invoiceDate,
      });
    }
  };

  createSeedInvoice({
    id: "demo-inv-141",
    invoiceNumber: `CZ-${year}-0141`,
    invoiceDate: daysAgo(1, 17, 10),
    workJobId: "demo-job-105",
    customerName: "Muhammed Faisal",
    customerPhone: "+91 97440 99018",
    vehicleNumber: "KL-07-DF-2104",
    carMakeModel: "Kia Seltos GTX+",
    taxType: "INTRA_STATE",
    placeOfSupply: "Kerala (32)",
    discount: 500,
    paidRatio: 1,
    paymentMode: "UPI",
    notes: "Demo completed invoice",
    lines: [
      { productId: "demo-prod-6", sku: products[5].sku, name: products[5].name, hsnCode: "3405", quantity: 1, unitPrice: 6500, gstRate: 18 },
      { productId: "demo-prod-11", sku: products[10].sku, name: products[10].name, hsnCode: "8512", quantity: 1, unitPrice: 1150, gstRate: 18 },
      { name: "Fitment & Detailing Labor", hsnCode: "9987", quantity: 1, unitPrice: 4000, gstRate: 18 },
    ],
  });

  createSeedInvoice({
    id: "demo-inv-140",
    invoiceNumber: `CZ-${year}-0140`,
    invoiceDate: daysAgo(2, 16, 0),
    workJobId: "demo-job-104",
    customerName: "Sreelakshmi Nair",
    customerPhone: "+91 98950 77812",
    vehicleNumber: "KL-08-AW-3310",
    carMakeModel: "Maruti Swift ZXi+",
    taxType: "INTRA_STATE",
    placeOfSupply: "Kerala (32)",
    discount: 0,
    paidRatio: 1,
    paymentMode: "CASH",
    notes: null,
    lines: [
      { productId: "demo-prod-3", sku: products[2].sku, name: products[2].name, hsnCode: "8512", quantity: 1, unitPrice: 4200, gstRate: 18 },
      { productId: "demo-prod-10", sku: products[9].sku, name: products[9].name, hsnCode: "3919", quantity: 1, unitPrice: 7800, gstRate: 18 },
      { name: "Installation Labor", hsnCode: "9987", quantity: 1, unitPrice: 1200, gstRate: 18 },
    ],
  });

  createSeedInvoice({
    id: "demo-inv-139",
    invoiceNumber: `CZ-${year}-0139`,
    invoiceDate: daysAgo(0, 10, 45),
    workJobId: null,
    customerName: "Kochi Fleet Rentals",
    customerPhone: "+91 98470 30112",
    customerGstin: "32AADFK7721B1Z4",
    vehicleNumber: "KL-07-CQ-5501",
    carMakeModel: "Toyota Etios Fleet",
    taxType: "INTRA_STATE",
    placeOfSupply: "Kerala (32)",
    discount: 1000,
    paidRatio: 0.5,
    paymentMode: "BANK_TRANSFER",
    notes: "Balance due in 7 days",
    lines: [
      { productId: "demo-prod-2", sku: products[1].sku, name: products[1].name, hsnCode: "8518", quantity: 3, unitPrice: 4490, gstRate: 18 },
      { productId: "demo-prod-11", sku: products[10].sku, name: products[10].name, hsnCode: "8512", quantity: 4, unitPrice: 1150, gstRate: 18 },
    ],
  });

  createSeedInvoice({
    id: "demo-inv-138",
    invoiceNumber: `CZ-${year}-0138`,
    invoiceDate: daysAgo(5, 14, 20),
    workJobId: null,
    customerName: "Arvind Mathew",
    customerPhone: "+91 94460 88201",
    vehicleNumber: "KL-05-AT-1190",
    carMakeModel: "Honda Elevate ZX",
    taxType: "INTRA_STATE",
    placeOfSupply: "Kerala (32)",
    discount: 0,
    paidRatio: 1,
    paymentMode: "UPI",
    notes: null,
    lines: [
      { productId: "demo-prod-1", sku: products[0].sku, name: products[0].name, hsnCode: "8527", quantity: 1, unitPrice: 19990, gstRate: 18 },
      { productId: "demo-prod-7", sku: products[6].sku, name: products[6].name, hsnCode: "8525", quantity: 1, unitPrice: 15490, gstRate: 18 },
    ],
  });

  createSeedInvoice({
    id: "demo-inv-137",
    invoiceNumber: `CZ-${year}-0137`,
    invoiceDate: daysAgo(9, 12, 0),
    workJobId: null,
    customerName: "Malabar Motors Pvt Ltd",
    customerPhone: "+91 98462 44019",
    vehicleNumber: "KL-11-BR-6642",
    carMakeModel: "Hyundai Venue N-Line",
    taxType: "INTRA_STATE",
    placeOfSupply: "Kerala (32)",
    discount: 1500,
    paidRatio: 0,
    paymentMode: "CREDIT",
    notes: "Corporate credit account",
    lines: [
      { productId: "demo-prod-5", sku: products[4].sku, name: products[4].name, hsnCode: "9401", quantity: 1, unitPrice: 12900, gstRate: 18 },
      { productId: "demo-prod-4", sku: products[3].sku, name: products[3].name, hsnCode: "8708", quantity: 2, unitPrice: 4800, gstRate: 18 },
    ],
  });

  createSeedInvoice({
    id: "demo-inv-136",
    invoiceNumber: `CZ-${year}-0136`,
    invoiceDate: daysAgo(18, 15, 45),
    workJobId: null,
    customerName: "Karthik Ramesh",
    customerPhone: "+91 98401 22990",
    vehicleNumber: "TN-07-BX-4190",
    carMakeModel: "Skoda Slavia Style",
    taxType: "INTER_STATE",
    placeOfSupply: "Tamil Nadu (33)",
    discount: 0,
    paidRatio: 1,
    paymentMode: "BANK_TRANSFER",
    notes: "Inter-state IGST sale",
    lines: [
      { productId: "demo-prod-9", sku: products[8].sku, name: products[8].name, hsnCode: "3919", quantity: 1, unitPrice: 45000, gstRate: 18 },
    ],
  });

  const expenses = [
    { id: "demo-exp-77", expenseNumber: `EXP-${year}-077`, expenseDate: daysAgo(0, 9, 45), type: "SHOP_EXPENSE", category: "Utilities", title: "Electricity Bill - Fitment Bay", vendorName: "KSEB Ltd", billNumber: "KSEB-1226", amount: 8400, gstAmount: 0, totalAmount: 8400, paidAmount: 8400, paymentStatus: "PAID", paymentMode: "UPI" },
    { id: "demo-exp-78", expenseNumber: `EXP-${year}-078`, expenseDate: daysAgo(2, 11, 20), type: "SUPPLIER_PURCHASE", category: "Stock Restock", title: "Sony & JBL Audio Restock", vendorName: "Apex Auto Audio", billNumber: "AAA-884", amount: 38000, gstAmount: 6840, totalAmount: 44840, paidAmount: 25000, paymentStatus: "PARTIAL", paymentMode: "BANK_TRANSFER" },
    { id: "demo-exp-79", expenseNumber: `EXP-${year}-079`, expenseDate: daysAgo(4, 15, 10), type: "SUPPLIER_PURCHASE", category: "Stock Restock", title: "LED Kits & Ambient Lighting", vendorName: "LumaTech Auto", billNumber: "LTA-442", amount: 22000, gstAmount: 3960, totalAmount: 25960, paidAmount: 0, paymentStatus: "UNPAID", paymentMode: "CREDIT" },
    { id: "demo-exp-80", expenseNumber: `EXP-${year}-080`, expenseDate: daysAgo(6, 13, 0), type: "SHOP_EXPENSE", category: "Staff Welfare", title: "Technician Team Lunch & Coffee", vendorName: "Local Cafe", billNumber: null, amount: 1850, gstAmount: 0, totalAmount: 1850, paidAmount: 1850, paymentStatus: "PAID", paymentMode: "CASH" },
    { id: "demo-exp-81", expenseNumber: `EXP-${year}-081`, expenseDate: daysAgo(12, 10, 0), type: "SHOP_EXPENSE", category: "Rent", title: "Studio Rent - Edappally Bypass", vendorName: "Prestige Properties", billNumber: "RENT-DEC", amount: 45000, gstAmount: 0, totalAmount: 45000, paidAmount: 45000, paymentStatus: "PAID", paymentMode: "BANK_TRANSFER" },
  ];

  for (const exp of expenses) {
    put(COLLECTIONS.EXPENSES, exp.id, {
      ...exp,
      notes: null,
      createdById: "demo-user-accounts",
      createdAt: exp.expenseDate,
      updatedAt: exp.expenseDate,
    });

    if (exp.type === "SUPPLIER_PURCHASE" && exp.vendorName) {
      put(COLLECTIONS.LEDGER_ENTRIES, `demo-led-bill-${exp.id}`, {
        entryDate: exp.expenseDate,
        partyType: "SUPPLIER",
        partyName: exp.vendorName,
        partyPhone: null,
        entryType: "CREDIT",
        transactionKind: "PURCHASE_BILL",
        amount: exp.totalAmount,
        paymentMode: "CREDIT",
        reference: exp.billNumber || exp.expenseNumber,
        notes: exp.title,
        invoiceId: null,
        expenseId: exp.id,
        createdAt: exp.expenseDate,
      });
      if (exp.paidAmount > 0) {
        put(COLLECTIONS.LEDGER_ENTRIES, `demo-led-spay-${exp.id}`, {
          entryDate: exp.expenseDate,
          partyType: "SUPPLIER",
          partyName: exp.vendorName,
          partyPhone: null,
          entryType: "DEBIT",
          transactionKind: "SUPPLIER_PAYMENT",
          amount: exp.paidAmount,
          paymentMode: exp.paymentMode === "CREDIT" ? "BANK_TRANSFER" : exp.paymentMode,
          reference: exp.billNumber || exp.expenseNumber,
          notes: `Paid against ${exp.billNumber || exp.expenseNumber}`,
          invoiceId: null,
          expenseId: exp.id,
          createdAt: exp.expenseDate,
        });
      }
    }
  }

  const yesterday = dateKeyDaysAgo(1);
  put(COLLECTIONS.DAILY_RECONCILIATIONS, yesterday, {
    dateKey: yesterday,
    systemCash: 15576,
    systemUpi: 13157,
    systemBank: 0,
    physicalCash: 15576,
    variance: 0,
    status: "RECONCILED",
    notes: "Balanced end-of-day drawer (demo)",
    reconciledById: "demo-user-accounts",
    reconciledByName: "Meera Nair",
    createdAt: daysAgo(1, 20, 0),
    updatedAt: daysAgo(1, 20, 0),
  });

  const logs = [
    { id: "demo-log-1", userId: "demo-user-admin", userName: "Arjun Menon", userRole: "ADMIN", action: "WORK_CREATED", entityType: "WorkJob", entityId: "demo-job-101", details: `Created job JOB-${year}-101 for KL-07-CZ-4821 (Hyundai Creta SX(O))`, createdAt: hoursFromNow(-6) },
    { id: "demo-log-2", userId: "demo-user-accounts", userName: "Meera Nair", userRole: "ACCOUNTANT", action: "INVOICE_CREATED", entityType: "Invoice", entityId: "demo-inv-141", details: `Generated GST Invoice CZ-${year}-0141 for JOB-${year}-105 (UPI Paid)`, createdAt: daysAgo(1, 17, 10) },
    { id: "demo-log-3", userId: "demo-user-admin", userName: "Arjun Menon", userRole: "ADMIN", action: "WORK_COMPLETED", entityType: "WorkJob", entityId: "demo-job-103", details: `Marked JOB-${year}-103 (KL-42-K-7734) as COMPLETED`, createdAt: hoursFromNow(-1) },
    { id: "demo-log-4", userId: "demo-user-admin", userName: "Arjun Menon", userRole: "ADMIN", action: "PRODUCT_STOCK_ALERT", entityType: "Product", entityId: null, details: "4 SKUs are at or below low-stock threshold", createdAt: hoursFromNow(-0.5) },
  ];

  for (const log of logs) {
    put(COLLECTIONS.AUDIT_LOGS, log.id, log);
  }

  put(COLLECTIONS.COUNTERS, "workJobs", { seq: 107, updatedAt: now });
  put(COLLECTIONS.COUNTERS, "invoices", { seq: 142, updatedAt: now });
  put(COLLECTIONS.COUNTERS, "expenses", { seq: 82, updatedAt: now });
  put(COLLECTIONS.SETTINGS, "shop", {
    upiId: "carzonepro@okaxis",
    payeeName: "CarZone Auto Accessories",
    updatedAt: now,
  });
}

const demoStorage = new AsyncLocalStorage<DemoFirestore>();

const globalForDemo = globalThis as unknown as {
  carzoneDemoFirestore?: DemoFirestore;
};

export function createFreshDemoFirestore(): DemoFirestore {
  const db = new DemoFirestore();
  seedDemoDatabase(db);
  return db;
}

export function deserializeDemoFirestore(raw?: string | null): DemoFirestore {
  const db = new DemoFirestore();
  if (raw && db.importSnapshot(raw)) {
    return db;
  }
  seedDemoDatabase(db);
  return db;
}

export function runWithDemoFirestore<T>(
  db: DemoFirestore,
  fn: () => Promise<T>
): Promise<T> {
  return demoStorage.run(db, fn);
}

export function isInsideScopedDemoRequest(): boolean {
  return Boolean(demoStorage.getStore());
}

export function getDemoFirestoreDb(): Firestore {
  const scoped = demoStorage.getStore();
  if (scoped) {
    return scoped as unknown as Firestore;
  }
  if (!globalForDemo.carzoneDemoFirestore) {
    globalForDemo.carzoneDemoFirestore = createFreshDemoFirestore();
  }
  return globalForDemo.carzoneDemoFirestore as unknown as Firestore;
}
