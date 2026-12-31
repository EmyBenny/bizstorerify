import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { SuperAdminShell } from "@/components/layouts/super-admin-shell";
import { createMoney, formatMoney, isSupportedCurrency } from "@/lib/money";
import { requirePlatformAdmin } from "@/modules/auth/service";
import { getSuperAdminOverview } from "@/modules/super-admin/service";

export const dynamic = "force-dynamic";

function fmt(minor: string, currency: string): string {
  const n = BigInt(minor || "0");
  if (isSupportedCurrency(currency)) return formatMoney(createMoney(n, currency));
  return `${currency} ${minor}`;
}

export default async function SuperAdminOverviewPage() {
  const context = await requirePlatformAdmin();
  const data = await getSuperAdminOverview();

  const metrics = [
    { label: "Total merchants", value: data.totalMerchants.toLocaleString() },
    { label: "Total stores", value: data.totalStores.toLocaleString() },
    { label: "Active stores", value: data.activeStores.toLocaleString() },
    { label: "Suspended stores", value: data.suspendedStores.toLocaleString() },
    { label: "Active subscriptions", value: data.activeSubscriptions.toLocaleString() },
    { label: "Expired / overdue subs", value: data.expiredSubscriptions.toLocaleString() },
    { label: "MRR (SaaS)", value: fmt(data.mrrMinor, data.currency) },
    { label: "ARR (SaaS)", value: fmt(data.arrMinor, data.currency) },
    { label: "Net SaaS revenue", value: fmt(data.totalSubscriptionRevenueMinor, data.currency) },
    { label: "Successful sub payments", value: data.successfulPaymentsCount.toLocaleString() },
    { label: "Failed sub payments", value: data.failedPaymentsCount.toLocaleString() },
    { label: "New merchants (30d)", value: data.newRegistrations30d.toLocaleString() },
  ];

  return (
    <SuperAdminShell context={context} activePath="/super-admin">
      <div className="space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
              Platform Overview
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Live operational and subscription revenue data across Bizstorerify. All metrics come
              directly from PostgreSQL.
            </p>
          </div>
          <Link
            href="/super-admin/financials"
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            View SaaS Financials
          </Link>
        </div>

        {data.queryErrors.length > 0 ? (
          <Alert tone="error" className="border-red-900/60 bg-red-950/60 text-red-200">
            {data.queryErrors.join(" ")} Verify migrations and database permissions.
          </Alert>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {metrics.map((m) => (
            <div key={m.label} className="rounded-xl border border-slate-800 bg-slate-900 p-5">
              <p className="text-xs text-slate-400">{m.label}</p>
              <p className="mt-2 font-mono text-xl font-semibold text-white tabular-nums">
                {m.value}
              </p>
            </div>
          ))}
        </div>

        {/* Strict Separation Notice */}
        <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Merchant store GMV (separate from Bizstorerify revenue)
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Paid customer orders processed by merchant stores. Never counted as Bizstorerify
                subscription revenue.
              </p>
            </div>
            <p className="font-mono text-lg font-semibold text-slate-200 tabular-nums">
              {fmt(data.merchantOrderGmvMinor, data.currency)}
            </p>
          </div>
        </section>

        {/* Recent Platform Activity */}
        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="font-display text-sm font-semibold text-white">Recent platform activity</h2>
          {data.recentActivities.length === 0 ? (
            <p className="mt-3 text-xs text-slate-400">No audit activity recorded yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="pb-2 font-medium">Action</th>
                    <th className="pb-2 font-medium">Actor</th>
                    <th className="pb-2 font-medium">Resource</th>
                    <th className="pb-2 text-right font-medium">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {data.recentActivities.map((act) => (
                    <tr key={act.id}>
                      <td className="py-2.5 font-mono text-emerald-300">{act.action}</td>
                      <td className="py-2.5 text-slate-300">{act.actor_type}</td>
                      <td className="py-2.5 text-slate-400">{act.resource_type}</td>
                      <td className="py-2.5 text-right text-slate-400 tabular-nums">
                        {new Date(act.created_at).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </SuperAdminShell>
  );
}
