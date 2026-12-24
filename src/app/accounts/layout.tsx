import React from "react";
import { requirePageRole } from "@/lib/auth";
import { isDemoMode } from "@/lib/firebase-admin";
import { AppShell } from "@/components/layout/AppShell";

export default async function AccountsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePageRole(["ACCOUNTANT", "ADMIN"]);

  return (
    <AppShell user={user} panel="accounts" demoMode={isDemoMode()}>
      {children}
    </AppShell>
  );
}

