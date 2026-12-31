import Link from "next/link";
import { Lock } from "lucide-react";

interface EntitlementGateCardProps {
  title: string;
  description: string;
  planName: string;
}

export function EntitlementGateCard({
  title,
  description,
  planName,
}: EntitlementGateCardProps) {
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-8 text-center">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
        <Lock className="h-5 w-5" />
      </span>
      <h2 className="mt-4 font-display text-xl font-semibold text-slate-900">{title}</h2>
      <p className="mx-auto mt-2 max-w-lg text-sm text-slate-700">{description}</p>
      <p className="mt-2 text-xs text-slate-500">
        Current plan: <span className="font-semibold text-slate-700">{planName}</span>
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/dashboard/settings/billing"
          className="inline-flex items-center rounded-xl bg-[#13382C] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1E4B3B]"
        >
          View upgrade options
        </Link>
        <Link
          href="/dashboard"
          className="inline-flex items-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Back to Dashboard
        </Link>
      </div>
    </div>
  );
}
