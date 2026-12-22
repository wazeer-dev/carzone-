import { getFirestoreDb } from "@/lib/firebase-admin";
import {
  COLLECTIONS,
  docToAuditLog,
  docToUser,
  type DbAuditLog,
  type DbUser,
} from "@/lib/db-types";
import { HttpAppError } from "@/lib/db/errors";
import { hashPassword } from "@/lib/password";

export type SafeUser = Omit<DbUser, "passwordHash" | "updatedAt">;

function toSafeUser(u: DbUser): SafeUser {
  const { passwordHash: _pw, updatedAt: _u, ...rest } = u;
  return rest;
}

export async function checkDbHealth(): Promise<void> {
  const db = getFirestoreDb();
  await db.collection(COLLECTIONS.USERS).limit(1).get();
}

export async function getUserById(id: string): Promise<DbUser | null> {
  if (!id) return null;
  const db = getFirestoreDb();
  const snap = await db.collection(COLLECTIONS.USERS).doc(id).get();
  if (!snap.exists) return null;
  return docToUser(snap);
}

/**
 * Automatically bootstraps default Admin & Accountant demo accounts on first login
 * when a fresh Firestore `users` collection has 0 documents.
 */
async function ensureDefaultUsersBootstrapped(): Promise<void> {
  const db = getFirestoreDb();
  const usersCol = db.collection(COLLECTIONS.USERS);

  const [adminHash, accountsHash] = await Promise.all([
    hashPassword("Admin@123"),
    hashPassword("Accounts@123"),
  ]);

  await db.runTransaction(async (tx) => {
    const existingAny = await tx.get(usersCol.limit(1));
    if (!existingAny.empty) return;

    const now = new Date();
    tx.set(usersCol.doc(), {
      name: "Arjun Menon",
      email: "admin@carzonepro.in",
      phone: "+91 98470 54321",
      passwordHash: adminHash,
      role: "ADMIN",
      isActive: true,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    });
    tx.set(usersCol.doc(), {
      name: "Meera Nair",
      email: "accounts@carzonepro.in",
      phone: "+91 98471 88210",
      passwordHash: accountsHash,
      role: "ACCOUNTANT",
      isActive: true,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    });
    tx.set(usersCol.doc(), {
      name: "Rahul Krishnan",
      email: "rahul.accounts@carzonepro.in",
      phone: "+91 97450 33190",
      passwordHash: accountsHash,
      role: "ACCOUNTANT",
      isActive: true,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    });
  });
}

export async function getUserByEmail(email: string): Promise<DbUser | null> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;
  const db = getFirestoreDb();
  const usersCol = db.collection(COLLECTIONS.USERS);

  const snap = await usersCol.where("email", "==", normalized).limit(1).get();
  if (!snap.empty) {
    return docToUser(snap.docs[0]);
  }

  // If no user matched, check if the users collection is completely empty and bootstrap once
  const anySnap = await usersCol.limit(1).get();
  if (anySnap.empty) {
    await ensureDefaultUsersBootstrapped();
    const retrySnap = await usersCol.where("email", "==", normalized).limit(1).get();
    if (!retrySnap.empty) {
      return docToUser(retrySnap.docs[0]);
    }
  }

  return null;
}

export async function listUsers(): Promise<SafeUser[]> {
  const db = getFirestoreDb();
  const snap = await db.collection(COLLECTIONS.USERS).get();
  const users = snap.docs.map(docToUser);
  users.sort((a, b) => {
    const roleCmp = a.role.localeCompare(b.role);
    if (roleCmp !== 0) return roleCmp;
    return b.createdAt.getTime() - a.createdAt.getTime();
  });
  return users.map(toSafeUser);
}

export async function createUser(input: {
  name: string;
  email: string;
  phone?: string | null;
  passwordHash: string;
  role: string;
  isActive?: boolean;
}): Promise<SafeUser> {
  const db = getFirestoreDb();
  const email = input.email.trim().toLowerCase();
  const usersCol = db.collection(COLLECTIONS.USERS);

  const created = await db.runTransaction(async (tx) => {
    const dup = await tx.get(usersCol.where("email", "==", email).limit(1));
    if (!dup.empty) {
      throw new HttpAppError(409, `An account with email ${email} already exists`);
    }

    const now = new Date();
    const ref = usersCol.doc();
    const data = {
      name: input.name.trim(),
      email,
      phone: input.phone?.trim() || null,
      passwordHash: input.passwordHash,
      role: input.role,
      isActive: input.isActive !== false,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    };

    tx.set(ref, data);
    return { id: ref.id, ...data } as DbUser;
  });

  return toSafeUser(created);
}

export async function updateUser(
  id: string,
  patch: {
    name?: string;
    phone?: string | null;
    isActive?: boolean;
    passwordHash?: string;
    lastLoginAt?: Date | null;
  }
): Promise<SafeUser> {
  const db = getFirestoreDb();
  const ref = db.collection(COLLECTIONS.USERS).doc(id);

  const updated = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      throw new HttpAppError(404, "User not found");
    }
    const existing = docToUser(snap);
    const now = new Date();

    const next: Record<string, unknown> = { updatedAt: now };
    if (patch.name !== undefined) next.name = patch.name.trim();
    if (patch.phone !== undefined) next.phone = patch.phone?.trim() || null;
    if (patch.isActive !== undefined) next.isActive = patch.isActive;
    if (patch.passwordHash !== undefined) next.passwordHash = patch.passwordHash;
    if (patch.lastLoginAt !== undefined) next.lastLoginAt = patch.lastLoginAt;

    tx.update(ref, next);
    return { ...existing, ...next } as DbUser;
  });

  return toSafeUser(updated);
}

export async function createAuditLog(input: {
  userId?: string | null;
  userName: string;
  userRole: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  details: string;
}): Promise<DbAuditLog> {
  const db = getFirestoreDb();
  const now = new Date();
  const ref = db.collection(COLLECTIONS.AUDIT_LOGS).doc();
  const data = {
    userId: input.userId ?? null,
    userName: input.userName,
    userRole: input.userRole,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    details: input.details,
    createdAt: now,
  };
  await ref.set(data);
  return { id: ref.id, ...data };
}

export async function listAuditLogs(limit = 100): Promise<DbAuditLog[]> {
  const db = getFirestoreDb();
  const snap = await db
    .collection(COLLECTIONS.AUDIT_LOGS)
    .orderBy("createdAt", "desc")
    .limit(limit)
    .get();
  return snap.docs.map(docToAuditLog);
}

