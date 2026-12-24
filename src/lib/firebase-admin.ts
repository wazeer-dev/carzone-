import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  applicationDefault,
  cert,
  getApp,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { getDemoFirestoreDb } from "@/lib/demo-firestore";

const globalForFirebase = globalThis as unknown as {
  firebaseAdminApp: App | undefined;
  firestoreDb: Firestore | undefined;
};

function getGcloudAdcPath(): string {
  return process.platform === "win32" && process.env.APPDATA
    ? path.join(process.env.APPDATA, "gcloud", "application_default_credentials.json")
    : path.join(os.homedir(), ".config", "gcloud", "application_default_credentials.json");
}

function isGcpRuntime(): boolean {
  return Boolean(
    process.env.K_SERVICE ||
      process.env.GAE_ENV ||
      process.env.FUNCTION_TARGET ||
      process.env.CLOUD_RUN_JOB
  );
}

/**
 * Returns true only when NO Firebase credentials are configured at all
 * (so partial/malformed configs still throw FirebaseSetupError).
 * Set DEMO_MODE="false" to force strict credential failure instead.
 */
export function isDemoMode(): boolean {
  if (process.env.DEMO_MODE === "false") return false;
  const hasAnyEnvCred = Boolean(
    process.env.FIRESTORE_EMULATOR_HOST ||
      process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
      process.env.FIREBASE_CLIENT_EMAIL ||
      process.env.FIREBASE_PRIVATE_KEY ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim()
  );
  if (hasAnyEnvCred) return false;
  if (isGcpRuntime()) return false;
  if (fs.existsSync(getGcloudAdcPath())) return false;
  return true;
}

export class FirebaseSetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FirebaseSetupError";
  }
}

function resolveProjectId(): string {
  return (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    "carzone-581b6"
  ).trim();
}

function stripWrappingQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseServiceAccountJson(raw: string): ServiceAccount {
  const cleaned = stripWrappingQuotes(raw);
  try {
    return JSON.parse(cleaned) as ServiceAccount;
  } catch {
    try {
      const decoded = Buffer.from(cleaned, "base64").toString("utf8");
      return JSON.parse(decoded) as ServiceAccount;
    } catch {
      throw new FirebaseSetupError(
        "FIREBASE_SERVICE_ACCOUNT_JSON is invalid JSON (or base64 JSON)."
      );
    }
  }
}

function normalizePrivateKey(raw: string): string {
  return stripWrappingQuotes(raw).replace(/\\n/g, "\n");
}

export function isFirebaseSetupError(err: unknown): boolean {
  if (err instanceof FirebaseSetupError) return true;
  if (!(err instanceof Error)) return false;
  const msg = err.message || "";
  return (
    msg.includes("Could not load the default credentials") ||
    msg.includes("NO_ADC_FOUND") ||
    msg.includes("UNAUTHENTICATED") ||
    msg.includes("invalid_grant") ||
    msg.includes("Unable to detect a Project Id") ||
    msg.includes("database (default) does not exist") ||
    msg.includes("5 NOT_FOUND")
  );
}

export function formatFirebaseSetupError(err: unknown): string {
  if (err instanceof FirebaseSetupError) return err.message;
  const msg = err instanceof Error ? err.message : "";
  if (
    msg.includes("Could not load the default credentials") ||
    msg.includes("NO_ADC_FOUND") ||
    msg.includes("invalid_grant") ||
    msg.includes("UNAUTHENTICATED")
  ) {
    return "Firebase Admin credentials are missing. Add FIREBASE_CLIENT_EMAIL & FIREBASE_PRIVATE_KEY (or GOOGLE_APPLICATION_CREDENTIALS / FIREBASE_SERVICE_ACCOUNT_JSON) in .env / deployment settings.";
  }
  if (msg.includes("database (default) does not exist") || msg.includes("5 NOT_FOUND")) {
    return "Cloud Firestore database is not created yet in Firebase project carzone-581b6. Enable Firestore Database in Firebase Console first.";
  }
  return msg || "Unable to connect to Cloud Firestore.";
}

function createFirebaseAdminApp(): App {
  if (getApps().length > 0) {
    return getApp();
  }

  const projectId = resolveProjectId();

  if (process.env.FIRESTORE_EMULATOR_HOST) {
    return initializeApp({ projectId });
  }

  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    const parsed = parseServiceAccountJson(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
    return initializeApp({
      credential: cert(parsed),
      projectId: parsed.projectId || projectId,
    });
  }

  if (process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
    const clientEmail = stripWrappingQuotes(process.env.FIREBASE_CLIENT_EMAIL);
    const privateKey = normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY);
    return initializeApp({
      credential: cert({
        projectId,
        clientEmail,
        privateKey,
      }),
      projectId,
    });
  }

  const gacPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
  if (gacPath) {
    if (!fs.existsSync(gacPath)) {
      throw new FirebaseSetupError(
        `GOOGLE_APPLICATION_CREDENTIALS file not found at: ${gacPath}`
      );
    }
    return initializeApp({
      credential: applicationDefault(),
      projectId,
    });
  }

  if (!isGcpRuntime() && !fs.existsSync(getGcloudAdcPath())) {
    throw new FirebaseSetupError(
      "Firebase Admin credentials are missing. Add FIREBASE_CLIENT_EMAIL & FIREBASE_PRIVATE_KEY (or FIREBASE_SERVICE_ACCOUNT_JSON / GOOGLE_APPLICATION_CREDENTIALS) in .env / deployment settings."
    );
  }

  return initializeApp({
    credential: applicationDefault(),
    projectId,
  });
}

export function getFirestoreDb(): Firestore {
  if (isDemoMode()) {
    return getDemoFirestoreDb();
  }

  if (globalForFirebase.firestoreDb) {
    return globalForFirebase.firestoreDb;
  }

  const app = globalForFirebase.firebaseAdminApp ?? createFirebaseAdminApp();
  globalForFirebase.firebaseAdminApp = app;

  const db = getFirestore(app);
  try {
    db.settings({ ignoreUndefinedProperties: true });
  } catch {
    // Ignore if settings were already configured during hot-reload
  }

  globalForFirebase.firestoreDb = db;
  return db;
}

