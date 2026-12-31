"use client";

import { useActionState, useState, useTransition } from "react";
import { Download, Trash2 } from "lucide-react";
import { formatStorePrice } from "@/components/storefront/storefront-product-grid";
import {
  deleteUnusedCouponAction,
  saveExtendedCouponAction,
  toggleCouponActiveAction,
} from "@/modules/marketing/actions";
import type { ExtendedCouponRecord } from "@/types/phase10";

interface CouponsClientProps {
  tenantId: string;
  baseCurrency: string;
  coupons: ExtendedCouponRecord[];
  products: Array<{ id: string; name: string }>;
  categories: Array<{ id: string; name: string }>;
  canManage: boolean;
  canExport: boolean;
}

export function CouponsClient({
  tenantId,
  baseCurrency,
  coupons,
  products,
  categories,
  canManage,
  canExport,
}: CouponsClientProps) {
  const [state, action, pending] = useActionState(saveExtendedCouponAction, null);
  const [discountType, setDiscountType] = useState<"percentage" | "fixed">("percentage");
  const [appliesTo, setAppliesTo] = useState<"all" | "products" | "categories">("all");
  const [feedback, setFeedback] = useState<{ ok: boolean; message?: string } | null>(null);
  const [isMutating, startMutating] = useTransition();

  function handleToggle(id: string, nextActive: boolean) {
    setFeedback(null);
    const fd = new FormData();
    fd.set("tenantId", tenantId);
    fd.set("id", id);
    fd.set("nextActive", String(nextActive));
    startMutating(async () => {
      const res = await toggleCouponActiveAction(fd);
      setFeedback({ ok: res.ok, message: res.message ?? (res.ok ? "Updated." : "Failed.") });
    });
  }

  function handleDelete(id: string) {
    setFeedback(null);
    const fd = new FormData();
    fd.set("tenantId", tenantId);
    fd.set("id", id);
    startMutating(async () => {
      const res = await deleteUnusedCouponAction(fd);
      setFeedback({ ok: res.ok, message: res.message ?? (res.ok ? "Deleted." : "Failed.") });
    });
  }

  return (
    <div className="space-y-6">
      {canManage ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Create coupon</h2>
          <form action={action} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input type="hidden" name="tenantId" value={tenantId} />
            <input type="hidden" name="currency" value={baseCurrency} />

            <label className="text-xs font-medium text-slate-700">
              Code
              <input
                type="text"
                name="code"
                required
                placeholder="WELCOME10"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono uppercase"
              />
            </label>

            <label className="text-xs font-medium text-slate-700">
              Type
              <select
                name="discountType"
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as "percentage" | "fixed")}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed amount ({baseCurrency})</option>
              </select>
            </label>

            <label className="text-xs font-medium text-slate-700">
              Value {discountType === "percentage" ? "(%)" : `(${baseCurrency})`}
              <input
                type="text"
                name="valueInput"
                required
                placeholder={discountType === "percentage" ? "10" : "2500"}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>

            <label className="text-xs font-medium text-slate-700">
              Min order ({baseCurrency})
              <input
                type="text"
                name="minPurchaseMajor"
                defaultValue="0"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>

            <label className="text-xs font-medium text-slate-700">
              Max discount cap ({baseCurrency}, optional)
              <input
                type="text"
                name="maxDiscountMajor"
                placeholder="5000"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>

            <label className="text-xs font-medium text-slate-700">
              Total usage limit (optional)
              <input
                type="number"
                name="maxUses"
                min={1}
                placeholder="100"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>

            <label className="text-xs font-medium text-slate-700">
              Per-customer limit (optional)
              <input
                type="number"
                name="perCustomerLimit"
                min={1}
                placeholder="1"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>

            <label className="text-xs font-medium text-slate-700">
              Applies to
              <select
                name="appliesTo"
                value={appliesTo}
                onChange={(e) => setAppliesTo(e.target.value as typeof appliesTo)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="all">All products</option>
                <option value="products">Specific products</option>
                <option value="categories">Specific categories</option>
              </select>
            </label>

            {appliesTo === "products" ? (
              <div className="rounded-xl border border-slate-200 bg-[#F6F8F6] p-3 sm:col-span-2 lg:col-span-4">
                <p className="mb-2 text-xs font-medium text-slate-700">Select eligible products</p>
                <div className="grid max-h-36 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
                  {products.map((p) => (
                    <label key={p.id} className="flex items-center gap-2 text-xs text-slate-700">
                      <input type="checkbox" name="applicableProductIds" value={p.id} />
                      <span className="truncate">{p.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            ) : null}

            {appliesTo === "categories" ? (
              <div className="rounded-xl border border-slate-200 bg-[#F6F8F6] p-3 sm:col-span-2 lg:col-span-4">
                <p className="mb-2 text-xs font-medium text-slate-700">Select eligible categories</p>
                <div className="grid max-h-32 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
                  {categories.map((c) => (
                    <label key={c.id} className="flex items-center gap-2 text-xs text-slate-700">
                      <input type="checkbox" name="applicableCategoryIds" value={c.id} />
                      <span className="truncate">{c.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            ) : null}

            <label className="text-xs font-medium text-slate-700">
              Start date (optional)
              <input
                type="datetime-local"
                name="startsAt"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>

            <label className="text-xs font-medium text-slate-700">
              Expiry date (optional)
              <input
                type="datetime-local"
                name="expiresAt"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>

            <label className="text-xs font-medium text-slate-700 sm:col-span-2">
              Internal description (optional)
              <input
                type="text"
                name="description"
                placeholder="First-time buyer welcome discount"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>

            <div className="flex flex-wrap items-center gap-5 sm:col-span-2 lg:col-span-4">
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input type="checkbox" name="isActive" defaultChecked className="h-4 w-4 rounded" />
                Active immediately
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input type="checkbox" name="allowStacking" className="h-4 w-4 rounded" />
                Allow stacking
              </label>
            </div>

            {state ? (
              <p className={`text-xs sm:col-span-2 lg:col-span-4 ${state.ok ? "text-emerald-700" : "text-rose-700"}`}>
                {state.message}
              </p>
            ) : null}

            <div className="sm:col-span-2 lg:col-span-4">
              <button
                type="submit"
                disabled={pending}
                className="rounded-xl bg-[#13382C] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#1E4B3B] disabled:opacity-60"
              >
                {pending ? "Saving..." : "Save coupon"}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Active &amp; past coupons</h2>
          {canExport ? (
            // eslint-disable-next-line @next/next/no-html-link-for-pages
            <a
              href="/api/exports/coupons"
              download
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3 w-3" />
              Export CSV
            </a>
          ) : null}
        </div>

        {feedback ? (
          <p className={`mt-2 text-xs ${feedback.ok ? "text-emerald-700" : "text-rose-700"}`}>
            {feedback.message}
          </p>
        ) : null}

        {coupons.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">No coupons created yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-4 font-medium">Code</th>
                  <th className="py-2 pr-4 font-medium">Offer</th>
                  <th className="py-2 pr-4 font-medium">Scope &amp; Limits</th>
                  <th className="py-2 pr-4 text-right font-medium">Uses</th>
                  <th className="py-2 pr-4 text-right font-medium">Discount given</th>
                  <th className="py-2 pr-4 text-right font-medium">Attributed revenue</th>
                  <th className="py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {coupons.map((c) => {
                  const valueLabel =
                    c.discountType === "percentage"
                      ? `${Number(c.valueAmount) / 100}% off`
                      : formatStorePrice(c.valueAmount, c.currency);
                  return (
                    <tr key={c.id}>
                      <td className="py-2.5 pr-4">
                        <p className="font-mono font-semibold text-slate-900">{c.code}</p>
                        <p className="text-[11px] text-slate-500">
                          {c.isActive ? "Active" : "Inactive"}
                          {c.expiresAt ? ` · Exp ${new Date(c.expiresAt).toLocaleDateString()}` : ""}
                        </p>
                      </td>
                      <td className="py-2.5 pr-4 text-slate-800">
                        <p>{valueLabel}</p>
                        {c.maxDiscountMinor ? (
                          <p className="text-[11px] text-slate-500">
                            Cap: {formatStorePrice(c.maxDiscountMinor, c.currency)}
                          </p>
                        ) : null}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-600 capitalize">
                        {c.appliesTo}
                        {c.perCustomerLimit ? ` · ${c.perCustomerLimit}/customer` : ""}
                      </td>
                      <td className="py-2.5 pr-4 text-right tabular-nums">
                        {c.usedCount}
                        {c.maxUses !== null ? ` / ${c.maxUses}` : ""}
                      </td>
                      <td className="py-2.5 pr-4 text-right tabular-nums text-slate-700">
                        {formatStorePrice(c.totalDiscountGivenMinor, c.currency)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-semibold tabular-nums text-[#13382C]">
                        {formatStorePrice(c.attributedRevenueMinor, c.currency)}
                      </td>
                      <td className="py-2.5 text-right">
                        {canManage ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => handleToggle(c.id, !c.isActive)}
                              className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                            >
                              {c.isActive ? "Pause" : "Activate"}
                            </button>
                            {c.usedCount === 0 ? (
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() => handleDelete(c.id)}
                                aria-label={`Delete coupon ${c.code}`}
                                className="rounded-lg border border-rose-200 p-1 text-rose-700 hover:bg-rose-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            ) : null}
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
