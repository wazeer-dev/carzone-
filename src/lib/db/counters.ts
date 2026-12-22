import type {
  CollectionReference,
  DocumentData,
  DocumentReference,
  DocumentSnapshot,
  Firestore,
  Transaction,
} from "firebase-admin/firestore";
import { COLLECTIONS } from "@/lib/db-types";

export type CounterKey = "workJobs" | "invoices" | "expenses";

/**
 * Generates a unique Firestore document ID for a collection or embedded sub-item.
 */
export function generateId(db: Firestore, collectionName: string = COLLECTIONS.USERS): string {
  return db.collection(collectionName).doc().id;
}

/**
 * Batch-fetches Firestore documents by unique IDs using getAll in chunks of 100.
 */
export async function fetchDocsByIds(
  db: Firestore,
  collectionName: string,
  ids: string[]
): Promise<DocumentSnapshot<DocumentData>[]> {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  if (unique.length === 0) return [];

  const results: DocumentSnapshot<DocumentData>[] = [];
  const col = db.collection(collectionName);
  for (let i = 0; i < unique.length; i += 100) {
    const refs = unique.slice(i, i + 100).map((id) => col.doc(id));
    const snaps = await db.getAll(...refs);
    results.push(...snaps);
  }
  return results;
}

/**
 * Reads the current sequence baseline inside a Firestore transaction (must be called
 * before any writes in the transaction) and returns an applier to persist the increment.
 */
export async function readSequenceCounter(
  tx: Transaction,
  db: Firestore,
  counterKey: CounterKey,
  targetCollection: CollectionReference<DocumentData>,
  seedOffset: number
): Promise<{ seq: number; commitCounter: () => void }> {
  const counterRef: DocumentReference<DocumentData> = db
    .collection(COLLECTIONS.COUNTERS)
    .doc(counterKey);
  const counterSnap = await tx.get(counterRef);

  let nextSeq: number;
  if (counterSnap.exists) {
    const current = Number(counterSnap.data()?.seq ?? 0);
    nextSeq = current + 1;
  } else {
    const colSnap = await tx.get(targetCollection.select());
    nextSeq = colSnap.size + seedOffset;
  }

  return {
    seq: nextSeq,
    commitCounter: () => {
      tx.set(counterRef, { seq: nextSeq, updatedAt: new Date() }, { merge: true });
    },
  };
}

