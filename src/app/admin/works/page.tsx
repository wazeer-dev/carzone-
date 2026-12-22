import React, { Suspense } from "react";
import { WorksPipelineClient } from "@/components/admin/WorksPipelineClient";

export default function AdminWorksPage() {
  return (
    <Suspense
      fallback={
        <div className="h-96 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50" />
      }
    >
      <WorksPipelineClient />
    </Suspense>
  );
}

