"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[DashboardError]", error);
  }, [error]);

  const isConnectionIssue = /failed to fetch|networkerror|load failed|server action/i.test(
    error?.message ?? "",
  );

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-xs">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-700">
        <AlertTriangle className="h-6 w-6" />
      </span>
      <h2 className="mt-4 font-display text-lg font-semibold text-slate-900">
        {isConnectionIssue ? "Connection interrupted" : "Something went wrong"}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        {isConnectionIssue
          ? "The preview server refreshed or the request was interrupted. Reload this page and try again."
          : "We hit an unexpected error loading this view. You can retry or reload the page."}
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Button type="button" variant="secondary" size="sm" onClick={() => reset()}>
          Try again
        </Button>
        <Button type="button" size="sm" onClick={() => window.location.reload()}>
          <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
          Reload page
        </Button>
      </div>
    </div>
  );
}
