"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Printer } from "lucide-react";
import { formatStorePrice } from "@/components/storefront/storefront-product-grid";
import type { TenantAdvancedAnalyticsBundle } from "@/modules/analytics/service";
import type { DateRangePreset, DateRangeWindow } from "@/types/phase10";

interface AnalyticsDashboardClientProps {
  businessName: string;
  window: DateRangeWindow;
  analytics: TenantAdvancedAnalyticsBundle;
  selectedCategoryId: string;
  canExport: boolean;
}

const PRESETS: Array<{ value: DateRangePreset; label: string }> = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
  { value: "this_month", label: "This month" },
  { value: "prev_month", label: "Previous month" },
  { value: "custom", label: "Custom" },
];

export function AnalyticsDashboardClient({
  businessName,
  window: rangeWindow,
  analytics,
  selectedCategoryId,
  canExport,
}: AnalyticsDashboardClientProps) {
  const router = useRouter();
  const [customFrom, setCustomFrom] = useState(rangeWindow.fromIso);
  const [customTo, setCustomTo] = useState(rangeWindow.toIso);
  const [productTab, setProductTab] = useState<"best" | "lowest" | "none" | "categories">("best");

  const summary = analytics.activeSummary;
  const currency = analytics.activeCurrency;

  function updateParams(patch: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    qs.set("range", patch.range ?? rangeWindow.preset);
    if ((patch.range ?? rangeWindow.preset) === "custom") {
      qs.set("from", patch.from ?? customFrom);
      qs.set("to", patch.to ?? customTo);
    }
    const nextCur = patch.currency !== undefined ? patch.currency : currency;
    if (nextCur) qs.set("currency", nextCur);
    const nextCat = patch.category !== undefined ? patch.category : selectedCategoryId;
    if (nextCat) qs.set("category", nextCat);
    router.push(`/dashboard/analytics?${qs.toString()}`);
  }

  const maxNet = analytics.trend.reduce((m, p) => {
    const v = BigInt(p.netSalesMinor);
    return v > m ? v : m;
  }, 1n);

  const exportQuery = `range=${encodeURIComponent(rangeWindow.preset)}&from=${encodeURIComponent(
    rangeWindow.fromIso,
  )}&to=${encodeURIComponent(rangeWindow.toIso)}&currency=${encodeURIComponent(currency)}`;

  const activeProducts =
    productTab === "best"
      ? analytics.bestSellers
      : productTab === "lowest"
        ? analytics.lowestPerformers
        : analytics.noSalesProducts;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Verified sales, financial breakdowns, and product performance for {businessName} ({rangeWindow.label}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {canExport ? (
            <>
              <a
                href={`/api/exports/sales?${exportQuery}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Sales CSV
              </a>
              <a
                href={`/api/exports/products?${exportQuery}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Products CSV
              </a>
            </>
          ) : null}
          <button
            type="button"
            onClick={() => globalThis.print?.()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            Print report
          </button>
        </div>
      </div>

      {analytics.error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {analytics.error}
        </div>
      ) : null}

      {/* Filters */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          {PRESETS.map((p) => {
            const active = rangeWindow.preset === p.value;
            return (
              <button
                key={p.value}
                type="button"
                onClick={() => updateParams({ range: p.value })}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-[#13382C] text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {p.label}
              </button>
            );
          })}

          {analytics.availableCurrencies.length > 1 ? (
            <select
              aria-label="Reporting currency"
              value={currency}
              onChange={(e) => updateParams({ currency: e.target.value })}
              className="ml-auto rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
            >
              {analytics.availableCurrencies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          ) : (
            <span className="ml-auto rounded-lg bg-[#E3EFE8] px-2.5 py-1 text-xs font-medium text-[#13382C]">
              {currency}
            </span>
          )}
        </div>

        {rangeWindow.preset === "custom" ? (
          <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-slate-100 pt-3">
            <label className="text-xs text-slate-600">
              From
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="mt-1 block rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
              />
            </label>
            <label className="text-xs text-slate-600">
              To
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="mt-1 block rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
              />
            </label>
            <button
              type="button"
              onClick={() => updateParams({ range: "custom", from: customFrom, to: customTo })}
              className="rounded-lg bg-[#13382C] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1E4B3B]"
            >
              Apply range
            </button>
          </div>
        ) : null}

        {analytics.availableCurrencies.length > 1 ? (
          <p className="mt-2 text-[11px] text-slate-500">
            Multi-currency stores are reported separately per currency so totals are never combined incorrectly.
          </p>
        ) : null}
      </section>

      {/* Primary KPI Grid */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Gross sales</p>
          <p className="mt-2 font-display text-2xl font-semibold text-slate-900 tabular-nums">
            {formatStorePrice(summary.grossSalesMinor, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {summary.paidOrderCount} paid orders · {summary.pendingOrderCount} pending excluded
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Net sales</p>
          <p className="mt-2 font-display text-2xl font-semibold text-[#13382C] tabular-nums">
            {formatStorePrice(summary.netSalesMinor, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Gross minus discounts &amp; refunds</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Average order value</p>
          <p className="mt-2 font-display text-2xl font-semibold text-slate-900 tabular-nums">
            {formatStorePrice(summary.averageOrderValueMinor, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {summary.failedOrderCount} failed orders excluded
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Customers</p>
          <p className="mt-2 font-display text-2xl font-semibold text-slate-900 tabular-nums">
            {summary.totalCustomers}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {summary.newCustomers} new · {summary.returningCustomers} returning
          </p>
        </div>
      </section>

      {/* Financial Accuracy Breakdown */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Financial breakdown ({currency})</h2>
          <span className="text-[11px] text-slate-500">
            Exact integer minor-unit calculations
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-[#F6F8F6] p-3.5">
            <p className="text-[11px] text-slate-500">Discounts applied</p>
            <p className="mt-1 text-base font-semibold tabular-nums text-slate-900">
              {formatStorePrice(summary.discountsMinor, currency)}
            </p>
          </div>
          <div className="rounded-xl bg-[#F6F8F6] p-3.5">
            <p className="text-[11px] text-slate-500">Refunds issued</p>
            <p className="mt-1 text-base font-semibold tabular-nums text-rose-700">
              {formatStorePrice(summary.refundsMinor, currency)}
            </p>
          </div>
          <div className="rounded-xl bg-[#F6F8F6] p-3.5">
            <p className="text-[11px] text-slate-500">Taxes collected</p>
            <p className="mt-1 text-base font-semibold tabular-nums text-slate-900">
              {formatStorePrice(summary.taxesMinor, currency)}
            </p>
          </div>
          <div className="rounded-xl bg-[#F6F8F6] p-3.5">
            <p className="text-[11px] text-slate-500">Shipping fees</p>
            <p className="mt-1 text-base font-semibold tabular-nums text-slate-900">
              {formatStorePrice(summary.shippingMinor, currency)}
            </p>
          </div>
          <div className="rounded-xl bg-[#F6F8F6] p-3.5">
            <p className="text-[11px] text-slate-500">Payment fees</p>
            <p className="mt-1 text-base font-semibold tabular-nums text-slate-900">
              {summary.paymentFeesMinor !== null
                ? formatStorePrice(summary.paymentFeesMinor, currency)
                : "Not recorded"}
            </p>
          </div>
          <div className="rounded-xl bg-[#F6F8F6] p-3.5">
            <p className="text-[11px] text-slate-500">Cost of goods (COGS)</p>
            <p className="mt-1 text-base font-semibold tabular-nums text-slate-900">
              {summary.cogsMinor !== null
                ? formatStorePrice(summary.cogsMinor, currency)
                : "No product cost data"}
            </p>
          </div>
          <div className="rounded-xl bg-[#F6F8F6] p-3.5 sm:col-span-2">
            <p className="text-[11px] text-slate-500">Estimated profit</p>
            <p className="mt-1 text-base font-semibold tabular-nums text-[#13382C]">
              {summary.estimatedProfitMinor !== null
                ? formatStorePrice(summary.estimatedProfitMinor, currency)
                : "Unavailable until cost prices are recorded on all sold items"}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Bizstorerify never labels revenue as profit when cost data is missing.
            </p>
          </div>
        </div>
      </section>

      {/* Daily Revenue Trend Chart */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Net sales trend</h2>
            <p className="text-xs text-slate-500">
              {rangeWindow.fromIso} to {rangeWindow.toIso} · {currency}
            </p>
          </div>
          <div className="flex items-center gap-4 text-[11px] text-slate-600 tabular-nums">
            <span>Product views: {analytics.funnel.productViews}</span>
            <span>Add to cart: {analytics.funnel.addToCarts}</span>
            <span>Recovered carts: {analytics.funnel.recoveredCarts}</span>
          </div>
        </div>

        {analytics.trend.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-500">
            No paid order activity in this period.
          </p>
        ) : (
          <div className="mt-4 flex h-44 items-end gap-1 overflow-x-auto pb-2" role="img" aria-label="Daily net sales bar chart">
            {analytics.trend.map((pt) => {
              const netVal = BigInt(pt.netSalesMinor);
              const pct =
                maxNet > 0n && netVal > 0n
                  ? Math.max(4, Number((netVal * 100n) / maxNet))
                  : 0;
              return (
                <div
                  key={pt.date}
                  title={`${pt.date}: ${formatStorePrice(pt.netSalesMinor, currency)} (${pt.paidOrders} paid)`}
                  className="flex min-w-[10px] flex-1 flex-col items-center justify-end gap-1"
                >
                  <div
                    className={`w-full rounded-t-md transition-all ${
                      pct > 0 ? "bg-[#13382C]" : "bg-slate-100"
                    }`}
                    style={{ height: `${pct > 0 ? pct : 3}%` }}
                  />
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Product & Category Analytics */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "best", label: `Best sellers (${analytics.bestSellers.length})` },
              { id: "lowest", label: `Lowest (${analytics.lowestPerformers.length})` },
              { id: "none", label: `No sales (${analytics.noSalesProducts.length})` },
              { id: "categories", label: `Categories (${analytics.categories.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setProductTab(t.id as typeof productTab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  productTab === t.id
                    ? "bg-[#13382C] text-white"
                    : "border border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by product category"
            value={selectedCategoryId}
            onChange={(e) => updateParams({ category: e.target.value })}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
          >
            <option value="">All categories</option>
            {analytics.allCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-4 overflow-x-auto">
          {productTab === "categories" ? (
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 pr-4 font-medium">Category</th>
                  <th className="py-2.5 pr-4 text-right font-medium">Products</th>
                  <th className="py-2.5 pr-4 text-right font-medium">Units sold</th>
                  <th className="py-2.5 pr-4 text-right font-medium">Orders</th>
                  <th className="py-2.5 text-right font-medium">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analytics.categories.map((cat) => (
                  <tr key={cat.categoryId ?? "uncat"}>
                    <td className="py-2.5 pr-4 font-medium text-slate-900">{cat.categoryName}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums text-slate-600">{cat.productCount}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{cat.unitsSold}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{cat.orderCount}</td>
                    <td className="py-2.5 text-right font-semibold tabular-nums text-slate-900">
                      {formatStorePrice(cat.revenueMinor, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : activeProducts.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              No products match this view for the selected period.
            </p>
          ) : (
            <table className="w-full min-w-[660px] text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 pr-4 font-medium">Product</th>
                  <th className="py-2.5 pr-4 font-medium">Category</th>
                  <th className="py-2.5 pr-4 text-right font-medium">Units</th>
                  <th className="py-2.5 pr-4 text-right font-medium">Orders</th>
                  <th className="py-2.5 pr-4 text-right font-medium">Revenue</th>
                  <th className="py-2.5 pr-4 text-right font-medium">Stock</th>
                  <th className="py-2.5 text-right font-medium">Turnover</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeProducts.map((p) => (
                  <tr key={p.productId}>
                    <td className="py-2.5 pr-4">
                      <p className="font-medium text-slate-900">{p.name}</p>
                      {p.sku ? <p className="text-[11px] text-slate-500">{p.sku}</p> : null}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600">{p.categoryName}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{p.unitsSold}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{p.orderCount}</td>
                    <td className="py-2.5 pr-4 text-right font-semibold tabular-nums text-slate-900">
                      {formatStorePrice(p.revenueMinor, currency)}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums text-slate-600">
                      {p.stockLevel !== null ? p.stockLevel : "—"}
                    </td>
                    <td className="py-2.5 text-right tabular-nums text-slate-600">
                      {p.inventoryTurnoverPct !== null ? `${p.inventoryTurnoverPct}%` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
