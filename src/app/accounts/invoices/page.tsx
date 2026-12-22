import React, { Suspense } from "react";
import { requirePageRole } from "@/lib/auth";
import { InvoicesClient } from "@/components/accounts/InvoicesClient";

export default async function AccountsInvoicesPage() {
  const user = await requirePageRole(["ACCOUNTANT", "ADMIN"]);

  return (
    <Suspense
      fallback={
        <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <InvoicesClient userRole={user.role} />
    </Suspense>
  );
}
