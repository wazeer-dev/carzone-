import { NextResponse } from "next/server";
import { z } from "zod";
import { getErrorStatusAndMessage, updateUser } from "@/lib/db";
import { requireApiRole } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { logAudit } from "@/lib/audit";

const patchUserSchema = z.object({
  name: z.string().min(2).optional(),
  phone: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(6).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const body = await request.json();
  const parsed = patchUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid user update" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  if (id === auth.user.id && d.isActive === false) {
    return NextResponse.json(
      { error: "You cannot deactivate your own active Admin account" },
      { status: 400 }
    );
  }

  const passwordHash = d.newPassword ? await hashPassword(d.newPassword) : undefined;

  try {
    const updated = await updateUser(id, {
      name: d.name,
      phone: d.phone,
      isActive: d.isActive,
      passwordHash,
    });

    await logAudit({
      user: auth.user,
      action: d.newPassword
        ? "USER_PASSWORD_RESET"
        : d.isActive !== undefined
          ? "USER_STATUS_CHANGED"
          : "USER_UPDATED",
      entityType: "User",
      entityId: updated.id,
      details: `Updated user ${updated.name} (${updated.email}) — Active: ${updated.isActive}`,
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    const { status, message } = getErrorStatusAndMessage(err, "Failed to update user");
    return NextResponse.json({ error: message }, { status });
  }
}

