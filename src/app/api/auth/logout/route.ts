import { NextResponse } from "next/server";
import { getCookieOptions, getSessionUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function POST(request: Request) {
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
    ...getCookieOptions(request),
    value: "",
    maxAge: 0,
  });
  return response;
}

