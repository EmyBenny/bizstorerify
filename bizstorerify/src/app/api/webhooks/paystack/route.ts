import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/config/env";
import { resolveMerchantPaystack } from "@/lib/payments/merchant-config";
import { verifyPaystackSignature } from "@/lib/payments/paystack";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Signed Paystack webhook endpoint.
 * Always validates HMAC-SHA512 x-paystack-signature over the exact raw request body.
 * Deduplicates events idempotently inside payment_webhook_events.
 */
export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }

  const rawBody = await req.text();
  const signature = req.headers.get("x-paystack-signature");

  let payload: {
    event?: string;
    data?: {
      id?: number | string;
      reference?: string;
      status?: string;
      amount?: number;
      fees?: number | null;
      currency?: string;
      channel?: string | null;
      paid_at?: string | null;
      transaction_reference?: string;
    };
  };

  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const eventType = String(payload.event ?? "unknown");
  const reference = String(payload.data?.reference ?? payload.data?.transaction_reference ?? "").trim();
  const eventId = String(payload.data?.id ?? "");
  const dedupeKey = crypto
    .createHash("sha256")
    .update(`paystack:${eventType}:${reference}:${eventId}`, "utf8")
    .digest("hex");

  const admin = createSupabaseAdminClient();

  // Resolve tenant via existing payment record (never trust unverified payload tenant_id)
  let tenantId: string | null = null;
  let orderId: string | null = null;
  let paymentId: string | null = null;
  let paymentStatus: string | null = null;
  let orderDiscountCode: string | null = null;
  let orderRecoveryCartId: string | null = null;
  let expectedAmountMinor = 0n;
  let expectedCurrency = "NGN";

  if (reference) {
    const { data: payment } = await admin
      .from("payments")
      .select("id, order_id, tenant_id, amount_minor, currency, status, orders(discount_code, recovery_cart_id)")
      .eq("provider_reference", reference)
      .maybeSingle();

    if (payment) {
      tenantId = String(payment.tenant_id);
      orderId = String(payment.order_id);
      paymentId = String(payment.id);
      paymentStatus = String(payment.status ?? "");
      expectedAmountMinor = BigInt(String(payment.amount_minor ?? 0));
      expectedCurrency = String(payment.currency ?? "NGN").toUpperCase();
      const ordRel = (Array.isArray(payment.orders) ? payment.orders[0] : payment.orders) as {
        discount_code?: string | null;
        recovery_cart_id?: string | null;
      } | null;
      orderDiscountCode = ordRel?.discount_code ?? null;
      orderRecoveryCartId = ordRel?.recovery_cart_id ?? null;
    }
  }

  // Pick merchant secret key (or dedicated webhook secret if subaccount/platform mode)
  let signingSecret =
    process.env.PAYSTACK_WEBHOOK_SECRET?.trim() ||
    process.env.PAYSTACK_PLATFORM_SECRET_KEY?.trim() ||
    process.env.PAYSTACK_SECRET_KEY?.trim() ||
    "";
  if (tenantId) {
    const resolved = await resolveMerchantPaystack(tenantId);
    if (resolved) {
      signingSecret = resolved.secretKeyForWebhook;
    }
  }

  const signatureValid = signingSecret
    ? verifyPaystackSignature(rawBody, signature, signingSecret)
    : false;

  if (!signatureValid) {
    await admin
      .from("payment_webhook_events")
      .insert({
        provider: "paystack",
        dedupe_key: `${dedupeKey}:invalid:${crypto.randomBytes(3).toString("hex")}`,
        event_type: eventType,
        reference: reference || null,
        tenant_id: tenantId,
        signature_valid: false,
        processing_status: "failed",
        error_summary: "Invalid x-paystack-signature",
      });
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  // Deduplicate idempotently via unique dedupe_key constraint
  const { error: insertErr } = await admin.from("payment_webhook_events").insert({
    provider: "paystack",
    dedupe_key: dedupeKey,
    event_type: eventType,
    reference: reference || null,
    tenant_id: tenantId,
    signature_valid: true,
    processing_status: "received",
  });

  if (insertErr) {
    if (insertErr.code === "23505") {
      // Already processed/received
      return NextResponse.json({ ok: true, duplicate: true });
    }
    return NextResponse.json({ error: "Could not log webhook event" }, { status: 500 });
  }

  try {
    if (eventType === "charge.success" && orderId && reference && payload.data) {
      if (payload.data.status && payload.data.status.toLowerCase() !== "success") {
        await admin
          .from("payment_webhook_events")
          .update({
            processing_status: "ignored",
            error_summary: `Ignored charge.success with status ${payload.data.status}`,
            processed_at: new Date().toISOString(),
          })
          .eq("dedupe_key", dedupeKey);
        return NextResponse.json({ ok: true, ignored: true });
      }

      const rawAmount = payload.data.amount;
      if (typeof rawAmount !== "number" || !Number.isInteger(rawAmount) || rawAmount < 0) {
        throw new Error("Invalid integer amount in webhook payload");
      }
      const amountMinor = BigInt(rawAmount);
      const currency = String(payload.data.currency ?? "NGN").toUpperCase();

      if (amountMinor !== expectedAmountMinor || currency !== expectedCurrency) {
        await admin
          .from("payment_webhook_events")
          .update({
            processing_status: "failed",
            error_summary: "Amount or currency mismatch",
            processed_at: new Date().toISOString(),
          })
          .eq("dedupe_key", dedupeKey);
        return NextResponse.json({ ok: true, mismatch: true });
      }

      const { error: commitErr } = await admin.rpc("commit_verified_order_payment", {
        p_order_id: orderId,
        p_provider_reference: reference,
        p_provider_transaction_id: eventId || null,
        p_amount_minor: rawAmount,
        p_currency: currency,
        p_fees_minor:
          typeof payload.data.fees === "number" && Number.isFinite(payload.data.fees)
            ? Math.round(payload.data.fees)
            : null,
        p_channel: payload.data.channel ?? null,
        p_paid_at: payload.data.paid_at ?? null,
        p_gateway_summary: "Verified via Paystack webhook",
      });
      if (commitErr) {
        throw commitErr;
      }
      if (tenantId) {
        await admin
          .from("discount_redemptions")
          .update({ status: "committed" })
          .eq("order_id", orderId)
          .eq("tenant_id", tenantId)
          .eq("status", "reserved");
        if (orderRecoveryCartId) {
          await admin.rpc("mark_cart_recovered", {
            p_tenant_id: tenantId,
            p_cart_id: orderRecoveryCartId,
            p_order_id: orderId,
          });
        }
      }
    } else if (eventType === "charge.failed" && orderId && paymentId) {
      if (paymentStatus !== "paid") {
        await admin.rpc("release_order_reservation", {
          p_order_id: orderId,
          p_reason: "Paystack webhook reported charge.failed",
        });
        if (tenantId && orderDiscountCode && paymentStatus !== "failed") {
          await admin.rpc("release_discount_code_usage", {
            p_tenant_id: tenantId,
            p_code: orderDiscountCode,
          });
          await admin
            .from("discount_redemptions")
            .update({ status: "released" })
            .eq("order_id", orderId)
            .eq("tenant_id", tenantId);
        }
        await admin.from("payments").update({ status: "failed" }).eq("id", paymentId).neq("status", "paid");
        await admin
          .from("orders")
          .update({ payment_status: "failed", fulfilment_status: "cancelled" })
          .eq("id", orderId)
          .neq("payment_status", "paid");
      }
    } else if (eventType === "refund.processed" || eventType === "refund.failed") {
      const refundRef = String(payload.data?.id ?? payload.data?.reference ?? "").trim();
      if (refundRef) {
        const { error: refErr } = await admin
          .from("payment_refunds")
          .update({ status: eventType === "refund.processed" ? "processed" : "failed" })
          .eq("provider_refund_ref", refundRef);
        if (refErr) {
          throw refErr;
        }
      }
    }

    await admin
      .from("payment_webhook_events")
      .update({
        processing_status: "processed",
        processed_at: new Date().toISOString(),
      })
      .eq("dedupe_key", dedupeKey);

    return NextResponse.json({ ok: true });
  } catch {
    await admin
      .from("payment_webhook_events")
      .update({
        processing_status: "failed",
        error_summary: "Webhook handler execution failed",
        processed_at: new Date().toISOString(),
      })
      .eq("dedupe_key", dedupeKey);
    return NextResponse.json({ error: "Processing error" }, { status: 500 });
  }
}
