import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserByEmail, getUserById, updateUser } from "@/lib/db";
import {
  formatFirebaseSetupError,
  isDemoMode,
  isFirebaseSetupError,
} from "@/lib/firebase-admin";
import {
  getCookieOptions,
  getLastPanelCookieOptions,
  signSessionToken,
} from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import type { UserRole } from "@/types";

const demoSchema = z.object({
  role: z.enum(["ADMIN", "ACCOUNTANT"]).optional(),
  userId: z.string().min(1).optional(),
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
    if (!parsed.success || (!parsed.data.role && !parsed.data.userId)) {
      return NextResponse.json(
        { error: "Select Admin or Accounts demo." },
        { status: 400 }
      );
    }

    let user = null;
    if (parsed.data.userId && isDemoMode()) {
      user = await getUserById(parsed.data.userId);
    } else if (parsed.data.role) {
      user = await getUserByEmail(DEMO_EMAIL_BY_ROLE[parsed.data.role]);
    }

    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: "Demo account is not available or inactive." },
        { status: 404 }
      );
    }

    if (user.role !== "ADMIN" && user.role !== "ACCOUNTANT") {
      return NextResponse.json(
        { error: "Role not enabled in this portal." },
        { status: 403 }
      );
    }

    await updateUser(user.id, { lastLoginAt: new Date() });

    const sessionUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role as UserRole,
    };

    const panel = user.role === "ADMIN" ? "admin" : "accounts";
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
      redirectTo: `/${panel}`,
    });
    response.cookies.set({ ...getCookieOptions(request), value: token });
    response.cookies.set({ ...getLastPanelCookieOptions(request), value: panel });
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
