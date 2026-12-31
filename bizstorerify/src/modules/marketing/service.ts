import "server-only";
import { isSupabaseConfigured } from "@/config/env";
import { isCartAbandoned } from "@/lib/analytics/calculations";
import { isMarketingEmailConfigured } from "@/lib/marketing/email";
import { isEncryptionConfigured } from "@/lib/security/envelope";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  AbandonedCartRecord,
  CartRecoveryStatus,
  ExtendedCouponRecord,
  MarketingCampaignRecord,
  MarketingSettingsView,
} from "@/types/phase10";

export async function getTenantMarketingSettings(
  tenantId: string,
): Promise<{ data: MarketingSettingsView; error: string | null }> {
  const emailProviderConfigured = isMarketingEmailConfigured();
  const encryptionConfigured = isEncryptionConfigured();

  const defaults: MarketingSettingsView = {
    tenantId,
    abandonmentThresholdMinutes: 60,
    highValueThresholdMinor: "10000000",
    inactiveDaysThreshold: 60,
    frequentBuyerMinOrders: 3,
    emailSenderName: null,
    emailReplyTo: null,
    emailProviderConfigured,
    whatsappEnabled: false,
    whatsappPhoneNumberId: null,
    whatsappBusinessAccountId: null,
    whatsappTemplateName: null,
    whatsappHasAccessToken: false,
    whatsappConfigured: false,
    whatsappLastVerifiedAt: null,
    encryptionConfigured,
  };

  if (!isSupabaseConfigured()) return { data: defaults, error: null };

  const supabase = await createSupabaseServerClient();
  // Select only non-secret columns — NEVER select encrypted_whatsapp_token directly for browser views
  const { data, error } = await supabase
    .from("marketing_settings")
    .select(
      "tenant_id, abandonment_threshold_minutes, high_value_threshold_minor, inactive_days_threshold, frequent_buyer_min_orders, email_sender_name, email_reply_to, whatsapp_enabled, whatsapp_phone_number_id, whatsapp_business_account_id, whatsapp_template_name, whatsapp_key_version, whatsapp_last_verified_at",
    )
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (error) {
    return { data: defaults, error: "Could not load marketing settings." };
  }
  if (!data) return { data: defaults, error: null };

  const hasToken = Boolean(data.whatsapp_key_version);
  const enabled = Boolean(data.whatsapp_enabled);
  const phoneId = data.whatsapp_phone_number_id ? String(data.whatsapp_phone_number_id) : null;

  return {
    data: {
      tenantId,
      abandonmentThresholdMinutes: Number(data.abandonment_threshold_minutes ?? 60),
      highValueThresholdMinor: String(data.high_value_threshold_minor ?? "10000000"),
      inactiveDaysThreshold: Number(data.inactive_days_threshold ?? 60),
      frequentBuyerMinOrders: Number(data.frequent_buyer_min_orders ?? 3),
      emailSenderName: data.email_sender_name ? String(data.email_sender_name) : null,
      emailReplyTo: data.email_reply_to ? String(data.email_reply_to) : null,
      emailProviderConfigured,
      whatsappEnabled: enabled,
      whatsappPhoneNumberId: phoneId,
      whatsappBusinessAccountId: data.whatsapp_business_account_id
        ? String(data.whatsapp_business_account_id)
        : null,
      whatsappTemplateName: data.whatsapp_template_name ? String(data.whatsapp_template_name) : null,
      whatsappHasAccessToken: hasToken,
      whatsappConfigured: Boolean(enabled && phoneId && hasToken),
      whatsappLastVerifiedAt: data.whatsapp_last_verified_at
        ? String(data.whatsapp_last_verified_at)
        : null,
      encryptionConfigured,
    },
    error: null,
  };
}

export async function getTenantExtendedCoupons(
  tenantId: string,
): Promise<{ data: ExtendedCouponRecord[]; error: string | null }> {
  if (!isSupabaseConfigured()) return { data: [], error: null };

  const supabase = await createSupabaseServerClient();
  const [couponsRes, ordersRes] = await Promise.all([
    supabase
      .from("discount_codes")
      .select(
        "id, tenant_id, code, description, discount_type, value_amount, currency, min_purchase_minor, max_discount_minor, max_uses, per_customer_limit, used_count, applies_to, applicable_product_ids, applicable_category_ids, allow_stacking, starts_at, expires_at, is_active",
      )
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(300),
    supabase
      .from("orders")
      .select("discount_code, discount_minor, total_minor, refunded_minor, payment_status")
      .eq("tenant_id", tenantId)
      .not("discount_code", "is", null)
      .in("payment_status", ["paid", "partially_refunded", "refunded"])
      .limit(5000),
  ]);

  if (couponsRes.error) {
    return { data: [], error: "Could not load coupons." };
  }

  const stats = new Map<string, { orders: number; discount: bigint; revenue: bigint }>();
  for (const o of ordersRes.data ?? []) {
    const code = String(o.discount_code ?? "").trim().toUpperCase();
    if (!code) continue;
    const s = stats.get(code) ?? { orders: 0, discount: 0n, revenue: 0n };
    s.orders += 1;
    s.discount += BigInt(String(o.discount_minor ?? 0));
    const net = BigInt(String(o.total_minor ?? 0)) - BigInt(String(o.refunded_minor ?? 0));
    s.revenue += net > 0n ? net : 0n;
    stats.set(code, s);
  }

  const rows: ExtendedCouponRecord[] = (couponsRes.data ?? []).map((c) => {
    const code = String(c.code).toUpperCase();
    const s = stats.get(code);
    return {
      id: String(c.id),
      tenantId: String(c.tenant_id),
      code,
      description: c.description ? String(c.description) : null,
      discountType: c.discount_type === "fixed" ? "fixed" : "percentage",
      valueAmount: String(c.value_amount ?? 0),
      currency: String(c.currency ?? "NGN").toUpperCase(),
      minPurchaseMinor: String(c.min_purchase_minor ?? 0),
      maxDiscountMinor:
        c.max_discount_minor !== null && c.max_discount_minor !== undefined
          ? String(c.max_discount_minor)
          : null,
      maxUses: c.max_uses !== null && c.max_uses !== undefined ? Number(c.max_uses) : null,
      perCustomerLimit:
        c.per_customer_limit !== null && c.per_customer_limit !== undefined
          ? Number(c.per_customer_limit)
          : null,
      usedCount: Number(c.used_count ?? 0),
      appliesTo:
        c.applies_to === "products" || c.applies_to === "categories" ? c.applies_to : "all",
      applicableProductIds: Array.isArray(c.applicable_product_ids)
        ? c.applicable_product_ids.map(String)
        : [],
      applicableCategoryIds: Array.isArray(c.applicable_category_ids)
        ? c.applicable_category_ids.map(String)
        : [],
      allowStacking: Boolean(c.allow_stacking),
      startsAt: c.starts_at ? String(c.starts_at) : null,
      expiresAt: c.expires_at ? String(c.expires_at) : null,
      isActive: Boolean(c.is_active),
      redemptionOrdersCount: s?.orders ?? 0,
      totalDiscountGivenMinor: (s?.discount ?? 0n).toString(10),
      attributedRevenueMinor: (s?.revenue ?? 0n).toString(10),
    };
  });

  return { data: rows, error: null };
}

export async function getTenantAbandonedCarts(
  tenantId: string,
  baseCurrency: string,
): Promise<{ data: AbandonedCartRecord[]; thresholdMinutes: number; error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { data: [], thresholdMinutes: 60, error: null };
  }

  const supabase = await createSupabaseServerClient();
  const [settingsRes, cartsRes] = await Promise.all([
    supabase
      .from("marketing_settings")
      .select("abandonment_threshold_minutes")
      .eq("tenant_id", tenantId)
      .maybeSingle(),
    supabase
      .from("carts")
      .select(
        `
        id, customer_email, currency, recovery_status, recovery_token_hash,
        abandoned_at, reminder_sent_at, recovered_at, recovered_order_id,
        last_activity_at, updated_at,
        cart_items ( quantity, products ( price_minor, sale_price_minor ) ),
        orders:recovered_order_id ( order_number )
      `,
      )
      .eq("tenant_id", tenantId)
      .order("last_activity_at", { ascending: false })
      .limit(200),
  ]);

  const thresholdMinutes = Math.max(15, Number(settingsRes.data?.abandonment_threshold_minutes ?? 60));
  if (cartsRes.error) {
    return { data: [], thresholdMinutes, error: "Could not load carts." };
  }

  const now = new Date();
  const records: AbandonedCartRecord[] = [];

  for (const row of cartsRes.data ?? []) {
    const items = Array.isArray(row.cart_items) ? row.cart_items : [];
    let itemCount = 0;
    let estimatedSubtotal = 0n;

    for (const item of items) {
      const qty = Math.max(0, Number((item as Record<string, unknown>).quantity ?? 0));
      itemCount += qty;
      const prodRaw = (item as Record<string, unknown>).products;
      const prod = (Array.isArray(prodRaw) ? prodRaw[0] : prodRaw) as
        | Record<string, unknown>
        | undefined;
      if (prod) {
        const regular = BigInt(String(prod.price_minor ?? 0));
        const sale =
          prod.sale_price_minor !== null && prod.sale_price_minor !== undefined
            ? BigInt(String(prod.sale_price_minor))
            : null;
        const unit = sale !== null && sale < regular ? sale : regular;
        estimatedSubtotal += unit * BigInt(qty);
      }
    }

    const rawStatus = String(row.recovery_status ?? "active") as CartRecoveryStatus;
    const lastActivity = String(row.last_activity_at ?? row.updated_at ?? "");
    const qualifyingAbandoned = isCartAbandoned({
      lastActivityAt: lastActivity,
      itemCount,
      recoveryStatus: rawStatus,
      thresholdMinutes,
      now,
    });

    if (!qualifyingAbandoned && rawStatus !== "recovered" && rawStatus !== "reminder_sent" && rawStatus !== "abandoned") {
      continue;
    }

    const effectiveStatus: CartRecoveryStatus =
      rawStatus === "active" && qualifyingAbandoned ? "abandoned" : rawStatus;

    const orderJoin = row.orders;
    const orderObj = (Array.isArray(orderJoin) ? orderJoin[0] : orderJoin) as
      | Record<string, unknown>
      | undefined;

    records.push({
      id: String(row.id),
      customerEmail: row.customer_email ? String(row.customer_email) : null,
      itemCount,
      currency: String(row.currency ?? baseCurrency).toUpperCase(),
      estimatedSubtotalMinor: estimatedSubtotal.toString(10),
      recoveryStatus: effectiveStatus,
      abandonedAt: row.abandoned_at ? String(row.abandoned_at) : lastActivity,
      reminderSentAt: row.reminder_sent_at ? String(row.reminder_sent_at) : null,
      recoveredAt: row.recovered_at ? String(row.recovered_at) : null,
      recoveredOrderId: row.recovered_order_id ? String(row.recovered_order_id) : null,
      recoveredOrderNumber: orderObj?.order_number ? String(orderObj.order_number) : null,
      lastActivityAt: lastActivity,
      hasRecoveryToken: Boolean(row.recovery_token_hash),
    });
  }

  return { data: records, thresholdMinutes, error: null };
}

export async function getTenantMarketingCampaigns(
  tenantId: string,
): Promise<{ data: MarketingCampaignRecord[]; error: string | null }> {
  if (!isSupabaseConfigured()) return { data: [], error: null };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("marketing_campaigns")
    .select(
      "id, name, channel, campaign_type, status, audience_segment, audience_tag, subject, body_text, whatsapp_template_name, discount_code, utm_campaign, scheduled_at, sent_at, recipient_count, delivered_count, failed_count, last_error, created_at",
    )
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    return { data: [], error: "Could not load marketing campaigns." };
  }

  const rows: MarketingCampaignRecord[] = (data ?? []).map((c) => ({
    id: String(c.id),
    name: String(c.name),
    channel: c.channel as MarketingCampaignRecord["channel"],
    campaignType: c.campaign_type as MarketingCampaignRecord["campaignType"],
    status: c.status as MarketingCampaignRecord["status"],
    audienceSegment: c.audience_segment as MarketingCampaignRecord["audienceSegment"],
    audienceTag: c.audience_tag ? String(c.audience_tag) : null,
    subject: c.subject ? String(c.subject) : null,
    bodyText: String(c.body_text ?? ""),
    whatsappTemplateName: c.whatsapp_template_name ? String(c.whatsapp_template_name) : null,
    discountCode: c.discount_code ? String(c.discount_code) : null,
    utmCampaign: c.utm_campaign ? String(c.utm_campaign) : null,
    scheduledAt: c.scheduled_at ? String(c.scheduled_at) : null,
    sentAt: c.sent_at ? String(c.sent_at) : null,
    recipientCount: Number(c.recipient_count ?? 0),
    deliveredCount: Number(c.delivered_count ?? 0),
    failedCount: Number(c.failed_count ?? 0),
    lastError: c.last_error ? String(c.last_error) : null,
    createdAt: String(c.created_at),
  }));

  return { data: rows, error: null };
}
