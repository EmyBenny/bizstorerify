import { Download } from "lucide-react";
import { SuperAdminShell } from "@/components/layouts/super-admin-shell";
import { createMoney, formatMoney, isSupportedCurrency } from "@/lib/money";
import { requirePlatformAdmin } from "@/modules/auth/service";
import { getSuperAdminFinancials } from "@/modules/super-admin/service";

export const dynamic = "force-dynamic";

function fmt(minor: string, currency: string): string {
  const n = BigInt(minor || "0");
  if (isSupportedCurrency(currency)) return formatMoney(createMoney(n, currency));
  return `${currency} ${minor}`;
}

export default async function SuperAdminFinancialsPage() {
  const context = await requirePlatformAdmin(["super_admin", "finance", "ops"]);
  const fin = await getSuperAdminFinancials();

  return (
    <SuperAdminShell context={context} activePath="/super-admin/financials">
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
              Financial Management
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Bizstorerify SaaS subscription revenue only — strictly separated from merchant customer
              order revenue.
            </p>
          </div>
          <a
            href="/api/super-admin/financials/export"
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-medium text-white hover:bg-emerald-500"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </a>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs text-slate-400">Gross SaaS revenue</p>
            <p className="mt-2 font-mono text-lg font-semibold text-white tabular-nums">
              {fmt(fin.grossMinor, fin.currency)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs text-slate-400">Refunds</p>
            <p className="mt-2 font-mono text-lg font-semibold text-rose-300 tabular-nums">
              {fmt(fin.refundedMinor, fin.currency)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs text-slate-400">Net SaaS revenue</p>
            <p className="mt-2 font-mono text-lg font-semibold text-emerald-300 tabular-nums">
              {fmt(fin.netMinor, fin.currency)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs text-slate-400">Succeeded / Failed</p>
            <p className="mt-2 font-mono text-lg font-semibold text-white tabular-nums">
              {fin.succeededCount} / {fin.failedCount}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <p className="text-xs text-slate-400">Merchant GMV (Separate)</p>
            <p className="mt-2 font-mono text-lg font-semibold text-slate-300 tabular-nums">
              {fmt(fin.merchantOrderGmvMinor, fin.currency)}
            </p>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="text-sm font-semibold text-white">Revenue by plan</h2>
            {fin.byPlan.length === 0 ? (
              <p className="mt-3 text-xs text-slate-400">No verified subscription revenue yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-800 text-xs">
                {fin.byPlan.map((row) => (
                  <li key={row.planCode} className="flex items-center justify-between py-2.5">
                    <span className="text-slate-200">
                      {row.planName} ({row.count} payments)
                    </span>
                    <span className="font-mono font-medium text-emerald-300 tabular-nums">
                      {fmt(row.revenueMinor, fin.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="text-sm font-semibold text-white">Revenue by billing period</h2>
            {fin.byPeriod.length === 0 ? (
              <p className="mt-3 text-xs text-slate-400">No period revenue recorded yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-800 text-xs">
                {fin.byPeriod.map((row) => (
                  <li key={row.period} className="flex items-center justify-between py-2.5">
                    <span className="font-mono text-slate-200">
                      {row.period} ({row.count})
                    </span>
                    <span className="font-mono font-medium text-emerald-300 tabular-nums">
                      {fmt(row.revenueMinor, fin.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <section className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Reference</th>
                <th className="px-4 py-3 font-medium">Merchant</th>
                <th className="px-4 py-3 font-medium">Plan</th>
                <th className="px-4 py-3 font-medium">Amount</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {fin.payments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    No subscription transactions recorded yet.
                  </td>
                </tr>
              ) : (
                fin.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-300">
                      {p.provider_reference}
                    </td>
                    <td className="px-4 py-3 text-slate-200">{p.tenant_name ?? p.tenant_id}</td>
                    <td className="px-4 py-3 text-slate-300">
                      {p.plan_name ?? p.plan_code} ({p.billing_interval})
                    </td>
                    <td className="px-4 py-3 font-mono text-white tabular-nums">
                      {fmt(p.amount_minor, p.currency)}
                    </td>
                    <td className="px-4 py-3 capitalize text-slate-300">{p.status}</td>
                    <td className="px-4 py-3 text-right text-slate-400 tabular-nums">
                      {new Date(p.paid_at ?? p.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      </div>
    </SuperAdminShell>
  );
}
