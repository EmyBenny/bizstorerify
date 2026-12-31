import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/config/env";
import { sendSubscriptionNotification } from "@/lib/billing/notifications";
import { verifyPlatformPaystackWebhookSignature } from "@/lib/billing/paystack-platform";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Dedicated Bizstorerify PLATFORM Paystack webhook endpoint.
 * Completely separate from merchant store checkout webhooks (/api/webhooks/paystack).
 * Validates HMAC-SHA512 x-paystack-signature over the exact raw request body.
 * Deduplicates idempotently via payment_webhook_events.dedupe_key.
 */
export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }

  const rawBody = await req.text();
  const signature = req.headers.get("x-paystack-signature");

  const signatureValid = verifyPlatformPaystackWebhookSignature(rawBody, signature);
  if (!signatureValid) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  let payload: {
    event?: string;
    data?: {
      id?: number | string;
      reference?: string;
      amount?: number;
      fees?: number | null;
      currency?: string;
      channel?: string | null;
      paid_at?: string | null;
      gateway_response?: string | null;
    };
  };

  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const eventType = String(payload.event ?? "unknown");
  const reference = String(payload.data?.reference ?? "").trim();
  const eventId = String(payload.data?.id ?? "");
  const dedupeKey = crypto
    .createHash("sha256")
    .update(`paystack-platform:${eventType}:${reference}:${eventId}`, "utf8")
    .digest("hex");

  const admin = createSupabaseAdminClient();

  // Resolve subscription payment strictly from DB (never trust payload tenant_id)
  const paymentLookup = reference
    ? await admin
        .from("subscription_payments")
        .select("id, tenant_id, amount_minor, currency, status")
        .eq("provider_reference", reference)
        .maybeSingle()
    : { data: null };

  const payment = paymentLookup.data;

  // Idempotent event insert
  const { error: insertErr } = await admin.from("payment_webhook_events").insert({
    provider: "paystack-platform",
    dedupe_key: dedupeKey,
    event_type: eventType,
    reference: reference || null,
    tenant_id: payment?.tenant_id ?? null,
    signature_valid: true,
    processing_status: "received",
  });

  if (insertErr) {
    if (insertErr.code === "23505") {
      return NextResponse.json({ ok: true, duplicate: true });
    }
    return NextResponse.json({ error: "Could not log webhook event" }, { status: 500 });
  }

  try {
    if (eventType === "charge.success" && payment && payload.data) {
      const amountMinor = BigInt(Math.round(Number(payload.data.amount ?? 0)));
      const currency = String(payload.data.currency ?? "NGN").toUpperCase();
      const expectedMinor = BigInt(String(payment.amount_minor ?? 0));
      const expectedCurrency = String(payment.currency ?? "NGN").toUpperCase();

      if (amountMinor !== expectedMinor || currency !== expectedCurrency) {
        await admin
          .from("payment_webhook_events")
          .update({
            processing_status: "failed",
            error_summary: "Amount or currency mismatch against persisted plan record",
            processed_at: new Date().toISOString(),
          })
          .eq("dedupe_key", dedupeKey);
        return NextResponse.json({ ok: true, mismatch: true });
      }

      const { error: rpcErr } = await admin.rpc("activate_verified_subscription_payment", {
        p_provider_reference: reference,
        p_provider_transaction_id: eventId || null,
        p_amount_minor: Number(amountMinor),
        p_currency: currency,
        p_fees_minor:
          payload.data.fees !== null && payload.data.fees !== undefined
            ? Math.round(Number(payload.data.fees))
            : null,
        p_channel: payload.data.channel ?? null,
        p_paid_at: payload.data.paid_at ?? null,
      });

      if (rpcErr) {
        throw rpcErr;
      }
    } else if (eventType === "charge.failed" && payment) {
      await admin
        .from("subscription_payments")
        .update({
          status: "failed",
          provider_transaction_id: eventId || null,
          failure_reason:
            String(payload.data?.gateway_response ?? "Paystack reported charge.failed").slice(0, 240),
        })
        .eq("id", payment.id)
        .neq("status", "succeeded");

      const { data: tenant } = await admin
        .from("tenants")
        .select("owner_user_id, support_email")
        .eq("id", payment.tenant_id)
        .maybeSingle();

      if (tenant?.owner_user_id) {
        await sendSubscriptionNotification({
          tenantId: String(payment.tenant_id),
          recipientUserId: String(tenant.owner_user_id),
          recipientEmail: tenant.support_email ? String(tenant.support_email) : null,
          eventType: "subscription.payment_failed",
          title: "Subscription payment failed",
          body: `Your subscription payment (${reference}) could not be completed. Please retry from Billing settings to keep your store active.`,
          actionUrl: "/dashboard/settings/billing",
        });
      }
    } else if (eventType === "refund.processed" && payment) {
      const refundedAmount = BigInt(Math.round(Number(payload.data?.amount ?? payment.amount_minor)));
      await admin
        .from("subscription_payments")
        .update({
          status: "refunded",
          refunded_amount_minor: refundedAmount.toString(10),
          refunded_at: new Date().toISOString(),
        })
        .eq("id", payment.id);

      await admin
        .from("subscription_invoices")
        .update({ status: "refunded" })
        .eq("subscription_payment_id", payment.id);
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
        error_summary: "Platform subscription webhook execution error",
        processed_at: new Date().toISOString(),
      })
      .eq("dedupe_key", dedupeKey);
    return NextResponse.json({ error: "Processing error" }, { status: 500 });
  }
}
