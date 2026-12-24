import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { getUserById } from "@/lib/db";
import { isInsideScopedDemoRequest } from "@/lib/demo-firestore";
import { isDemoMode } from "@/lib/firebase-admin";
import {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifySessionToken,
} from "@/lib/jwt";
import type { SessionUser, UserRole } from "@/types";

export const LAST_PANEL_COOKIE = "carzone_last_panel";
export { SESSION_COOKIE_NAME, signSessionToken, verifySessionToken };

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const payload = await verifySessionToken(token);
  if (!payload) return null;

  try {
    // Verify user still exists and is active in Firestore / demo store
    const dbUser = await getUserById(payload.id);

    if (dbUser) {
      if (!dbUser.isActive) return null;
      if (dbUser.role !== "ADMIN" && dbUser.role !== "ACCOUNTANT") return null;

      return {
        id: dbUser.id,
        name: dbUser.name,
        email: dbUser.email,
        role: dbUser.role as UserRole,
      };
    }

    // In Demo Mode, custom users live in the user's browser storage snapshot;
    // Server Components trust the valid signed JWT, while API dispatch checks device DB.
    if (isDemoMode() && !isInsideScopedDemoRequest()) {
      return payload;
    }

    return null;
  } catch (err) {
    console.error("Session verification error:", err);
    return null;
  }
}

export async function requirePageRole(allowedRoles: UserRole[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  if (!allowedRoles.includes(user.role)) {
    // Redirect ACCOUNTANT trying to access /admin to /accounts
    if (user.role === "ACCOUNTANT") {
      redirect("/accounts");
    }
    redirect("/login");
  }
  return user;
}

export async function requireApiRole(
  allowedRoles: UserRole[]
): Promise<{ user: SessionUser } | { error: NextResponse }> {
  const user = await getSessionUser();
  if (!user) {
    return {
      error: NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      ),
    };
  }
  if (!allowedRoles.includes(user.role)) {
    return {
      error: NextResponse.json(
        { error: "Forbidden: insufficient role permissions" },
        { status: 403 }
      ),
    };
  }
  return { user };
}

function isRequestHttps(request?: Request): boolean {
  let isHttps = process.env.VERCEL === "1";
  if (request) {
    const forwardedProto = request.headers.get("x-forwarded-proto");
    if (forwardedProto) {
      isHttps = forwardedProto.split(",")[0]?.trim() === "https";
    } else {
      try {
        isHttps = new URL(request.url).protocol === "https:";
      } catch {
        // retain default
      }
    }
  }
  return isHttps;
}

export function getCookieOptions(request?: Request) {
  const isHttps = isRequestHttps(request);
  const secure =
    process.env.COOKIE_SECURE === "true"
      ? true
      : process.env.COOKIE_SECURE === "false"
        ? false
        : isHttps;

  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 7 days
  };
}

export function getLastPanelCookieOptions(request?: Request) {
  const isHttps = isRequestHttps(request);
  const secure =
    process.env.COOKIE_SECURE === "true"
      ? true
      : process.env.COOKIE_SECURE === "false"
        ? false
        : isHttps;

  return {
    name: LAST_PANEL_COOKIE,
    httpOnly: false,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  };
}

