import { NextResponse } from "next/server";
import { getSessionUser, SESSION_COOKIE_NAME } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function POST() {
  const user = await getSessionUser();
  if (user) {
    await logAudit({
      user,
      action: "USER_LOGOUT",
      entityType: "User",
      entityId: user.id,
      details: `${user.name} signed out`,
    });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    path: "/",
    maxAge: 0,
  });
  return response;
}

