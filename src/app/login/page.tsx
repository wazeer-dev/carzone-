import React from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { isDemoMode } from "@/lib/firebase-admin";
import { LoginClient } from "@/components/auth/LoginClient";

export default async function LoginPage() {
  const user = await getSessionUser();

  if (user) {
    redirect(user.role === "ADMIN" ? "/admin" : "/accounts");
  }

  return <LoginClient demoMode={isDemoMode()} />;
}
