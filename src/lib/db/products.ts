import { getFirestoreDb } from "@/lib/firebase-admin";
import { COLLECTIONS, docToProduct, type DbProduct } from "@/lib/db-types";
import { fetchDocsByIds } from "@/lib/db/counters";
import { HttpAppError } from "@/lib/db/errors";
import type { ParsedInventoryRow } from "@/lib/excel";

export async function listProducts(activeOnly = true): Promise<DbProduct[]> {
  const db = getFirestoreDb();
  const snap = activeOnly
    ? await db.collection(COLLECTIONS.PRODUCTS).where("isActive", "==", true).get()
    : await db.collection(COLLECTIONS.PRODUCTS).get();

  const products = snap.docs.map(docToProduct);
  products.sort((a, b) => a.name.localeCompare(b.name));
  return products;
}

export async function getProductById(id: string): Promise<DbProduct | null> {
  if (!id) return null;
  const db = getFirestoreDb();
  const snap = await db.collection(COLLECTIONS.PRODUCTS).doc(id).get();
  if (!snap.exists) return null;
  return docToProduct(snap);
}

export async function getProductsByIds(ids: string[]): Promise<DbProduct[]> {
  const db = getFirestoreDb();
  const snaps = await fetchDocsByIds(db, COLLECTIONS.PRODUCTS, ids);
  return snaps.filter((s) => s.exists).map(docToProduct);
}

export async function getProductsBySkus(skus: string[]): Promise<DbProduct[]> {
  const unique = Array.from(new Set(skus.map((s) => s.trim().toUpperCase()).filter(Boolean)));
  if (unique.length === 0) return [];
  const db = getFirestoreDb();
  const col = db.collection(COLLECTIONS.PRODUCTS);
  const results: DbProduct[] = [];

  for (let i = 0; i < unique.length; i += 30) {
    const chunk = unique.slice(i, i + 30);
    const snap = await col.where("sku", "in", chunk).get();
    results.push(...snap.docs.map(docToProduct));
  }
  return results;
}

export interface UpsertProductInput {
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
}

export async function createOrReactivateProduct(
  input: UpsertProductInput
): Promise<DbProduct> {
  const db = getFirestoreDb();
  const col = db.collection(COLLECTIONS.PRODUCTS);
  const sku = input.sku.trim().toUpperCase();

  return db.runTransaction(async (tx) => {
    const dupSnap = await tx.get(col.where("sku", "==", sku).limit(1));
    const now = new Date();

    const payload = {
      sku,
      name: input.name.trim(),
      category: input.category.trim(),
      compatibleModels: input.compatibleModels.trim(),
      hsnCode: input.hsnCode.trim() || "8708",
      purchasePrice: input.purchasePrice,
      sellingPrice: input.sellingPrice,
      gstRate: input.gstRate,
      stock: input.stock,
      lowStockThreshold: input.lowStockThreshold,
      unit: input.unit.trim().toUpperCase(),
      supplierName: input.supplierName?.trim() || null,
      isActive: true,
      updatedAt: now,
    };

    if (!dupSnap.empty) {
      const dupDoc = dupSnap.docs[0];
      const existing = docToProduct(dupDoc);
      if (existing.isActive) {
        throw new HttpAppError(409, `SKU "${sku}" already exists in catalog`);
      }
      tx.update(dupDoc.ref, payload);
      return {
        ...existing,
        ...payload,
      };
    }

    const newRef = col.doc();
    const createdData = { ...payload, createdAt: now };
    tx.set(newRef, createdData);
    return {
      id: newRef.id,
      ...createdData,
    };
  });
}

export async function updateProductById(
  id: string,
  patch: Partial<UpsertProductInput>,
  options?: { requireActive?: boolean; duplicateSkuMessage?: (sku: string) => string }
): Promise<DbProduct> {
  const db = getFirestoreDb();
  const col = db.collection(COLLECTIONS.PRODUCTS);
  const ref = col.doc(id);

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      throw new HttpAppError(404, "Product not found");
    }
    const existing = docToProduct(snap);
    if (options?.requireActive && !existing.isActive) {
      throw new HttpAppError(404, "Product not found");
    }

    const normalizedSku = patch.sku ? patch.sku.trim().toUpperCase() : undefined;
    if (normalizedSku && normalizedSku !== existing.sku) {
      const conflictSnap = await tx.get(col.where("sku", "==", normalizedSku).limit(1));
      if (!conflictSnap.empty && conflictSnap.docs[0].id !== id) {
        const msg =
          options?.duplicateSkuMessage?.(normalizedSku) ??
          `SKU "${normalizedSku}" already exists`;
        throw new HttpAppError(409, msg);
      }
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (normalizedSku !== undefined) updates.sku = normalizedSku;
    if (patch.name !== undefined) updates.name = patch.name.trim();
    if (patch.category !== undefined) updates.category = patch.category.trim();
    if (patch.compatibleModels !== undefined) {
      updates.compatibleModels = patch.compatibleModels.trim();
    }
    if (patch.hsnCode !== undefined) updates.hsnCode = patch.hsnCode.trim();
    if (patch.purchasePrice !== undefined) updates.purchasePrice = patch.purchasePrice;
    if (patch.sellingPrice !== undefined) updates.sellingPrice = patch.sellingPrice;
    if (patch.gstRate !== undefined) updates.gstRate = patch.gstRate;
    if (patch.stock !== undefined) updates.stock = patch.stock;
    if (patch.lowStockThreshold !== undefined) {
      updates.lowStockThreshold = patch.lowStockThreshold;
    }
    if (patch.unit !== undefined) updates.unit = patch.unit.trim().toUpperCase();
    if (patch.supplierName !== undefined) {
      updates.supplierName = patch.supplierName?.trim() || null;
    }

    tx.update(ref, updates);
    return { ...existing, ...updates } as DbProduct;
  });
}

export async function deleteOrDeactivateProduct(id: string): Promise<DbProduct> {
  const db = getFirestoreDb();
  const ref = db.collection(COLLECTIONS.PRODUCTS).doc(id);

  const [snap, invRef, workRef] = await Promise.all([
    ref.get(),
    db
      .collection(COLLECTIONS.INVOICES)
      .where("itemProductIds", "array-contains", id)
      .limit(1)
      .get(),
    db
      .collection(COLLECTIONS.WORK_JOBS)
      .where("itemProductIds", "array-contains", id)
      .limit(1)
      .get(),
  ]);

  if (!snap.exists) {
    throw new HttpAppError(404, "Product not found");
  }
  const existing = docToProduct(snap);

  if (!invRef.empty || !workRef.empty) {
    await ref.update({ isActive: false, updatedAt: new Date() });
  } else {
    await ref.delete();
  }

  return existing;
}

export async function bulkUpsertProducts(
  rows: ParsedInventoryRow[]
): Promise<{ createdCount: number; updatedCount: number }> {
  const db = getFirestoreDb();
  const col = db.collection(COLLECTIONS.PRODUCTS);
  const existingProducts = await getProductsBySkus(rows.map((r) => r.sku));
  const bySku = new Map(existingProducts.map((p) => [p.sku.toUpperCase(), p]));

  let createdCount = 0;
  let updatedCount = 0;
  const now = new Date();

  for (let i = 0; i < rows.length; i += 400) {
    const chunk = rows.slice(i, i + 400);
    const batch = db.batch();

    for (const row of chunk) {
      const normalizedSku = row.sku.trim().toUpperCase();
      const existing = bySku.get(normalizedSku);
      const data = {
        sku: normalizedSku,
        name: row.name,
        category: row.category,
        compatibleModels: row.compatibleModels,
        hsnCode: row.hsnCode,
        purchasePrice: row.purchasePrice,
        sellingPrice: row.sellingPrice,
        gstRate: row.gstRate,
        stock: row.stock,
        lowStockThreshold: row.lowStockThreshold,
        unit: row.unit,
        supplierName: row.supplierName,
        isActive: true,
        updatedAt: now,
      };

      if (existing) {
        batch.update(col.doc(existing.id), data);
        updatedCount += 1;
      } else {
        const ref = col.doc();
        batch.set(ref, { ...data, createdAt: now });
        bySku.set(normalizedSku, { id: ref.id, ...data, createdAt: now });
        createdCount += 1;
      }
    }

    await batch.commit();
  }

  return { createdCount, updatedCount };
}

