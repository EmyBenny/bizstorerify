"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { verifySubscriptionPaymentAction } from "@/modules/billing/actions";

export function BillingCallbackClient({
  tenantId,
  reference,
}: {
  tenantId: string;
  reference: string;
}) {
  const [state, setState] = useState<"checking" | "ok" | "error">("checking");
  const [message, setMessage] = useState("Confirming transaction status with Paystack...");

  useEffect(() => {
    let active = true;
    const fd = new FormData();
    fd.set("tenantId", tenantId);
    fd.set("reference", reference);

    verifySubscriptionPaymentAction(fd)
      .then((res) => {
        if (!active) return;
        setState(res.ok ? "ok" : "error");
        setMessage(res.message);
      })
      .catch(() => {
        if (!active) return;
        setState("error");
        setMessage("Could not verify payment right now. Please check Billing settings shortly.");
      });

    return () => {
      active = false;
    };
  }, [tenantId, reference]);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
      {state === "checking" ? (
        <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#13382C]" />
      ) : state === "ok" ? (
        <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600" />
      ) : (
        <XCircle className="mx-auto h-8 w-8 text-rose-600" />
      )}
      <p className="mt-3 text-sm font-medium text-[#10241D]">{message}</p>
      <p className="mt-1 font-mono text-[11px] text-slate-400">Ref: {reference}</p>
      <div className="mt-5">
        <Link
          href="/dashboard/settings/billing"
          className="inline-flex h-9 items-center justify-center rounded-lg bg-[#13382C] px-4 text-xs font-medium text-white hover:bg-[#1b4b3b]"
        >
          Back to Billing &amp; Invoices
        </Link>
      </div>
    </div>
  );
}
