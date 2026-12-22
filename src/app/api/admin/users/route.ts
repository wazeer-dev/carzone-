import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createUser,
  getErrorStatusAndMessage,
  listAuditLogs,
  listUsers,
} from "@/lib/db";
import { requireApiRole } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { logAudit } from "@/lib/audit";

const createUserSchema = z.object({
  name: z.string().min(2, "Full name is required"),
  email: z.string().email("Valid email address is required"),
  phone: z.string().optional(),
  password: z.string().min(6, "Password must be at least 6 characters"),
  role: z.enum(["ACCOUNTANT", "ADMIN"]).default("ACCOUNTANT"),
});

export async function GET() {
  const auth = await requireApiRole(["ADMIN"]);
  if ("error" in auth) return auth.error;

  const [users, auditLogs] = await Promise.all([
    listUsers(),
    listAuditLogs(100),
  ]);

  return NextResponse.json({ users, auditLogs });
}

export async function POST(request: Request) {
  const auth = await requireApiRole(["ADMIN"]);
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid user details" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const passwordHash = await hashPassword(parsed.data.password);
    const created = await createUser({
      name: parsed.data.name,
      email,
      phone: parsed.data.phone ?? null,
      passwordHash,
      role: parsed.data.role,
      isActive: true,
    });

    await logAudit({
      user: auth.user,
      action: "USER_CREATED",
      entityType: "User",
      entityId: created.id,
      details: `Created ${created.role} login account for ${created.name} (${created.email})`,
    });

    return NextResponse.json({ user: created }, { status: 201 });
  } catch (err) {
    const { status, message } = getErrorStatusAndMessage(
      err,
      "Failed to create user",
      500
    );
    if (status >= 500) console.error("Create user error:", err);
    return NextResponse.json({ error: message }, { status });
  }
}

