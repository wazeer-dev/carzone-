import { getFirestoreDb } from "@/lib/firebase-admin";
import { COLLECTIONS, toDate, type DbShopSettings } from "@/lib/db-types";

const SHOP_DOC_ID = "shop";

export function getDefaultShopSettings(): DbShopSettings {
  return {
    upiId: (
      process.env.SHOP_UPI_ID ||
      process.env.NEXT_PUBLIC_SHOP_UPI_ID ||
      "carzonepro@okaxis"
    ).trim(),
    payeeName: (
      process.env.SHOP_NAME ||
      process.env.NEXT_PUBLIC_APP_NAME ||
      "CarZone Auto Accessories"
    ).trim(),
    updatedAt: new Date(),
  };
}

export async function getShopSettings(): Promise<DbShopSettings> {
  const db = getFirestoreDb();
  const snap = await db.collection(COLLECTIONS.SETTINGS).doc(SHOP_DOC_ID).get();
  const defaults = getDefaultShopSettings();
  if (!snap.exists) return defaults;
  const data = snap.data() ?? {};
  return {
    upiId: typeof data.upiId === "string" && data.upiId.trim() ? data.upiId.trim() : defaults.upiId,
    payeeName:
      typeof data.payeeName === "string" && data.payeeName.trim()
        ? data.payeeName.trim()
        : defaults.payeeName,
    updatedAt: toDate(data.updatedAt, defaults.updatedAt),
  };
}

export async function updateShopSettings(patch: {
  upiId: string;
  payeeName: string;
}): Promise<DbShopSettings> {
  const db = getFirestoreDb();
  const now = new Date();
  const next: DbShopSettings = {
    upiId: patch.upiId.trim(),
    payeeName: patch.payeeName.trim(),
    updatedAt: now,
  };
  await db
    .collection(COLLECTIONS.SETTINGS)
    .doc(SHOP_DOC_ID)
    .set(next, { merge: true });
  return next;
}
