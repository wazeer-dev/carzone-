import Link from "next/link";
import { CarFront } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#060913] px-4 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900 text-blue-400">
        <CarFront className="h-7 w-7" />
      </div>
      <h1 className="font-mono text-3xl font-bold text-white">404</h1>
      <p className="mt-2 text-sm text-slate-400">
        The requested CarZone page or invoice record could not be found.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex h-10 items-center rounded-xl bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-500"
      >
        Return to Dashboard
      </Link>
    </div>
  );
}

