"use client";

import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function DashboardError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-lg py-16">
      <div className="rounded-2xl border border-[#DCE6DA] bg-white p-8 text-center">
        <span className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-700">
          <AlertTriangle className="h-5 w-5" />
        </span>
        <h1 className="mt-4 font-display text-xl font-semibold text-[#072415]">
          This section couldn&apos;t load
        </h1>
        <p className="mt-2 text-sm text-[#4D695A]">
          Please try refreshing this page. If the issue persists, check your connection or return
          to the dashboard overview.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[#062B16] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0D3E22]"
          >
            <RotateCcw className="h-4 w-4" />
            Try again
          </button>
          <Link
            href="/dashboard"
            className="inline-flex h-10 items-center rounded-full border border-[#DCE6DA] bg-white px-5 text-sm font-medium text-[#072415] transition-colors hover:bg-[#F5F9F4]"
          >
            Back to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
