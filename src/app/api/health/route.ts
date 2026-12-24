import { NextResponse } from "next/server";
import { checkDbHealth } from "@/lib/db";
import { isDemoMode } from "@/lib/firebase-admin";

export async function GET() {
  try {
    await checkDbHealth();
    const demoMode = isDemoMode();
    return NextResponse.json({
      status: "ok",
      database: demoMode ? "demo-memory" : "firestore",
      demoMode,
      projectId:
        process.env.FIREBASE_PROJECT_ID ||
        process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
        "carzone-581b6",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Database unavailable";
    return NextResponse.json({ status: "error", error: message }, { status: 500 });
  }
}

