import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserByEmail, updateUser } from "@/lib/db";
import {
  formatFirebaseSetupError,
  isDemoMode,
  isFirebaseSetupError,
} from "@/lib/firebase-admin";
import { getCookieOptions, signSessionToken } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import type { UserRole } from "@/types";

const demoSchema = z.object({
  role: z.enum(["ADMIN", "ACCOUNTANT"]),
});

const DEMO_EMAIL_BY_ROLE: Record<"ADMIN" | "ACCOUNTANT", string> = {
  ADMIN: "admin@carzonepro.in",
  ACCOUNTANT: "accounts@carzonepro.in",
};

export async function POST(request: Request) {
  try {
    if (!isDemoMode() && process.env.DEMO_LOGIN_ENABLED === "false") {
      return NextResponse.json(
        { error: "Demo access is disabled." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = demoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Select Admin or Accounts demo." }, { status: 400 });
    }

    const role = parsed.data.role;
    const user = await getUserByEmail(DEMO_EMAIL_BY_ROLE[role]);
    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: "Demo account is not available." },
        { status: 404 }
      );
    }

    await updateUser(user.id, { lastLoginAt: new Date() });

    const sessionUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role as UserRole,
    };

    const token = await signSessionToken(sessionUser);
    await logAudit({
      user: sessionUser,
      action: "USER_LOGIN",
      entityType: "User",
      entityId: user.id,
      details: `${user.name} (${user.role}) entered via demo access`,
    });

    const response = NextResponse.json({
      user: sessionUser,
      demoMode: isDemoMode(),
      redirectTo: user.role === "ADMIN" ? "/admin" : "/accounts",
    });
    response.cookies.set({ ...getCookieOptions(request), value: token });
    return response;
  } catch (err) {
    if (isFirebaseSetupError(err)) {
      const setupMsg = formatFirebaseSetupError(err);
      console.warn("Firebase setup warning:", setupMsg);
      return NextResponse.json({ error: setupMsg }, { status: 503 });
    }
    console.error("Demo login error:", err);
    return NextResponse.json(
      { error: "Unable to open demo panel right now." },
      { status: 500 }
    );
  }
}
