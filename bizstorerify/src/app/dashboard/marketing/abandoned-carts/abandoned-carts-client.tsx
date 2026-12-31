"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Copy, Download, Link2, Mail } from "lucide-react";
import { formatStorePrice } from "@/components/storefront/storefront-product-grid";
import { generateCartRecoveryLinkAction } from "@/modules/marketing/actions";
import type { AbandonedCartRecord } from "@/types/phase10";

interface AbandonedCartsClientProps {
  tenantId: string;
  carts: AbandonedCartRecord[];
  emailProviderConfigured: boolean;
  canManage: boolean;
  canExport: boolean;
}

export function AbandonedCartsClient({
  tenantId,
  carts,
  emailProviderConfigured,
  canManage,
  canExport,
}: AbandonedCartsClientProps) {
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string; recoveryUrl?: string } | null>(
    null,
  );
  const [isPending, startTransition] = useTransition();

  const totalAbandoned = carts.filter(
    (c) => c.recoveryStatus === "abandoned" || c.recoveryStatus === "reminder_sent",
  ).length;
  const totalRecovered = carts.filter((c) => c.recoveryStatus === "recovered").length;

  function handleGenerate(cartId: string, sendEmail: boolean) {
    setFeedback(null);
    const fd = new FormData();
    fd.set("tenantId", tenantId);
    fd.set("cartId", cartId);
    fd.set("sendEmail", String(sendEmail));
    startTransition(async () => {
      const res = await generateCartRecoveryLinkAction(fd);
      setFeedback(res);
    });
  }

  async function copyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Ignore clipboard permission errors
    }
  }

  return (
    <div className="space-y-6">
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Open abandoned carts</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-slate-900">
            {totalAbandoned}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Verified recovered orders</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-[#13382C]">
            {totalRecovered}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Recovery email status</p>
          <p className="mt-1 text-sm font-semibold text-slate-900">
            {emailProviderConfigured ? "Provider configured" : "Manual link only (no email key)"}
          </p>
        </div>
      </section>

      {feedback ? (
        <div
          className={`rounded-xl border px-4 py-3 text-xs ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <p>{feedback.message}</p>
          {feedback.recoveryUrl ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="break-all rounded bg-white/80 px-2 py-1 font-mono text-[11px] text-slate-800">
                {feedback.recoveryUrl}
              </code>
              <button
                type="button"
                onClick={() => copyUrl(feedback.recoveryUrl!)}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2 py-1 text-[11px] font-medium text-emerald-900"
              >
                <Copy className="h-3 w-3" />
                Copy
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Detected carts</h2>
          {canExport ? (
            // eslint-disable-next-line @next/next/no-html-link-for-pages
            <a
              href="/api/exports/abandoned-carts"
              download
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3 w-3" />
              Export CSV
            </a>
          ) : null}
        </div>

        {carts.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-500">
            No abandoned or recovered carts detected yet.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-4 font-medium">Shopper</th>
                  <th className="py-2 pr-4 text-right font-medium">Items</th>
                  <th className="py-2 pr-4 text-right font-medium">Estimated value</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 pr-4 font-medium">Last activity</th>
                  <th className="py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {carts.map((cart) => (
                  <tr key={cart.id}>
                    <td className="py-2.5 pr-4 text-slate-800">
                      {cart.customerEmail ?? "Guest (no email captured)"}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{cart.itemCount}</td>
                    <td className="py-2.5 pr-4 text-right font-semibold tabular-nums text-slate-900">
                      {formatStorePrice(cart.estimatedSubtotalMinor, cart.currency)}
                    </td>
                    <td className="py-2.5 pr-4">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium capitalize text-slate-700">
                        {cart.recoveryStatus.replace("_", " ")}
                      </span>
                      {cart.recoveredOrderId && cart.recoveredOrderNumber ? (
                        <Link
                          href={`/dashboard/orders/${cart.recoveredOrderId}`}
                          className="ml-2 text-[11px] font-medium text-[#13382C] hover:underline"
                        >
                          {cart.recoveredOrderNumber}
                        </Link>
                      ) : null}
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums text-slate-600">
                      {new Date(cart.lastActivityAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 text-right">
                      {canManage && cart.recoveryStatus !== "recovered" ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleGenerate(cart.id, false)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Link2 className="h-3 w-3" />
                            Link
                          </button>
                          {cart.customerEmail ? (
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleGenerate(cart.id, true)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#13382C] px-2 py-1 text-[11px] font-medium text-white hover:bg-[#1E4B3B]"
                            >
                              <Mail className="h-3 w-3" />
                              Remind
                            </button>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">—</span>
                      )}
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
