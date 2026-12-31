"use client";

import { useActionState } from "react";
import Link from "next/link";
import { formatStorePrice } from "@/components/storefront/storefront-product-grid";
import { updateCustomerCrmAction } from "@/modules/marketing/actions";
import type { CustomerOrderHistoryItem, EnrichedCustomerRecord } from "@/types/phase10";

interface CustomerDetailClientProps {
  tenantId: string;
  customer: EnrichedCustomerRecord;
  orders: CustomerOrderHistoryItem[];
  canEdit: boolean;
}

export function CustomerDetailClient({
  tenantId,
  customer,
  orders,
  canEdit,
}: CustomerDetailClientProps) {
  const [state, action, pending] = useActionState(updateCustomerCrmAction, null);

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        {/* Metrics */}
        <section className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Total paid orders</p>
            <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-slate-900">
              {customer.orderCount}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {customer.isReturning ? "Returning customer" : "First-time / lead"}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Net spent ({customer.primaryCurrency})</p>
            <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-[#13382C]">
              {formatStorePrice(customer.totalSpentMinor, customer.primaryCurrency)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Average order value</p>
            <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-slate-900">
              {formatStorePrice(customer.averageOrderValueMinor, customer.primaryCurrency)}
            </p>
          </div>
        </section>

        {/* Purchase history */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Purchase history</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            First purchase:{" "}
            {customer.firstPurchaseAt
              ? new Date(customer.firstPurchaseAt).toLocaleDateString()
              : "—"}{" "}
            · Last purchase:{" "}
            {customer.lastPurchaseAt
              ? new Date(customer.lastPurchaseAt).toLocaleDateString()
              : "—"}
          </p>

          {orders.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">No orders recorded yet.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Order</th>
                    <th className="py-2 pr-4 font-medium">Date</th>
                    <th className="py-2 pr-4 font-medium">Payment</th>
                    <th className="py-2 pr-4 font-medium">Coupon</th>
                    <th className="py-2 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td className="py-2.5 pr-4">
                        <Link
                          href={`/dashboard/orders/${o.id}`}
                          className="font-medium text-[#13382C] hover:underline"
                        >
                          {o.orderNumber}
                        </Link>
                      </td>
                      <td className="py-2.5 pr-4 tabular-nums text-slate-600">
                        {new Date(o.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-2.5 pr-4 capitalize text-slate-700">
                        {o.paymentStatus.replace("_", " ")}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-600">
                        {o.discountCode ?? "—"}
                      </td>
                      <td className="py-2.5 text-right font-semibold tabular-nums text-slate-900">
                        {formatStorePrice(o.totalMinor, o.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* CRM Form */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">Profile notes, tags &amp; consent</h2>
        <p className="mt-1 text-xs text-slate-500">
          Phone: {customer.phone ?? "Not provided"}
        </p>

        <form action={action} className="mt-4 space-y-4">
          <input type="hidden" name="tenantId" value={tenantId} />
          <input type="hidden" name="customerId" value={customer.id} />

          <label className="block text-xs font-medium text-slate-700">
            Tags (comma-separated)
            <input
              type="text"
              name="tagsCsv"
              disabled={!canEdit}
              defaultValue={customer.tags.join(", ")}
              placeholder="vip, wholesale, lagos"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
            />
          </label>

          <label className="block text-xs font-medium text-slate-700">
            Internal notes
            <textarea
              name="notes"
              rows={5}
              disabled={!canEdit}
              defaultValue={customer.notes ?? ""}
              placeholder="Preferences, follow-up notes, delivery hints..."
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
            />
          </label>

          <div className="space-y-2 rounded-xl bg-[#F6F8F6] p-3 text-xs">
            <label className="flex items-center gap-2 text-slate-700">
              <input
                type="checkbox"
                name="marketingOptIn"
                disabled={!canEdit}
                defaultChecked={customer.marketingOptIn}
                className="h-4 w-4 rounded border-slate-300 text-[#13382C]"
              />
              Email marketing opt-in
            </label>
            <label className="flex items-center gap-2 text-slate-700">
              <input
                type="checkbox"
                name="whatsappOptIn"
                disabled={!canEdit}
                defaultChecked={customer.whatsappOptIn}
                className="h-4 w-4 rounded border-slate-300 text-[#13382C]"
              />
              WhatsApp Business opt-in
            </label>
            {customer.marketingUnsubscribedAt ? (
              <p className="text-[11px] text-amber-800">
                Unsubscribed on {new Date(customer.marketingUnsubscribedAt).toLocaleDateString()}
              </p>
            ) : null}
          </div>

          {state ? (
            <p className={`text-xs ${state.ok ? "text-emerald-700" : "text-rose-700"}`}>
              {state.message}
            </p>
          ) : null}

          {canEdit ? (
            <button
              type="submit"
              disabled={pending}
              className="w-full rounded-xl bg-[#13382C] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#1E4B3B] disabled:opacity-60"
            >
              {pending ? "Saving..." : "Save customer profile"}
            </button>
          ) : null}
        </form>
      </section>
    </div>
  );
}
