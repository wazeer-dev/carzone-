import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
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

  const works = await prisma.workJob.findMany({
    orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
    include: {
      items: true,
      invoice: {
        select: {
          id: true,
          invoiceNumber: true,
          grandTotal: true,
          paymentStatus: true,
        },
      },
    },
  });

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

    const count = await prisma.workJob.count();
    const year = new Date().getFullYear();
    const jobNumber = `JOB-${year}-${String(count + 101).padStart(3, "0")}`;

    const created = await prisma.$transaction(async (tx) => {
      // Deduct stock for linked inventory items
      for (const item of data.items) {
        if (item.productId) {
          const prod = await tx.product.findUnique({ where: { id: item.productId } });
          if (!prod) {
            throw new Error(`Selected product (${item.itemName}) no longer exists`);
          }
          if (prod.stock < item.quantity) {
            throw new Error(
              `Insufficient stock for ${prod.name} (Available: ${prod.stock}, Requested: ${item.quantity})`
            );
          }
          await tx.product.update({
            where: { id: prod.id },
            data: { stock: { decrement: item.quantity } },
          });
        }
      }

      return tx.workJob.create({
        data: {
          jobNumber,
          vehicleNumber: data.vehicleNumber.trim().toUpperCase(),
          customerName: data.customerName.trim(),
          customerPhone: data.customerPhone.trim(),
          carMakeModel: data.carMakeModel.trim(),
          accessoriesSummary: data.accessoriesSummary.trim(),
          laborCharge: data.laborCharge,
          laborGstRate: data.laborGstRate,
          assignedTechnician: data.assignedTechnician.trim(),
          priority: data.priority,
          status: "PENDING",
          deadline: deadlineDate,
          notes: data.notes?.trim() || null,
          stockDeducted: data.items.some((i) => Boolean(i.productId)),
          items: {
            create: data.items.map((i) => ({
              productId: i.productId ?? null,
              itemName: i.itemName,
              sku: i.sku ?? null,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
              gstRate: i.gstRate,
            })),
          },
        },
        include: { items: true, invoice: true },
      });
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
    const message = err instanceof Error ? err.message : "Failed to create work job";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

