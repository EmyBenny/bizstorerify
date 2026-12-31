"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { toggleMerchantSuspensionAction } from "@/modules/super-admin/actions";
import type { SuperAdminMerchantRow } from "@/types/billing";

export function MerchantsClient({
  rows,
  initialSearch,
  initialStatus,
  loadError,
  canSuspend,
}: {
  rows: SuperAdminMerchantRow[];
  initialSearch: string;
  initialStatus: string;
  loadError: string | null;
  canSuspend: boolean;
}) {
  const router = useRouter();
  const [search, setSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [selectedTenant, setSelectedTenant] = useState<SuperAdminMerchantRow | null>(null);
  const [reason, setReason] = useState("");
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function applyFilters(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const qs = new URLSearchParams();
    if (search.trim()) qs.set("q", search.trim());
    if (statusFilter !== "all") qs.set("status", statusFilter);
    router.push(`/super-admin/merchants${qs.toString() ? `?${qs.toString()}` : ""}`);
  }

  function handleAction(row: SuperAdminMerchantRow, action: "suspend" | "reactivate") {
    if (reason.trim().length < 3) {
      setFeedback({ tone: "error", text: "Provide a reason (minimum 3 characters)." });
      return;
    }
    const fd = new FormData();
    fd.set("tenantId", row.tenant_id);
    fd.set("action", action);
    fd.set("reason", reason.trim());

    startTransition(async () => {
      const res = await toggleMerchantSuspensionAction(fd);
      setFeedback({ tone: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setSelectedTenant(null);
        setReason("");
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-5">
      {loadError ? (
        <Alert tone="error" className="border-red-900/60 bg-red-950/60 text-red-200">
          {loadError}
        </Alert>
      ) : null}
      {feedback ? (
        <Alert
          tone={feedback.tone}
          className={
            feedback.tone === "success"
              ? "border-emerald-800 bg-emerald-950/60 text-emerald-200"
              : "border-red-900/60 bg-red-950/60 text-red-200"
          }
        >
          {feedback.text}
        </Alert>
      ) : null}

      <form onSubmit={applyFilters} className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search business name, slug, email, subdomain..."
            className="h-9 w-full rounded-lg border border-slate-700 bg-slate-900 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs text-slate-100"
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="trial">Trial</option>
          <option value="grace_period">Grace period</option>
          <option value="suspended">Suspended</option>
          <option value="subdomain_reserved">Subdomain reserved</option>
          <option value="eligible_for_release">Eligible for release</option>
          <option value="expired">Expired</option>
        </select>
        <button
          type="submit"
          className="h-9 rounded-lg bg-emerald-600 px-4 text-xs font-medium text-white hover:bg-emerald-500"
        >
          Filter
        </button>
      </form>

      {selectedTenant && canSuspend ? (
        <div className="rounded-xl border border-amber-700/60 bg-slate-900 p-4 text-xs">
          <p className="font-semibold text-white">
            {selectedTenant.lifecycle_status === "suspended" ? "Reactivate" : "Suspend"}{" "}
            {selectedTenant.business_name}
          </p>
          <p className="mt-1 text-slate-400">
            This action is logged in platform audit history and notifies the merchant owner.
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Required audit reason..."
              className="h-9 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white"
            />
            <button
              type="button"
              disabled={isPending}
              onClick={() =>
                handleAction(
                  selectedTenant,
                  selectedTenant.lifecycle_status === "suspended" ? "reactivate" : "suspend",
                )
              }
              className="h-9 rounded-lg bg-amber-600 px-4 font-medium text-white hover:bg-amber-500 disabled:opacity-50"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedTenant(null);
                setReason("");
              }}
              className="h-9 rounded-lg border border-slate-700 px-3 text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
        <table className="w-full min-w-[780px] text-left text-xs">
          <thead className="border-b border-slate-800 text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Merchant</th>
              <th className="px-4 py-3 font-medium">Store / Subdomain</th>
              <th className="px-4 py-3 font-medium">Plan &amp; Status</th>
              <th className="px-4 py-3 font-medium">Usage</th>
              <th className="px-4 py-3 font-medium">Registered</th>
              <th className="px-4 py-3 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  No merchants match your filter.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.tenant_id}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-white">{row.business_name}</p>
                    <p className="text-[11px] text-slate-400">{row.support_email || row.slug}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-slate-200">{row.store_name ?? "—"}</p>
                    <p className="font-mono text-[11px] text-slate-400">
                      {row.store_subdomain ?? "—"} · {row.store_is_live ? "Live" : "Offline"}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-slate-200">{row.plan_name ?? "Free"}</p>
                    <p className="text-[11px] capitalize text-slate-400">
                      {row.lifecycle_status.replace(/_/g, " ")}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-slate-300 tabular-nums">
                    {row.products_count} products · {row.staff_count} staff
                  </td>
                  <td className="px-4 py-3 text-slate-400 tabular-nums">
                    {new Date(row.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {canSuspend ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTenant(row);
                          setReason("");
                        }}
                        className="rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
                      >
                        {row.lifecycle_status === "suspended" ? "Reactivate" : "Suspend"}
                      </button>
                    ) : (
                      <span className="text-slate-500">Read-only</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
