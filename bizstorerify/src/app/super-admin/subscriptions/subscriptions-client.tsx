"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { createMoney, formatMoney, isSupportedCurrency } from "@/lib/money";
import {
  assignMerchantPlanAction,
  upsertSubscriptionPlanAction,
} from "@/modules/super-admin/actions";
import type { SubscriptionPlanRecord, SuperAdminMerchantRow } from "@/types/billing";

function fmt(minor: string, currency: string): string {
  const n = BigInt(minor || "0");
  if (n === 0n) return "Free";
  if (isSupportedCurrency(currency)) return formatMoney(createMoney(n, currency));
  return `${currency} ${minor}`;
}

export function SubscriptionsAdminClient({
  plans,
  merchants,
  canEdit,
}: {
  plans: SubscriptionPlanRecord[];
  merchants: SuperAdminMerchantRow[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<SubscriptionPlanRecord | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function submitPlan(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    // Normalize checkboxes explicitly
    for (const field of [
      "isActive",
      "isPublic",
      "featureCustomDomain",
      "featureAdvancedAnalytics",
      "featureAiAccess",
      "featureMarketingTools",
      "featureIntegrations",
      "featurePrioritySupport",
    ]) {
      const checked = (form.elements.namedItem(field) as HTMLInputElement | null)?.checked;
      fd.set(field, checked ? "true" : "false");
    }

    startTransition(async () => {
      const res = await upsertSubscriptionPlanAction(fd);
      setFeedback({ tone: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setEditing(null);
        setShowCreate(false);
        router.refresh();
      }
    });
  }

  function submitManualAssign(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await assignMerchantPlanAction(fd);
      setFeedback({ tone: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        router.refresh();
      }
    });
  }

  const activeFormPlan = showCreate ? null : editing;

  return (
    <div className="space-y-8">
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

      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-white">Configured plans ({plans.length})</h2>
        {canEdit ? (
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setShowCreate((v) => !v);
            }}
            className="h-9 rounded-lg bg-emerald-600 px-3 text-xs font-medium text-white hover:bg-emerald-500"
          >
            {showCreate ? "Close form" : "Create plan"}
          </button>
        ) : null}
      </div>

      {(showCreate || editing) && canEdit ? (
        <form
          onSubmit={submitPlan}
          className="space-y-4 rounded-xl border border-emerald-700/50 bg-slate-900 p-5 text-xs"
        >
          <p className="font-semibold text-white">
            {activeFormPlan ? `Edit plan: ${activeFormPlan.name}` : "Create subscription plan"}
          </p>
          <input type="hidden" name="id" defaultValue={activeFormPlan?.id ?? ""} />
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1">
              <span className="text-slate-400">Code</span>
              <input
                name="code"
                required
                defaultValue={activeFormPlan?.code ?? ""}
                placeholder="pro_plus"
                className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 font-mono text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Name</span>
              <input
                name="name"
                required
                defaultValue={activeFormPlan?.name ?? ""}
                className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Currency (ISO 4217)</span>
              <input
                name="currency"
                required
                defaultValue={activeFormPlan?.currency ?? "NGN"}
                className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 font-mono uppercase text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Monthly price (minor units)</span>
              <input
                name="monthlyPriceMinor"
                required
                defaultValue={activeFormPlan?.monthly_price_minor ?? "0"}
                className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 font-mono text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Annual price (minor units)</span>
              <input
                name="annualPriceMinor"
                required
                defaultValue={activeFormPlan?.annual_price_minor ?? "0"}
                className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 font-mono text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Sort order</span>
              <input
                name="sortOrder"
                type="number"
                required
                defaultValue={activeFormPlan?.sort_order ?? 60}
                className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-slate-400">Description</span>
            <input
              name="description"
              defaultValue={activeFormPlan?.description ?? ""}
              className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-5">
            <label className="space-y-1">
              <span className="text-slate-400">Max products</span>
              <input
                name="maxProducts"
                type="number"
                defaultValue={activeFormPlan?.entitlements.limits.maxProducts ?? 100}
                className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Max staff</span>
              <input
                name="maxStaff"
                type="number"
                defaultValue={activeFormPlan?.entitlements.limits.maxStaff ?? 3}
                className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Custom domains</span>
              <input
                name="customDomains"
                type="number"
                defaultValue={activeFormPlan?.entitlements.limits.customDomains ?? 1}
                className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Storage (MB)</span>
              <input
                name="storageMb"
                type="number"
                defaultValue={activeFormPlan?.entitlements.limits.storageMb ?? 2048}
                className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">AI credits / mo</span>
              <input
                name="aiCreditsMonthly"
                type="number"
                defaultValue={activeFormPlan?.entitlements.limits.aiCreditsMonthly ?? 0}
                className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-4 pt-1 text-slate-300">
            {[
              { name: "isActive", label: "Active", checked: activeFormPlan?.is_active ?? true },
              { name: "isPublic", label: "Public", checked: activeFormPlan?.is_public ?? true },
              { name: "featureCustomDomain", label: "Custom domain", checked: activeFormPlan?.entitlements.features.customDomain ?? false },
              { name: "featureAdvancedAnalytics", label: "Analytics", checked: activeFormPlan?.entitlements.features.advancedAnalytics ?? false },
              { name: "featureAiAccess", label: "AI access", checked: activeFormPlan?.entitlements.features.aiAccess ?? false },
              { name: "featureMarketingTools", label: "Marketing", checked: activeFormPlan?.entitlements.features.marketingTools ?? false },
              { name: "featureIntegrations", label: "Integrations", checked: activeFormPlan?.entitlements.features.integrations ?? false },
              { name: "featurePrioritySupport", label: "Priority support", checked: activeFormPlan?.entitlements.features.prioritySupport ?? false },
            ].map((cb) => (
              <label key={cb.name} className="inline-flex items-center gap-1.5">
                <input type="checkbox" name={cb.name} defaultChecked={cb.checked} />
                <span>{cb.label}</span>
              </label>
            ))}
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={isPending}
              className="h-9 rounded-lg bg-emerald-600 px-4 font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              Save plan
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setShowCreate(false);
              }}
              className="h-9 rounded-lg border border-slate-700 px-3 text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
        <table className="w-full min-w-[720px] text-left text-xs">
          <thead className="border-b border-slate-800 text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Plan</th>
              <th className="px-4 py-3 font-medium">Monthly</th>
              <th className="px-4 py-3 font-medium">Annual</th>
              <th className="px-4 py-3 font-medium">Limits</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Edit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {plans.map((plan) => (
              <tr key={plan.id}>
                <td className="px-4 py-3">
                  <p className="font-medium text-white">{plan.name}</p>
                  <p className="font-mono text-[11px] text-slate-400">{plan.code}</p>
                </td>
                <td className="px-4 py-3 font-mono text-slate-200 tabular-nums">
                  {fmt(plan.monthly_price_minor, plan.currency)}
                </td>
                <td className="px-4 py-3 font-mono text-slate-200 tabular-nums">
                  {fmt(plan.annual_price_minor, plan.currency)}
                </td>
                <td className="px-4 py-3 text-slate-300 tabular-nums">
                  {plan.entitlements.limits.maxProducts} prod · {plan.entitlements.limits.maxStaff} staff · {plan.entitlements.limits.customDomains} dom
                </td>
                <td className="px-4 py-3 text-slate-300">
                  {plan.is_active ? "Active" : "Inactive"}
                </td>
                <td className="px-4 py-3 text-right">
                  {canEdit ? (
                    <button
                      type="button"
                      onClick={() => {
                        setShowCreate(false);
                        setEditing(plan);
                      }}
                      className="rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
                    >
                      Configure
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Audited Manual Plan Assignment */}
      {canEdit ? (
        <form
          onSubmit={submitManualAssign}
          className="space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-5 text-xs"
        >
          <div>
            <h2 className="text-sm font-semibold text-white">Manual plan assignment</h2>
            <p className="text-slate-400">
              Assign or extend a merchant subscription manually (logged permanently in audit_logs).
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <select
              name="tenantId"
              required
              className="h-9 rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
            >
              <option value="">Select merchant...</option>
              {merchants.map((m) => (
                <option key={m.tenant_id} value={m.tenant_id}>
                  {m.business_name} ({m.plan_name ?? "Free"})
                </option>
              ))}
            </select>
            <select
              name="planId"
              required
              className="h-9 rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              name="billingInterval"
              defaultValue="monthly"
              className="h-9 rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
            >
              <option value="monthly">Monthly</option>
              <option value="annual">Annual</option>
            </select>
            <input
              name="periodDays"
              type="number"
              defaultValue={30}
              min={1}
              max={3650}
              className="h-9 rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
              placeholder="Days"
            />
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              name="note"
              required
              placeholder="Mandatory audit reason (e.g., bank transfer verified Ref #...)"
              className="h-9 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
            />
            <button
              type="submit"
              disabled={isPending}
              className="h-9 rounded-lg bg-emerald-600 px-4 font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              Assign plan
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
