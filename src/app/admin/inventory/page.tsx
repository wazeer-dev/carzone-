import React, { Suspense } from "react";
import { InventoryClient } from "@/components/admin/InventoryClient";

export default function AdminInventoryPage() {
  return (
    <Suspense
      fallback={
        <div className="h-96 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50" />
      }
    >
      <InventoryClient />
    </Suspense>
  );
}

