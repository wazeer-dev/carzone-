import { NextResponse } from "next/server";
import { z } from "zod";
import {
  deleteWorkJob,
  getErrorStatusAndMessage,
  getWorkJobById,
  updateWorkJob,
} from "@/lib/db";
import { requireApiRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

const workItemSchema = z.object({
  productId: z.string().nullable().optional(),
  itemName: z.string().min(1),
  sku: z.string().nullable().optional(),
  quantity: z.number().int().min(1).default(1),
  unitPrice: z.number().min(0),
  gstRate: z.number().min(0).max(28).default(18),
});

const patchWorkSchema = z.object({
  status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED"]).optional(),
  vehicleNumber: z.string().min(3).optional(),
  customerName: z.string().min(2).optional(),
  customerPhone: z.string().min(7).optional(),
  carMakeModel: z.string().min(2).optional(),
  accessoriesSummary: z.string().min(2).optional(),
  laborCharge: z.number().min(0).optional(),
  assignedTechnician: z.string().min(2).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
  deadline: z.string().optional(),
  notes: z.string().nullable().optional(),
  items: z.array(workItemSchema).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const existing = await getWorkJobById(id);
  if (!existing) {
    return NextResponse.json({ error: "Work job not found" }, { status: 404 });
  }

  try {
    const body = await request.json();
    const parsed = patchWorkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid update payload" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const parsedDeadline = data.deadline ? new Date(data.deadline) : undefined;
    if (parsedDeadline && Number.isNaN(parsedDeadline.getTime())) {
      return NextResponse.json({ error: "Invalid deadline date/time" }, { status: 400 });
    }

    const updated = await updateWorkJob(id, {
      status: data.status,
      vehicleNumber: data.vehicleNumber,
      customerName: data.customerName,
      customerPhone: data.customerPhone,
      carMakeModel: data.carMakeModel,
      accessoriesSummary: data.accessoriesSummary,
      laborCharge: data.laborCharge,
      assignedTechnician: data.assignedTechnician,
      priority: data.priority,
      deadline: parsedDeadline,
      notes: data.notes,
      items: data.items,
    });

    const actionName =
      data.status === "COMPLETED"
        ? "WORK_COMPLETED"
        : existing.status === "COMPLETED" && Boolean(data.status)
          ? "WORK_REOPENED"
          : "WORK_UPDATED";

    await logAudit({
      user: auth.user,
      action: actionName,
      entityType: "WorkJob",
      entityId: updated.id,
      details: `${updated.jobNumber} (${updated.vehicleNumber}) status: ${updated.status}`,
    });

    return NextResponse.json({ work: updated });
  } catch (err) {
    const { status, message } = getErrorStatusAndMessage(
      err,
      "Failed to update work job"
    );
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  try {
    const existing = await deleteWorkJob(id);

    await logAudit({
      user: auth.user,
      action: "WORK_DELETED",
      entityType: "WorkJob",
      entityId: id,
      details: `Deleted work job ${existing.jobNumber} (${existing.vehicleNumber})`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const { status, message } = getErrorStatusAndMessage(
      err,
      "Failed to delete work job"
    );
    return NextResponse.json({ error: message }, { status });
  }
}
