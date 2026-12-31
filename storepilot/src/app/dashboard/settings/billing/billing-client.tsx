"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  CreditCard,
  Download,
  Info,
  Receipt,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { evaluateDowngradeImpact, formatFeatureLabel, type PlanFeatureKey } from "@/lib/billing/entitlements";
import { createMoney, formatMoney, isSupportedCurrency } from "@/lib/money";
import {
  cancelSubscriptionRenewalAction,
  initializeSubscriptionPaymentAction,
  resumeSubscriptionRenewalAction,
  scheduleDowngradeAction,
} from "@/modules/billing/actions";
import type {
  BillingInterval,
  MerchantBillingOverview,
  SubscriptionPlanRecord,
} from "@/types/billing";

interface BillingClientProps {
  tenantId: string;
  businessName: string;
  overview: MerchantBillingOverview;
  loadError: string | null;
}

function fmtMoney(amountMinor: string, currency: string): string {
  const n = BigInt(amountMinor || "0");
  if (n === 0n) return "Free";
  if (isSupportedCurrency(currency)) {
    return formatMoney(createMoney(n, currency));
  }
  return `${currency} ${amountMinor}`;
}

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("en-NG", { dateStyle: "medium" });
  } catch {
    return "—";
  }
}

function getStatusBadge(status: string): { label: string; className: string } {
  switch (status) {
    case "active":
      return { label: "Active", className: "bg-[#E3EFE8] text-[#13382C]" };
    case "trial":
      return { label: "Trial", className: "bg-sky-50 text-sky-800 border border-sky-200" };
    case "grace_period":
      return { label: "Grace period", className: "bg-amber-50 text-amber-800 border border-amber-200" };
    case "past_due":
      return { label: "Past due", className: "bg-amber-50 text-amber-800 border border-amber-200" };
    case "suspended":
    case "subdomain_reserved":
      return { label: "Suspended", className: "bg-rose-50 text-rose-800 border border-rose-200" };
    case "cancelled":
      return { label: "Cancelled", className: "bg-slate-100 text-slate-700" };
    case "expired":
    case "eligible_for_release":
      return { label: "Expired", className: "bg-rose-50 text-rose-800 border border-rose-200" };
    default:
      return { label: status.replace(/_/g, " "), className: "bg-slate-100 text-slate-700" };
  }
}

const FEATURE_KEYS: PlanFeatureKey[] = [
  "customDomain",
  "advancedAnalytics",
  "aiAccess",
  "marketingTools",
  "integrations",
  "prioritySupport",
];

export function BillingClient({
  tenantId,
  businessName,
  overview,
  loadError,
}: BillingClientProps) {
  const router = useRouter();
  const [interval, setInterval] = useState<BillingInterval>(
    overview.subscription?.billing_interval ?? "monthly",
  );
  const [feedback, setFeedback] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);
  const [confirmPlan, setConfirmPlan] = useState<{
    plan: SubscriptionPlanRecord;
    mode: "upgrade" | "renew" | "downgrade";
  } | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [isPending, startTransition] = useTransition();

  const sub = overview.subscription;
  const currentPriceMinor = sub
    ? sub.billing_interval === "annual"
      ? sub.annual_price_minor
      : sub.monthly_price_minor
    : "0";
  const statusBadge = getStatusBadge(sub?.status ?? "active");

  function handleConfirmPlanChange() {
    if (!confirmPlan) return;
    setFeedback(null);
    const { plan, mode } = confirmPlan;
    const fd = new FormData();
    fd.set("tenantId", tenantId);
    fd.set("planId", plan.id);
    fd.set("billingInterval", interval);

    startTransition(async () => {
      if (mode === "downgrade") {
        const res = await scheduleDowngradeAction(fd);
        setFeedback({ tone: res.ok ? "success" : "error", text: res.message });
        setConfirmPlan(null);
        router.refresh();
        return;
      }

      const res = await initializeSubscriptionPaymentAction(fd);
      if (res.ok && res.data?.authorizationUrl) {
        setFeedback({ tone: "info", text: res.message });
        window.location.href = res.data.authorizationUrl;
        return;
      }
      setFeedback({ tone: "error", text: res.message });
      setConfirmPlan(null);
    });
  }

  function handleCancelRenewal() {
    setFeedback(null);
    const fd = new FormData();
    fd.set("tenantId", tenantId);
    startTransition(async () => {
      const res = await cancelSubscriptionRenewalAction(fd);
      setFeedback({ tone: res.ok ? "success" : "error", text: res.message });
      setConfirmCancel(false);
      router.refresh();
    });
  }

  function handleResumeRenewal() {
    setFeedback(null);
    const fd = new FormData();
    fd.set("tenantId", tenantId);
    startTransition(async () => {
      const res = await resumeSubscriptionRenewalAction(fd);
      setFeedback({ tone: res.ok ? "success" : "error", text: res.message });
      router.refresh();
    });
  }

  const usageRows = [
    {
      label: "Active products",
      used: overview.usage.productsCount,
      limit: sub?.entitlements.limits.maxProducts ?? 25,
    },
    {
      label: "Team members",
      used: overview.usage.staffCount,
      limit: sub?.entitlements.limits.maxStaff ?? 1,
    },
    {
      label: "Custom domains",
      used: overview.usage.customDomainsCount,
      limit: sub?.entitlements.limits.customDomains ?? 0,
    },
    {
      label: "Media storage (MB)",
      used: overview.usage.storageUsedMb,
      limit: sub?.entitlements.limits.storageMb ?? 250,
    },
  ];

  const downgradeWarnings =
    confirmPlan && confirmPlan.mode === "downgrade"
      ? evaluateDowngradeImpact(confirmPlan.plan.entitlements, overview.usage)
      : [];

  return (
    <div className="space-y-6">
      {loadError ? <Alert tone="error">{loadError}</Alert> : null}
      {feedback ? <Alert tone={feedback.tone}>{feedback.text}</Alert> : null}

      {/* Separate Revenue / Billing Notice */}
      {!overview.paystackConfigured ? (
        <section className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">Online subscription checkout pending configuration</p>
            <p className="mt-0.5 leading-relaxed opacity-85">
              Platform Paystack credentials are not configured in this environment yet. You can
              review plans, track usage, download existing invoices, and schedule free downgrades,
              but no live card charges will be simulated or processed.
            </p>
          </div>
        </section>
      ) : (
        <section className="flex items-start gap-3 rounded-2xl border border-[#13382C]/15 bg-[#EEF4F1] p-4 text-xs text-[#10241D]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#13382C]" />
          <p className="leading-relaxed">
            Payments for <strong>{businessName}</strong>&apos;s Bizstorerify subscription are processed
            securely via Paystack and verified server-side. Customer sales from your storefront are
            never mixed with Bizstorerify subscription billing.
          </p>
        </section>
      )}

      {/* Current Subscription Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Current subscription
              </p>
              <span className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${statusBadge.className}`}>
                {statusBadge.label}
              </span>
              {sub?.cancel_at_period_end ? (
                <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                  Cancels at period end
                </span>
              ) : null}
            </div>
            <h2 className="mt-2 font-display text-2xl font-semibold text-[#10241D]">
              {sub?.plan_name ?? "No plan assigned"}
            </h2>
            <p className="mt-1 text-sm text-slate-600 tabular-nums">
              {sub ? `${fmtMoney(currentPriceMinor, sub.currency)} · ${sub.billing_interval}` : "—"}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {sub && sub.cancel_at_period_end ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isPending}
                onClick={handleResumeRenewal}
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Resume renewal
              </Button>
            ) : sub && sub.plan_code !== "free" ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isPending}
                onClick={() => setConfirmCancel(true)}
                className="text-rose-700 hover:bg-rose-50"
              >
                Cancel renewal
              </Button>
            ) : null}
          </div>
        </div>

        {/* Inline Cancel Confirmation */}
        {confirmCancel ? (
          <div className="mt-4 flex flex-col justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <p>
                Cancel renewal at the end of your current period ({fmtDate(sub?.current_period_end ?? null)})?
                Your store remains active until then, and all merchant data is preserved.
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setConfirmCancel(false)}>
                Keep plan
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={isPending}
                onClick={handleCancelRenewal}
                className="bg-amber-700 hover:bg-amber-800"
              >
                Confirm cancel
              </Button>
            </div>
          </div>
        ) : null}

        <dl className="mt-6 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs text-slate-500">Start date</dt>
            <dd className="mt-1 text-sm font-medium text-[#10241D] tabular-nums">
              {fmtDate(sub?.current_period_start ?? null)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Renewal / expiry date</dt>
            <dd className="mt-1 text-sm font-medium text-[#10241D] tabular-nums">
              {fmtDate(sub?.current_period_end ?? null)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Grace period ends</dt>
            <dd className="mt-1 text-sm font-medium text-[#10241D] tabular-nums">
              {fmtDate(sub?.grace_ends_at ?? null)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Last payment</dt>
            <dd className="mt-1 text-sm font-medium text-[#10241D] tabular-nums">
              {fmtDate(sub?.last_payment_at ?? null)}
            </dd>
          </div>
        </dl>

        {/* Live Usage vs Limits */}
        <div className="mt-6 border-t border-slate-100 pt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Current usage &amp; limits
          </h3>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {usageRows.map((item) => {
              const pct = item.limit > 0 ? Math.min(100, Math.round((item.used / item.limit) * 100)) : 0;
              return (
                <div key={item.label} className="rounded-xl border border-slate-200 bg-[#F6F8F6]/60 p-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">{item.label}</span>
                    <span className="font-semibold text-[#10241D] tabular-nums">
                      {item.used} / {item.limit.toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full transition-all ${
                        pct >= 90 ? "bg-amber-600" : "bg-[#13382C]"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Inline Confirmation Dialog for Plan Changes */}
      {confirmPlan ? (
        <section className="rounded-2xl border border-[#13382C]/25 bg-[#EEF4F1] p-5 text-sm text-[#10241D]">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-2">
              <h3 className="font-display text-base font-semibold">
                Confirm {confirmPlan.mode === "downgrade" ? "plan downgrade" : confirmPlan.mode === "renew" ? "subscription renewal" : "plan upgrade"}
              </h3>
              <p className="text-xs text-slate-700">
                Target plan: <strong>{confirmPlan.plan.name}</strong> ({interval}) —{" "}
                <strong>
                  {fmtMoney(
                    interval === "annual"
                      ? confirmPlan.plan.annual_price_minor
                      : confirmPlan.plan.monthly_price_minor,
                    confirmPlan.plan.currency,
                  )}
                </strong>
                . {confirmPlan.mode === "downgrade"
                  ? "Existing products, customers, and business records are never deleted."
                  : "You will be redirected to Paystack to complete payment securely."}
              </p>

              {downgradeWarnings.length > 0 ? (
                <ul className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                  {downgradeWarnings.map((w) => (
                    <li key={w.resource} className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                      <span>{w.message}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => setConfirmPlan(null)}
              className="rounded-lg p-1 text-slate-500 hover:bg-white/70"
              aria-label="Close confirmation"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={isPending}
              onClick={handleConfirmPlanChange}
              className="bg-[#13382C] hover:bg-[#1b4b3b]"
            >
              {isPending
                ? "Processing..."
                : confirmPlan.mode === "downgrade"
                  ? "Confirm downgrade"
                  : "Proceed to Paystack"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={isPending}
              onClick={() => setConfirmPlan(null)}
            >
              Cancel
            </Button>
          </div>
        </section>
      ) : null}

      {/* Available Subscription Plans */}
      <section className="space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-base font-semibold text-[#10241D]">
              Available plans
            </h2>
            <p className="text-xs text-slate-500">
              Switch between monthly and annual billing. Plan limits are updated dynamically from
              Bizstorerify administration.
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs">
            {(["monthly", "annual"] as const).map((choice) => (
              <button
                key={choice}
                type="button"
                onClick={() => setInterval(choice)}
                className={`rounded-lg px-3 py-1.5 font-medium capitalize transition-colors ${
                  interval === choice
                    ? "bg-[#13382C] text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {choice}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {overview.plans.map((plan) => {
            const isCurrent = sub?.plan_id === plan.id;
            const targetMinor = BigInt(
              interval === "annual" ? plan.annual_price_minor : plan.monthly_price_minor,
            );
            const currentMinor = BigInt(currentPriceMinor || "0");
            const actionMode: "upgrade" | "renew" | "downgrade" = isCurrent
              ? "renew"
              : targetMinor < currentMinor || targetMinor === 0n
                ? "downgrade"
                : "upgrade";

            return (
              <article
                key={plan.id}
                className={`flex flex-col rounded-2xl border bg-white p-5 ${
                  isCurrent ? "border-[#13382C] ring-1 ring-[#13382C]/20" : "border-slate-200"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#10241D]">
                      {plan.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {plan.description || "Configurable Bizstorerify plan."}
                    </p>
                  </div>
                  {isCurrent ? (
                    <span className="shrink-0 rounded-md bg-[#E3EFE8] px-2 py-0.5 text-[10px] font-semibold text-[#13382C]">
                      Current
                    </span>
                  ) : null}
                </div>

                <div className="mt-4">
                  <p className="font-display text-2xl font-semibold text-[#10241D] tabular-nums">
                    {fmtMoney(targetMinor.toString(10), plan.currency)}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {targetMinor === 0n ? "No recurring fee" : `per ${interval === "annual" ? "year" : "month"}`}
                  </p>
                </div>

                <ul className="mt-4 flex-1 space-y-1.5 border-t border-slate-100 pt-4 text-xs text-slate-700">
                  <li>Up to {plan.entitlements.limits.maxProducts.toLocaleString()} products</li>
                  <li>Up to {plan.entitlements.limits.maxStaff.toLocaleString()} staff members</li>
                  <li>{plan.entitlements.limits.customDomains} custom domains</li>
                  <li>{plan.entitlements.limits.storageMb.toLocaleString()} MB storage</li>
                  {FEATURE_KEYS.map((key) => {
                    const enabled = plan.entitlements.features[key];
                    return (
                      <li
                        key={key}
                        className={`flex items-center gap-1.5 ${enabled ? "text-slate-800" : "text-slate-400 line-through"}`}
                      >
                        <Check className={`h-3 w-3 shrink-0 ${enabled ? "text-[#13382C]" : "text-slate-300"}`} />
                        {formatFeatureLabel(key)}
                      </li>
                    );
                  })}
                </ul>

                <div className="mt-5">
                  {targetMinor === 0n && isCurrent ? (
                    <Button type="button" variant="secondary" disabled className="w-full">
                      Active Free plan
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      disabled={
                        isPending ||
                        (actionMode !== "downgrade" && !overview.paystackConfigured)
                      }
                      variant={actionMode === "downgrade" ? "secondary" : "primary"}
                      onClick={() => setConfirmPlan({ plan, mode: actionMode })}
                      className={`w-full ${actionMode === "downgrade" ? "" : "bg-[#13382C] hover:bg-[#1b4b3b]"}`}
                    >
                      {actionMode === "renew"
                        ? "Renew plan"
                        : actionMode === "downgrade"
                          ? `Downgrade to ${plan.name}`
                          : `Upgrade to ${plan.name}`}
                    </Button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Invoices */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2">
          <Receipt className="h-4 w-4 text-[#13382C]" />
          <h2 className="font-display text-base font-semibold text-[#10241D]">Invoices</h2>
        </div>

        {overview.invoices.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            No subscription invoices have been issued yet. Paid subscription transactions generate
            downloadable PDF invoices automatically.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="pb-2 font-medium">Invoice #</th>
                  <th className="pb-2 font-medium">Plan</th>
                  <th className="pb-2 font-medium">Billing period</th>
                  <th className="pb-2 font-medium">Amount</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 text-right font-medium">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="py-3 font-mono font-medium text-[#10241D]">
                      {inv.invoice_number}
                    </td>
                    <td className="py-3 text-slate-700">
                      {inv.plan_name_snapshot} ({inv.billing_interval})
                    </td>
                    <td className="py-3 text-slate-600 tabular-nums">
                      {fmtDate(inv.billing_period_start)} – {fmtDate(inv.billing_period_end)}
                    </td>
                    <td className="py-3 font-medium text-[#10241D] tabular-nums">
                      {fmtMoney(inv.amount_minor, inv.currency)}
                    </td>
                    <td className="py-3 capitalize text-emerald-700">{inv.status}</td>
                    <td className="py-3 text-right">
                      <a
                        href={`/api/billing/invoices/${inv.id}/pdf`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Download className="h-3 w-3" /> Download PDF
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Subscription Payment History */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-[#13382C]" />
          <h2 className="font-display text-base font-semibold text-[#10241D]">
            Subscription payment history
          </h2>
        </div>

        {overview.payments.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            No Bizstorerify subscription payments recorded for this business yet.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="pb-2 font-medium">Reference</th>
                  <th className="pb-2 font-medium">Plan</th>
                  <th className="pb-2 font-medium">Amount</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 text-right font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 font-mono text-[11px] text-slate-700">
                      {p.provider_reference}
                    </td>
                    <td className="py-3 text-slate-700">
                      {p.plan_name ?? p.plan_code ?? "Plan"} ({p.billing_interval})
                    </td>
                    <td className="py-3 font-medium text-[#10241D] tabular-nums">
                      {fmtMoney(p.amount_minor, p.currency)}
                    </td>
                    <td className="py-3">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-medium capitalize ${
                          p.status === "succeeded"
                            ? "bg-emerald-50 text-emerald-700"
                            : p.status === "failed"
                              ? "bg-rose-50 text-rose-700"
                              : p.status === "refunded"
                                ? "bg-slate-100 text-slate-700"
                                : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 text-right text-slate-500 tabular-nums">
                      {fmtDate(p.paid_at ?? p.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
