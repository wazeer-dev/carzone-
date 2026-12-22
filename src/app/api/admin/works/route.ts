import { NextResponse } from "next/server";
import { z } from "zod";
import { createWorkJob, getErrorStatusAndMessage, listWorkJobs } from "@/lib/db";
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

const createWorkSchema = z.object({
  vehicleNumber: z.string().min(3, "Vehicle number is required"),
  customerName: z.string().min(2, "Customer name is required"),
  customerPhone: z.string().min(7, "Customer phone is required"),
  carMakeModel: z.string().min(2, "Car make & model is required"),
  accessoriesSummary: z.string().min(2, "Select accessories or enter service details"),
  laborCharge: z.number().min(0).default(0),
  laborGstRate: z.number().min(0).max(28).default(18),
  assignedTechnician: z.string().min(2, "Technician name is required"),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).default("MEDIUM"),
  deadline: z.string().min(1, "Exact deadline is required"),
  notes: z.string().optional(),
  items: z.array(workItemSchema).optional().default([]),
});

export async function GET(request: Request) {
  const auth = await requireApiRole(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const { searchParams } = new URL(request.url);
  const statusFilter = searchParams.get("status") || "ALL";
  const search = (searchParams.get("search") || "").trim().toLowerCase();

  const works = await listWorkJobs({ orderByField: "deadline" });

  const now = Date.now();
  const filtered = works.filter((w) => {
    const isOverdue = w.status !== "COMPLETED" && w.deadline.getTime() < now;
    if (statusFilter === "PENDING" && w.status !== "PENDING") return false;
    if (statusFilter === "IN_PROGRESS" && w.status !== "IN_PROGRESS") return false;
    if (statusFilter === "COMPLETED" && w.status !== "COMPLETED") return false;
    if (statusFilter === "OVERDUE" && !isOverdue) return false;

    if (search) {
      const hay = [
        w.jobNumber,
        w.vehicleNumber,
        w.customerName,
        w.customerPhone,
        w.carMakeModel,
        w.accessoriesSummary,
        w.assignedTechnician,
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  return NextResponse.json({ works: filtered });
}

export async function POST(request: Request) {
  const auth = await requireApiRole(["ADMIN"]);
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();
    const parsed = createWorkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid work order data" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const deadlineDate = new Date(data.deadline);
    if (Number.isNaN(deadlineDate.getTime())) {
      return NextResponse.json({ error: "Invalid deadline date/time" }, { status: 400 });
    }

    const created = await createWorkJob({
      vehicleNumber: data.vehicleNumber,
      customerName: data.customerName,
      customerPhone: data.customerPhone,
      carMakeModel: data.carMakeModel,
      accessoriesSummary: data.accessoriesSummary,
      laborCharge: data.laborCharge,
      laborGstRate: data.laborGstRate,
      assignedTechnician: data.assignedTechnician,
      priority: data.priority,
      deadline: deadlineDate,
      notes: data.notes,
      items: data.items,
    });

    await logAudit({
      user: auth.user,
      action: "WORK_CREATED",
      entityType: "WorkJob",
      entityId: created.id,
      details: `Created work ${created.jobNumber} for ${created.vehicleNumber} (${created.customerName})`,
    });

    return NextResponse.json({ work: created }, { status: 201 });
  } catch (err) {
    const { status, message } = getErrorStatusAndMessage(
      err,
      "Failed to create work job"
    );
    return NextResponse.json({ error: message }, { status });
  }
}

