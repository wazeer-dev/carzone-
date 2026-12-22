import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { round2 } from "@/lib/gst";

const reconcileSchema = z.object({
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format"),
  systemCash: z.number(),
  systemUpi: z.number(),
  systemBank: z.number(),
  physicalCash: z.number().min(0, "Physical cash count cannot be negative"),
  notes: z.string().nullable().optional(),
});

export async function POST(request: Request) {
  const auth = await requireApiRole(["ACCOUNTANT", "ADMIN"]);
  if ("error" in auth) return auth.error;

  const body = await request.json();
  const parsed = reconcileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid reconciliation data" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const variance = round2(d.physicalCash - d.systemCash);
  const status = Math.abs(variance) < 1 ? "RECONCILED" : "DISCREPANCY";

  const record = await prisma.dailyReconciliation.upsert({
    where: { dateKey: d.dateKey },
    update: {
      systemCash: d.systemCash,
      systemUpi: d.systemUpi,
      systemBank: d.systemBank,
      physicalCash: d.physicalCash,
      variance,
      status,
      notes: d.notes?.trim() || null,
      reconciledById: auth.user.id,
      reconciledByName: auth.user.name,
    },
    create: {
      dateKey: d.dateKey,
      systemCash: d.systemCash,
      systemUpi: d.systemUpi,
      systemBank: d.systemBank,
      physicalCash: d.physicalCash,
      variance,
      status,
      notes: d.notes?.trim() || null,
      reconciledById: auth.user.id,
      reconciledByName: auth.user.name,
    },
  });

  await logAudit({
    user: auth.user,
    action: "DAILY_RECONCILIATION_SAVED",
    entityType: "DailyReconciliation",
    entityId: record.id,
    details: `Saved handover reconciliation for ${record.dateKey}: Physical Cash ₹${record.physicalCash} vs System ₹${record.systemCash} (${record.status})`,
  });

  return NextResponse.json({ reconciliation: record });
}

