import React from "react";
import { requirePageRole } from "@/lib/auth";
import { AppShell } from "@/components/layout/AppShell";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePageRole(["ADMIN"]);

  return (
    <AppShell user={user} panel="admin">
      {children}
    </AppShell>
  );
}

