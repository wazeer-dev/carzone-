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
  const existing = await prisma.workJob.findUnique({
    where: { id },
    include: { items: true, invoice: true },
  });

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
    if (data.items && existing.invoice) {
      return NextResponse.json(
        { error: "Cannot change accessories on a job that already has a GST Invoice" },
        { status: 400 }
      );
    }

    let completedAtValue: Date | null | undefined = undefined;
    if (data.status && data.status !== existing.status) {
      if (data.status === "COMPLETED") {
        completedAtValue = new Date();
      } else if (existing.status === "COMPLETED") {
        // Reopened job clears completion timestamp
        completedAtValue = null;
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (data.items) {
        // Restore previously deducted items if applicable
        if (existing.stockDeducted) {
          for (const prev of existing.items) {
            if (prev.productId) {
              await tx.product.update({
                where: { id: prev.productId },
                data: { stock: { increment: prev.quantity } },
              });
            }
          }
        }
        // Deduct new items
        for (const item of data.items) {
          if (item.productId) {
            const prod = await tx.product.findUnique({ where: { id: item.productId } });
            if (!prod) throw new Error(`Product ${item.itemName} not found`);
            if (prod.stock < item.quantity) {
              throw new Error(
                `Insufficient stock for ${prod.name} (Available: ${prod.stock})`
              );
            }
            await tx.product.update({
              where: { id: prod.id },
              data: { stock: { decrement: item.quantity } },
            });
          }
        }

        await tx.workJobItem.deleteMany({ where: { workJobId: id } });
      }

      return tx.workJob.update({
        where: { id },
        data: {
          status: data.status,
          completedAt: completedAtValue,
          vehicleNumber: data.vehicleNumber
            ? data.vehicleNumber.trim().toUpperCase()
            : undefined,
          customerName: data.customerName?.trim(),
          customerPhone: data.customerPhone?.trim(),
          carMakeModel: data.carMakeModel?.trim(),
          accessoriesSummary: data.accessoriesSummary?.trim(),
          laborCharge: data.laborCharge,
          assignedTechnician: data.assignedTechnician?.trim(),
          priority: data.priority,
          deadline: data.deadline ? new Date(data.deadline) : undefined,
          notes: data.notes !== undefined ? data.notes?.trim() || null : undefined,
          stockDeducted: data.items
            ? data.items.some((i) => Boolean(i.productId))
            : undefined,
          items: data.items
            ? {
                create: data.items.map((i) => ({
                  productId: i.productId ?? null,
                  itemName: i.itemName,
                  sku: i.sku ?? null,
                  quantity: i.quantity,
                  unitPrice: i.unitPrice,
                  gstRate: i.gstRate,
                })),
              }
            : undefined,
        },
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
    const message = err instanceof Error ? err.message : "Failed to update work job";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const existing = await prisma.workJob.findUnique({
    where: { id },
    include: { items: true, invoice: true },
  });

  if (!existing) {
    return NextResponse.json({ error: "Work job not found" }, { status: 404 });
  }
  if (existing.invoice) {
    return NextResponse.json(
      { error: `Cannot delete ${existing.jobNumber} because invoice ${existing.invoice.invoiceNumber} is linked` },
      { status: 400 }
    );
  }

  await prisma.$transaction(async (tx) => {
    if (existing.stockDeducted) {
      for (const item of existing.items) {
        if (item.productId) {
          await tx.product.update({
            where: { id: item.productId },
            data: { stock: { increment: item.quantity } },
          });
        }
      }
    }
    await tx.workJob.delete({ where: { id } });
  });

  await logAudit({
    user: auth.user,
    action: "WORK_DELETED",
    entityType: "WorkJob",
    entityId: id,
    details: `Deleted work job ${existing.jobNumber} (${existing.vehicleNumber})`,
  });

  return NextResponse.json({ ok: true });
}
