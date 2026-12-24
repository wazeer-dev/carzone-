import React from "react";
import { requirePageRole } from "@/lib/auth";
import { isDemoMode } from "@/lib/firebase-admin";
import { AppShell } from "@/components/layout/AppShell";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePageRole(["ADMIN"]);

  return (
    <AppShell user={user} panel="admin" demoMode={isDemoMode()}>
      {children}
    </AppShell>
  );
}

