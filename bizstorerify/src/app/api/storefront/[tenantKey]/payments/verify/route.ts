import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/config/env";
import { sendOrderNotificationEmail } from "@/lib/email/transactional";
import { resolveMerchantPaystack } from "@/lib/payments/merchant-config";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { resolveStorefrontTenantByKey } from "@/modules/commerce/service";

const verifySchema = z.object({
  reference: z.string().trim().min(5).max(160),
});

function getClientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw).trim().toLowerCase();
  } catch {
    return "";
  }
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ tenantKey: string }> },
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Store backend is not configured." }, { status: 503 });
  }

  const rl = await checkRateLimit("pay_verify", getClientIp(req), 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many verification requests." }, { status: 429 });
  }

  const { tenantKey } = await context.params;
  const tenant = await resolveStorefrontTenantByKey(safeDecode(tenantKey));
  if (!tenant) {
    return NextResponse.json({ error: "Store not found." }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Missing payment reference." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: payment } = await admin
    .from("payments")
    .select(
      "id, order_id, tenant_id, amount_minor, currency, status, orders(order_number, customer_email, customer_first_name, discount_code, payment_status, recovery_cart_id)",
    )
    .eq("provider_reference", parsed.data.reference)
    .eq("tenant_id", tenant.tenantId)
    .maybeSingle();

  if (!payment) {
    return NextResponse.json({ error: "Payment record not found." }, { status: 404 });
  }

  const ord = (Array.isArray(payment.orders) ? payment.orders[0] : payment.orders) as {
    order_number?: string;
    customer_email?: string;
    customer_first_name?: string;
    discount_code?: string | null;
    payment_status?: string;
    recovery_cart_id?: string | null;
  } | null;

  if (payment.status === "paid" || ord?.payment_status === "paid") {
    return NextResponse.json({
      verified: true,
      alreadyPaid: true,
      orderNumber: ord?.order_number ?? null,
      status: "paid",
    });
  }

  const paystack = await resolveMerchantPaystack(tenant.tenantId);
  if (!paystack) {
    return NextResponse.json(
      { error: "Online payment is not yet configured for this store." },
      { status: 503 },
    );
  }

  let verified;
  try {
    verified = await paystack.provider.verifyTransaction(parsed.data.reference);
  } catch {
    return NextResponse.json({ error: "Could not verify payment with Paystack." }, { status: 502 });
  }

  if (verified.status === "failed" || verified.status === "reversed") {
    await admin.rpc("release_order_reservation", {
      p_order_id: payment.order_id,
      p_reason: `Paystack reported ${verified.status}`,
    });
    if (ord?.discount_code && payment.status !== "failed") {
      await admin.rpc("release_discount_code_usage", {
        p_tenant_id: tenant.tenantId,
        p_code: ord.discount_code,
      });
      await admin
        .from("discount_redemptions")
        .update({ status: "released" })
        .eq("order_id", payment.order_id)
        .eq("tenant_id", tenant.tenantId);
    }
    await admin.from("payments").update({ status: "failed" }).eq("id", payment.id).neq("status", "paid");
    await admin
      .from("orders")
      .update({ payment_status: "failed", fulfilment_status: "cancelled" })
      .eq("id", payment.order_id)
      .neq("payment_status", "paid");

    return NextResponse.json({
      verified: false,
      status: "failed",
      orderNumber: ord?.order_number ?? null,
    });
  }

  if (verified.status !== "succeeded") {
    return NextResponse.json({
      verified: false,
      status: "pending",
      orderNumber: ord?.order_number ?? null,
    });
  }

  if (
    verified.amountMinor !== BigInt(String(payment.amount_minor)) ||
    verified.currency.toUpperCase() !== String(payment.currency).toUpperCase()
  ) {
    return NextResponse.json(
      { error: "Payment amount or currency did not match this order." },
      { status: 409 },
    );
  }

  const { data: committed, error: commitErr } = await admin.rpc("commit_verified_order_payment", {
    p_order_id: payment.order_id,
    p_provider_reference: parsed.data.reference,
    p_provider_transaction_id: verified.providerTransactionId,
    p_amount_minor: Number(verified.amountMinor),
    p_currency: verified.currency,
    p_fees_minor: verified.feesMinor !== null ? Number(verified.feesMinor) : null,
    p_channel: verified.channel,
    p_paid_at: verified.paidAt,
    p_gateway_summary: "Verified via callback confirmation",
  });

  if (commitErr) {
    return NextResponse.json({ error: "Could not finalize order payment." }, { status: 500 });
  }

  await admin
    .from("discount_redemptions")
    .update({ status: "committed" })
    .eq("order_id", payment.order_id)
    .eq("tenant_id", tenant.tenantId)
    .eq("status", "reserved");

  if (ord?.recovery_cart_id) {
    await admin.rpc("mark_cart_recovered", {
      p_tenant_id: tenant.tenantId,
      p_cart_id: ord.recovery_cart_id,
      p_order_id: payment.order_id,
    });
  }

  const row = Array.isArray(committed) ? committed[0] : committed;
  let emailSent = false;
  if (!row?.already_paid && ord?.customer_email && ord?.order_number) {
    const safeFirst = escapeHtml(ord.customer_first_name ?? "there");
    const safeOrder = escapeHtml(ord.order_number);
    const safeStore = escapeHtml(tenant.storeName);
    const emailRes = await sendOrderNotificationEmail({
      to: ord.customer_email,
      subject: `Order confirmed: ${ord.order_number} (${tenant.storeName})`,
      text: `Hi ${ord.customer_first_name ?? "there"}, your payment for order ${ord.order_number} at ${tenant.storeName} has been confirmed.`,
      html: `<p>Hi ${safeFirst},</p><p>Your payment for order <strong>${safeOrder}</strong> at ${safeStore} has been confirmed.</p>`,
    });
    emailSent = emailRes.sent;
  }

  return NextResponse.json({
    verified: true,
    alreadyPaid: Boolean(row?.already_paid),
    orderNumber: String(row?.order_number ?? ord?.order_number ?? ""),
    status: "paid",
    emailSent,
  });
}
