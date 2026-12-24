import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserByEmail, updateUser } from "@/lib/db";
import {
  formatFirebaseSetupError,
  isFirebaseSetupError,
} from "@/lib/firebase-admin";
import { verifyPassword } from "@/lib/password";
import {
  getCookieOptions,
  getLastPanelCookieOptions,
  signSessionToken,
} from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import type { UserRole } from "@/types";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(4, "Password is required"),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid credentials" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const user = await getUserByEmail(email);

    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: "Invalid email or account is inactive" },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    if (user.role !== "ADMIN" && user.role !== "ACCOUNTANT") {
      return NextResponse.json(
        { error: "Role not enabled in this portal" },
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
      details: `${user.name} (${user.role}) signed in`,
    });

    const response = NextResponse.json({
      user: sessionUser,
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
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "Internal server error during sign-in" },
      { status: 500 }
    );
  }
}

