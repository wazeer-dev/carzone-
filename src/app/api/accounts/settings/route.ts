import { NextResponse } from "next/server";
import { z } from "zod";
import { getShopSettings, updateShopSettings } from "@/lib/db";
import { requireApiRole } from "@/lib/auth";
import { isDemoMode } from "@/lib/firebase-admin";
import { logAudit } from "@/lib/audit";
import { isValidUpiId } from "@/lib/upi";

const settingsSchema = z.object({
  upiId: z
    .string()
    .trim()
    .refine(isValidUpiId, "Enter a valid UPI ID (e.g. yourname@okaxis)"),
  payeeName: z.string().trim().min(2, "Enter a payee / shop name").max(80),
});

export async function GET() {
  const auth = await requireApiRole(["ACCOUNTANT", "ADMIN"]);
  if ("error" in auth) return auth.error;

  const settings = await getShopSettings();
  return NextResponse.json({
    settings,
    demoMode: isDemoMode(),
  });
}

export async function PATCH(request: Request) {
  const auth = await requireApiRole(["ACCOUNTANT", "ADMIN"]);
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();
    const parsed = settingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid UPI settings" },
        { status: 400 }
      );
    }

    const settings = await updateShopSettings(parsed.data);
    await logAudit({
      user: auth.user,
      action: "UPI_SETTINGS_UPDATED",
      entityType: "Settings",
      entityId: "shop",
      details: `Updated shop UPI ID to ${settings.upiId} (${settings.payeeName})`,
    });

    return NextResponse.json({ settings, demoMode: isDemoMode() });
  } catch (err) {
    console.error("Failed to save UPI settings:", err);
    return NextResponse.json(
      { error: "Unable to save UPI settings" },
      { status: 500 }
    );
  }
}
