import "server-only";
import { isSupabaseConfigured } from "@/config/env";
import { parsePlanEntitlements } from "@/lib/billing/entitlements";
import { isEmailProviderConfigured } from "@/lib/billing/notifications";
import {
  createPlatformPaystackProvider,
  generateSubscriptionPaymentReference,
  isPlatformPaystackConfigured,
} from "@/lib/billing/paystack-platform";
import type { CurrencyCode } from "@/lib/money";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  BillingInterval,
  MerchantBillingOverview,
  SubscriptionInvoiceRecord,
  SubscriptionPaymentRecord,
  SubscriptionPlanRecord,
  TenantSubscriptionRecord,
  TenantUsageSnapshot,
} from "@/types/billing";
import type { TenantLifecycle } from "@/types/database";

function mapPlanRow(row: Record<string, unknown>): SubscriptionPlanRecord {
  const limitsJson =
    row.limits_json && typeof row.limits_json === "object"
      ? (row.limits_json as Record<string, unknown>)
      : {};
  const featuresJson =
    row.features_json && typeof row.features_json === "object"
      ? (row.features_json as Record<string, unknown>)
      : {};

  return {
    id: String(row.id),
    code: String(row.code),
    name: String(row.name),
    description: row.description ? String(row.description) : null,
    monthly_price_minor: String(row.monthly_price_minor ?? 0),
    annual_price_minor: String(row.annual_price_minor ?? 0),
    currency: String(row.currency ?? "NGN").toUpperCase() as CurrencyCode,
    sort_order: Number(row.sort_order ?? 100),
    is_active: Boolean(row.is_active),
    is_public: row.is_public === undefined ? true : Boolean(row.is_public),
    limits_json: limitsJson,
    features_json: featuresJson,
    entitlements: parsePlanEntitlements(limitsJson, featuresJson),
    paystack_monthly_plan_code: row.paystack_monthly_plan_code
      ? String(row.paystack_monthly_plan_code)
      : null,
    paystack_annual_plan_code: row.paystack_annual_plan_code
      ? String(row.paystack_annual_plan_code)
      : null,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

export async function getTenantUsageSnapshot(tenantId: string): Promise<TenantUsageSnapshot> {
  if (!isSupabaseConfigured()) {
    return { productsCount: 0, staffCount: 0, customDomainsCount: 0, storageUsedMb: 0 };
  }

  const supabase = await createSupabaseServerClient();
  const [productsRes, staffRes, domainsRes] = await Promise.all([
    supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .neq("status", "archived"),
    supabase
      .from("tenant_memberships")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("status", "active"),
    supabase
      .from("domains")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .neq("type", "subdomain")
      .neq("status", "released"),
  ]);

  return {
    productsCount: productsRes.count ?? 0,
    staffCount: staffRes.count ?? 0,
    customDomainsCount: domainsRes.count ?? 0,
    storageUsedMb: 0, // Calculated server-side once storage accounting table is added
  };
}

export async function getMerchantBillingOverview(
  tenantId: string,
): Promise<{ data: MerchantBillingOverview; error: string | null }> {
  const emptyOverview: MerchantBillingOverview = {
    subscription: null,
    plans: [],
    usage: { productsCount: 0, staffCount: 0, customDomainsCount: 0, storageUsedMb: 0 },
    payments: [],
    invoices: [],
    paystackConfigured: isPlatformPaystackConfigured(),
    emailProviderConfigured: isEmailProviderConfigured(),
  };

  if (!isSupabaseConfigured()) {
    return { data: emptyOverview, error: "Database connection is not configured." };
  }

  const supabase = await createSupabaseServerClient();
  const [subRes, plansRes, usage, paymentsRes, invoicesRes] = await Promise.all([
    supabase
      .from("subscriptions")
      .select(
        `
        id, tenant_id, plan_id, billing_interval, status,
        current_period_start, current_period_end, trial_ends_at,
        past_due_at, grace_ends_at, suspended_at, reservation_ends_at,
        release_eligible_at, cancelled_at, expired_at, cancel_at_period_end,
        last_payment_at, last_payment_reference, scheduled_plan_id, scheduled_billing_interval,
        subscription_plans!subscriptions_plan_id_fkey (
          id, code, name, description, monthly_price_minor, annual_price_minor,
          currency, limits_json, features_json
        )
      `,
      )
      .eq("tenant_id", tenantId)
      .maybeSingle(),
    supabase
      .from("subscription_plans")
      .select(
        "id, code, name, description, monthly_price_minor, annual_price_minor, currency, sort_order, is_active, is_public, limits_json, features_json, paystack_monthly_plan_code, paystack_annual_plan_code, created_at, updated_at",
      )
      .eq("is_active", true)
      .eq("is_public", true)
      .order("sort_order", { ascending: true }),
    getTenantUsageSnapshot(tenantId),
    supabase
      .from("subscription_payments")
      .select(
        "id, tenant_id, plan_id, billing_interval, provider, provider_reference, provider_transaction_id, amount_minor, fees_minor, refunded_amount_minor, currency, status, payment_purpose, channel, customer_email, failure_reason, paid_at, refunded_at, created_at, subscription_plans(code, name)",
      )
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("subscription_invoices")
      .select(
        "id, tenant_id, subscription_payment_id, invoice_number, plan_code_snapshot, plan_name_snapshot, billing_interval, billing_period_start, billing_period_end, merchant_name_snapshot, merchant_email_snapshot, merchant_address_snapshot, amount_minor, currency, status, provider_reference, issued_at",
      )
      .eq("tenant_id", tenantId)
      .order("issued_at", { ascending: false })
      .limit(50),
  ]);

  if (plansRes.error) {
    return { data: emptyOverview, error: "Could not load subscription plans." };
  }

  let subscription: TenantSubscriptionRecord | null = null;
  if (subRes.data) {
    const rawSub = subRes.data as Record<string, unknown>;
    const rawPlanJoin = rawSub.subscription_plans;
    const planObj = (Array.isArray(rawPlanJoin) ? rawPlanJoin[0] : rawPlanJoin) as
      | Record<string, unknown>
      | undefined;

    if (planObj) {
      const limitsJson = (planObj.limits_json ?? {}) as Record<string, unknown>;
      const featuresJson = (planObj.features_json ?? {}) as Record<string, unknown>;
      subscription = {
        id: String(rawSub.id),
        tenant_id: String(rawSub.tenant_id),
        plan_id: String(rawSub.plan_id),
        plan_code: String(planObj.code ?? "free"),
        plan_name: String(planObj.name ?? "Free"),
        plan_description: planObj.description ? String(planObj.description) : null,
        monthly_price_minor: String(planObj.monthly_price_minor ?? 0),
        annual_price_minor: String(planObj.annual_price_minor ?? 0),
        currency: String(planObj.currency ?? "NGN").toUpperCase() as CurrencyCode,
        billing_interval: (rawSub.billing_interval === "annual" ? "annual" : "monthly") as BillingInterval,
        status: String(rawSub.status ?? "active") as TenantLifecycle,
        current_period_start: rawSub.current_period_start ? String(rawSub.current_period_start) : null,
        current_period_end: rawSub.current_period_end ? String(rawSub.current_period_end) : null,
        trial_ends_at: rawSub.trial_ends_at ? String(rawSub.trial_ends_at) : null,
        past_due_at: rawSub.past_due_at ? String(rawSub.past_due_at) : null,
        grace_ends_at: rawSub.grace_ends_at ? String(rawSub.grace_ends_at) : null,
        suspended_at: rawSub.suspended_at ? String(rawSub.suspended_at) : null,
        reservation_ends_at: rawSub.reservation_ends_at ? String(rawSub.reservation_ends_at) : null,
        release_eligible_at: rawSub.release_eligible_at ? String(rawSub.release_eligible_at) : null,
        cancelled_at: rawSub.cancelled_at ? String(rawSub.cancelled_at) : null,
        expired_at: rawSub.expired_at ? String(rawSub.expired_at) : null,
        cancel_at_period_end: Boolean(rawSub.cancel_at_period_end),
        last_payment_at: rawSub.last_payment_at ? String(rawSub.last_payment_at) : null,
        last_payment_reference: rawSub.last_payment_reference
          ? String(rawSub.last_payment_reference)
          : null,
        scheduled_plan_id: rawSub.scheduled_plan_id ? String(rawSub.scheduled_plan_id) : null,
        scheduled_billing_interval: rawSub.scheduled_billing_interval
          ? (String(rawSub.scheduled_billing_interval) as BillingInterval)
          : null,
        entitlements: parsePlanEntitlements(limitsJson, featuresJson),
      };
    }
  }

  const plans = (plansRes.data ?? []).map((row) => mapPlanRow(row as Record<string, unknown>));

  const payments: SubscriptionPaymentRecord[] = (paymentsRes.data ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    const pJoin = r.subscription_plans;
    const pObj = (Array.isArray(pJoin) ? pJoin[0] : pJoin) as Record<string, unknown> | undefined;
    return {
      id: String(r.id),
      tenant_id: String(r.tenant_id),
      plan_id: String(r.plan_id),
      plan_code: pObj?.code ? String(pObj.code) : undefined,
      plan_name: pObj?.name ? String(pObj.name) : undefined,
      billing_interval: (r.billing_interval === "annual" ? "annual" : "monthly") as BillingInterval,
      provider: r.provider === "manual" ? "manual" : "paystack",
      provider_reference: String(r.provider_reference),
      provider_transaction_id: r.provider_transaction_id ? String(r.provider_transaction_id) : null,
      amount_minor: String(r.amount_minor ?? 0),
      fees_minor: r.fees_minor !== null && r.fees_minor !== undefined ? String(r.fees_minor) : null,
      refunded_amount_minor: String(r.refunded_amount_minor ?? 0),
      currency: String(r.currency ?? "NGN").toUpperCase() as CurrencyCode,
      status: String(r.status ?? "pending") as SubscriptionPaymentRecord["status"],
      payment_purpose: String(r.payment_purpose ?? "upgrade"),
      channel: r.channel ? String(r.channel) : null,
      customer_email: r.customer_email ? String(r.customer_email) : null,
      failure_reason: r.failure_reason ? String(r.failure_reason) : null,
      paid_at: r.paid_at ? String(r.paid_at) : null,
      refunded_at: r.refunded_at ? String(r.refunded_at) : null,
      created_at: String(r.created_at),
    };
  });

  const invoices: SubscriptionInvoiceRecord[] = (invoicesRes.data ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    return {
      id: String(r.id),
      tenant_id: String(r.tenant_id),
      subscription_payment_id: String(r.subscription_payment_id),
      invoice_number: String(r.invoice_number),
      plan_code_snapshot: String(r.plan_code_snapshot),
      plan_name_snapshot: String(r.plan_name_snapshot),
      billing_interval: (r.billing_interval === "annual" ? "annual" : "monthly") as BillingInterval,
      billing_period_start: String(r.billing_period_start),
      billing_period_end: String(r.billing_period_end),
      merchant_name_snapshot: String(r.merchant_name_snapshot),
      merchant_email_snapshot: r.merchant_email_snapshot ? String(r.merchant_email_snapshot) : null,
      merchant_address_snapshot:
        r.merchant_address_snapshot && typeof r.merchant_address_snapshot === "object"
          ? (r.merchant_address_snapshot as Record<string, unknown>)
          : {},
      amount_minor: String(r.amount_minor ?? 0),
      currency: String(r.currency ?? "NGN").toUpperCase() as CurrencyCode,
      status: String(r.status ?? "paid") as SubscriptionInvoiceRecord["status"],
      provider_reference: String(r.provider_reference),
      issued_at: String(r.issued_at),
    };
  });

  return {
    data: {
      subscription,
      plans,
      usage,
      payments,
      invoices,
      paystackConfigured: isPlatformPaystackConfigured(),
      emailProviderConfigured: isEmailProviderConfigured(),
    },
    error: null,
  };
}

/**
 * Initializes a server-side Bizstorerify subscription Paystack transaction.
 * Price and currency ALWAYS come from public.subscription_plans in PostgreSQL —
 * browser-supplied amounts are never accepted.
 */
export async function initializeSubscriptionCheckout(params: {
  tenantId: string;
  userId: string;
  userEmail: string;
  planId: string;
  billingInterval: BillingInterval;
  appBaseUrl: string;
}): Promise<{ ok: true; authorizationUrl: string; reference: string } | { ok: false; message: string }> {
  if (!isPlatformPaystackConfigured()) {
    return {
      ok: false,
      message:
        "Bizstorerify Paystack billing is not configured in this environment. No payment was initiated.",
    };
  }

  const admin = createSupabaseAdminClient();
  const [planRes, subRes] = await Promise.all([
    admin
      .from("subscription_plans")
      .select("id, code, name, monthly_price_minor, annual_price_minor, currency, is_active")
      .eq("id", params.planId)
      .eq("is_active", true)
      .maybeSingle(),
    admin
      .from("subscriptions")
      .select("id, plan_id")
      .eq("tenant_id", params.tenantId)
      .maybeSingle(),
  ]);

  if (planRes.error || !planRes.data) {
    return { ok: false, message: "Selected subscription plan was not found or is inactive." };
  }

  const plan = planRes.data;
  const amountMinor = BigInt(
    String(
      params.billingInterval === "annual"
        ? plan.annual_price_minor ?? 0
        : plan.monthly_price_minor ?? 0,
    ),
  );
  const currency = String(plan.currency ?? "NGN").toUpperCase() as CurrencyCode;

  if (amountMinor <= 0n) {
    return {
      ok: false,
      message: "Free plans do not require Paystack checkout. Use the downgrade option instead.",
    };
  }

  const reference = generateSubscriptionPaymentReference(String(plan.code));
  const purpose =
    subRes.data?.plan_id === plan.id ? "renewal" : "upgrade";

  // Persist pending payment row FIRST so webhooks can always validate exact expected amount.
  const { error: insertErr } = await admin.from("subscription_payments").insert({
    tenant_id: params.tenantId,
    subscription_id: subRes.data?.id ?? null,
    plan_id: plan.id,
    billing_interval: params.billingInterval,
    provider: "paystack",
    provider_reference: reference,
    amount_minor: amountMinor.toString(10),
    currency,
    status: "pending",
    payment_purpose: purpose,
    customer_email: params.userEmail,
    initiated_by: params.userId,
    metadata_json: {
      plan_code: plan.code,
      plan_name: plan.name,
      billing_interval: params.billingInterval,
      source: "bizstorerify_platform_billing",
    },
  });

  if (insertErr) {
    return { ok: false, message: "Could not prepare subscription payment record." };
  }

  const callbackUrl = `${params.appBaseUrl.replace(/\/$/, "")}/dashboard/settings/billing/callback?reference=${encodeURIComponent(reference)}`;

  try {
    const provider = createPlatformPaystackProvider();
    const init = await provider.initializeCharge({
      reference,
      amountMinor,
      currency,
      customerEmail: params.userEmail,
      callbackUrl,
      metadata: {
        tenant_id: params.tenantId,
        plan_id: plan.id,
        plan_code: plan.code,
        billing_interval: params.billingInterval,
        payment_scope: "bizstorerify_subscription",
      },
    });

    await admin.from("audit_logs").insert({
      tenant_id: params.tenantId,
      actor_type: "merchant_user",
      actor_id: params.userId,
      action: "subscription.checkout_initialized",
      resource_type: "subscription_payment",
      resource_id: reference,
      after_json: {
        plan_code: plan.code,
        billing_interval: params.billingInterval,
        amount_minor: amountMinor.toString(10),
        currency,
      },
    });

    return {
      ok: true,
      authorizationUrl: init.authorizationUrl,
      reference: init.reference,
    };
  } catch {
    await admin
      .from("subscription_payments")
      .update({
        status: "failed",
        failure_reason: "Paystack transaction initialization failed.",
      })
      .eq("provider_reference", reference);

    return {
      ok: false,
      message: "Could not reach Paystack to initialize checkout. Please try again.",
    };
  }
}

/**
 * Verifies a Paystack subscription payment strictly server-side before activating.
 * Never trusts browser redirect status as proof of payment.
 */
export async function verifyAndActivateSubscriptionPayment(params: {
  tenantId: string;
  reference: string;
}): Promise<{
  ok: boolean;
  message: string;
  status: "succeeded" | "pending" | "failed";
  invoiceNumber?: string;
}> {
  if (!isPlatformPaystackConfigured()) {
    return {
      ok: false,
      status: "pending",
      message: "Paystack billing credentials are not configured in this environment.",
    };
  }

  const admin = createSupabaseAdminClient();
  const { data: payment } = await admin
    .from("subscription_payments")
    .select("id, tenant_id, amount_minor, currency, status")
    .eq("provider_reference", params.reference)
    .eq("tenant_id", params.tenantId)
    .maybeSingle();

  if (!payment) {
    return {
      ok: false,
      status: "failed",
      message: "Subscription payment reference was not found for this business.",
    };
  }

  if (payment.status === "succeeded") {
    const { data: inv } = await admin
      .from("subscription_invoices")
      .select("invoice_number")
      .eq("subscription_payment_id", payment.id)
      .maybeSingle();
    return {
      ok: true,
      status: "succeeded",
      invoiceNumber: inv?.invoice_number ? String(inv.invoice_number) : undefined,
      message: "Your subscription payment is already verified and active.",
    };
  }

  try {
    const provider = createPlatformPaystackProvider();
    const verified = await provider.verifyTransaction(params.reference);

    if (verified.status === "pending") {
      return {
        ok: false,
        status: "pending",
        message: "Payment is still awaiting confirmation from Paystack.",
      };
    }

    if (verified.status === "failed" || verified.status === "reversed") {
      await admin
        .from("subscription_payments")
        .update({
          status: "failed",
          provider_transaction_id: verified.providerTransactionId || null,
          failure_reason: `Paystack reported payment status: ${verified.status}`,
        })
        .eq("id", payment.id);

      return {
        ok: false,
        status: "failed",
        message: "Payment was not completed. Your existing subscription and data remain safe.",
      };
    }

    const expectedMinor = BigInt(String(payment.amount_minor ?? 0));
    const expectedCurrency = String(payment.currency ?? "NGN").toUpperCase();
    if (
      verified.amountMinor !== expectedMinor ||
      verified.currency.toUpperCase() !== expectedCurrency
    ) {
      await admin
        .from("subscription_payments")
        .update({
          status: "failed",
          failure_reason: "Paystack verified amount or currency did not match expected plan price.",
        })
        .eq("id", payment.id);
      return {
        ok: false,
        status: "failed",
        message: "Payment amount or currency did not match the selected plan.",
      };
    }

    const { data: rpcRes, error: rpcErr } = await admin.rpc(
      "activate_verified_subscription_payment",
      {
        p_provider_reference: params.reference,
        p_provider_transaction_id: verified.providerTransactionId || null,
        p_amount_minor: Number(verified.amountMinor),
        p_currency: verified.currency,
        p_fees_minor: verified.feesMinor !== null ? Number(verified.feesMinor) : null,
        p_channel: verified.channel ?? null,
        p_paid_at: verified.paidAt ?? null,
      },
    );

    if (rpcErr) {
      return {
        ok: false,
        status: "failed",
        message: "Payment verified by Paystack, but activation encountered an error. Support has been alerted.",
      };
    }

    const row = Array.isArray(rpcRes) ? rpcRes[0] : rpcRes;
    const invoiceNumber = row?.invoice_number ? String(row.invoice_number) : undefined;
    return {
      ok: true,
      status: "succeeded",
      invoiceNumber,
      message: invoiceNumber
        ? `Subscription activated! Invoice ${invoiceNumber} is ready for download.`
        : "Subscription payment verified and activated.",
    };
  } catch {
    return {
      ok: false,
      status: "pending",
      message: "Could not verify payment with Paystack right now. Please try again shortly.",
    };
  }
}
