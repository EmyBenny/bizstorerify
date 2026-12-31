"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { isSupabaseConfigured } from "@/config/env";
import { canUseFeature } from "@/lib/billing/entitlements";
import { isMarketingEmailConfigured, sendMarketingEmail } from "@/lib/marketing/email";
import { sendWhatsAppTemplateMessage } from "@/lib/marketing/whatsapp";
import {
  decryptSecretValue,
  encryptSecretValue,
  isEncryptionConfigured,
} from "@/lib/security/envelope";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getTenantEnrichedCustomers, getTenantEntitlements } from "@/modules/analytics/service";
import { parseMajorToMinorSafe, parsePercentToBpsSafe } from "@/modules/commerce/schemas";
import {
  customerCrmUpdateSchema,
  extendedCouponSchema,
  marketingCampaignSchema,
  marketingSettingsSchema,
} from "@/modules/marketing/schemas";
import type { ActionResult } from "@/types/auth";
import type { TenantRole } from "@/types/database";
import type { CustomerSegment } from "@/types/phase10";

async function requireRole(
  tenantId: string,
  allowed: readonly TenantRole[],
): Promise<{ userId: string; role: TenantRole } | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("tenant_memberships")
    .select("role")
    .eq("tenant_id", tenantId)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (!data) return null;
  const role = data.role as TenantRole;
  return allowed.includes(role) ? { userId: user.id, role } : null;
}

function hashOpaqueToken(raw: string): string {
  return crypto.createHash("sha256").update(raw, "utf8").digest("hex");
}

function getAppOrigin(): string {
  return (
    process.env.NEXT_PUBLIC_BIZSTORERIFY_URL?.trim().replace(/\/$/, "") ||
    "https://bizstorerify.app"
  );
}

export async function updateCustomerCrmAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Database is not configured." };

  const parsed = customerCrmUpdateSchema.safeParse({
    tenantId: formData.get("tenantId"),
    customerId: formData.get("customerId"),
    notes: formData.get("notes") ?? "",
    tagsCsv: formData.get("tagsCsv") ?? "",
    marketingOptIn: formData.get("marketingOptIn") === "on",
    whatsappOptIn: formData.get("whatsappOptIn") === "on",
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Check customer fields and try again.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const actor = await requireRole(parsed.data.tenantId, ["owner", "admin", "manager"]);
  if (!actor) return { ok: false, message: "Not authorized to edit customer profiles." };

  const tags = Array.from(
    new Set(
      parsed.data.tagsCsv
        .split(",")
        .map((t) => t.trim().slice(0, 32))
        .filter(Boolean),
    ),
  ).slice(0, 15);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("customers")
    .update({
      notes: parsed.data.notes || null,
      tags,
      marketing_opt_in: parsed.data.marketingOptIn,
      marketing_opt_in_at: parsed.data.marketingOptIn ? new Date().toISOString() : null,
      marketing_unsubscribed_at: parsed.data.marketingOptIn ? null : new Date().toISOString(),
      whatsapp_opt_in: parsed.data.whatsappOptIn,
      whatsapp_opt_in_at: parsed.data.whatsappOptIn ? new Date().toISOString() : null,
    })
    .eq("id", parsed.data.customerId)
    .eq("tenant_id", parsed.data.tenantId);

  if (error) return { ok: false, message: "Could not save customer profile updates." };

  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: parsed.data.tenantId,
    p_action: "customer.updated",
    p_resource_type: "customer",
    p_resource_id: parsed.data.customerId,
    p_after_json: { tags, marketing_opt_in: parsed.data.marketingOptIn },
  });

  revalidatePath("/dashboard/customers");
  revalidatePath(`/dashboard/customers/${parsed.data.customerId}`);
  return { ok: true, message: "Customer profile updated." };
}

export async function saveExtendedCouponAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Database is not configured." };

  const productIdsRaw = formData.getAll("applicableProductIds").map(String).filter(Boolean);
  const categoryIdsRaw = formData.getAll("applicableCategoryIds").map(String).filter(Boolean);

  const parsed = extendedCouponSchema.safeParse({
    tenantId: formData.get("tenantId"),
    id: formData.get("id") || undefined,
    code: formData.get("code"),
    description: formData.get("description") ?? "",
    discountType: formData.get("discountType"),
    valueInput: formData.get("valueInput"),
    currency: formData.get("currency") ?? "NGN",
    minPurchaseMajor: formData.get("minPurchaseMajor") ?? "0",
    maxDiscountMajor: formData.get("maxDiscountMajor") ?? "",
    maxUses: formData.get("maxUses") ?? "",
    perCustomerLimit: formData.get("perCustomerLimit") ?? "",
    appliesTo: formData.get("appliesTo") ?? "all",
    applicableProductIds: productIdsRaw,
    applicableCategoryIds: categoryIdsRaw,
    allowStacking: formData.get("allowStacking") === "on",
    startsAt: formData.get("startsAt") ?? "",
    expiresAt: formData.get("expiresAt") ?? "",
    isActive: formData.get("isActive") === "on",
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Check coupon fields and try again.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const actor = await requireRole(parsed.data.tenantId, ["owner", "admin", "manager"]);
  if (!actor) return { ok: false, message: "Not authorized to manage coupons." };

  const valueAmount =
    parsed.data.discountType === "percentage"
      ? parsePercentToBpsSafe(parsed.data.valueInput)
      : parseMajorToMinorSafe(parsed.data.valueInput);
  if (valueAmount === null || BigInt(valueAmount) <= 0n) {
    return { ok: false, message: "Enter a valid positive discount value." };
  }
  if (parsed.data.discountType === "percentage" && BigInt(valueAmount) > 10000n) {
    return { ok: false, message: "Percentage discount cannot exceed 100%." };
  }

  const minPurchaseMinor = parseMajorToMinorSafe(parsed.data.minPurchaseMajor);
  if (minPurchaseMinor === null) {
    return { ok: false, message: "Enter a valid minimum purchase amount." };
  }

  let maxDiscountMinor: bigint | null = null;
  if (parsed.data.maxDiscountMajor.trim()) {
    maxDiscountMinor = parseMajorToMinorSafe(parsed.data.maxDiscountMajor);
    if (maxDiscountMinor === null || maxDiscountMinor < 0n) {
      return { ok: false, message: "Enter a valid maximum discount cap." };
    }
  }

  const maxUses =
    parsed.data.maxUses && /^\d+$/.test(parsed.data.maxUses)
      ? Math.max(1, Number(parsed.data.maxUses))
      : null;
  const perCustomerLimit =
    parsed.data.perCustomerLimit && /^\d+$/.test(parsed.data.perCustomerLimit)
      ? Math.max(1, Number(parsed.data.perCustomerLimit))
      : null;

  const startsAtIso = parsed.data.startsAt ? new Date(parsed.data.startsAt).toISOString() : null;
  const expiresAtIso = parsed.data.expiresAt ? new Date(parsed.data.expiresAt).toISOString() : null;
  if (startsAtIso && expiresAtIso && new Date(startsAtIso) > new Date(expiresAtIso)) {
    return { ok: false, message: "Start date must be before expiry date." };
  }

  if (parsed.data.appliesTo === "products" && parsed.data.applicableProductIds.length === 0) {
    return { ok: false, message: "Select at least one product when limiting a coupon to products." };
  }
  if (parsed.data.appliesTo === "categories" && parsed.data.applicableCategoryIds.length === 0) {
    return { ok: false, message: "Select at least one category when limiting a coupon to categories." };
  }

  const supabase = await createSupabaseServerClient();
  const payload = {
    tenant_id: parsed.data.tenantId,
    code: parsed.data.code,
    description: parsed.data.description || null,
    discount_type: parsed.data.discountType,
    value_amount: BigInt(valueAmount).toString(),
    currency: parsed.data.currency,
    min_purchase_minor: minPurchaseMinor.toString(),
    max_discount_minor: maxDiscountMinor !== null ? maxDiscountMinor.toString() : null,
    max_uses: maxUses,
    per_customer_limit: perCustomerLimit,
    applies_to: parsed.data.appliesTo,
    applicable_product_ids:
      parsed.data.appliesTo === "products" ? parsed.data.applicableProductIds : [],
    applicable_category_ids:
      parsed.data.appliesTo === "categories" ? parsed.data.applicableCategoryIds : [],
    allow_stacking: parsed.data.allowStacking,
    starts_at: startsAtIso,
    expires_at: expiresAtIso,
    is_active: parsed.data.isActive,
  };

  const { error } = parsed.data.id
    ? await supabase
        .from("discount_codes")
        .update(payload)
        .eq("id", parsed.data.id)
        .eq("tenant_id", parsed.data.tenantId)
    : await supabase.from("discount_codes").insert(payload);

  if (error) {
    if (error.code === "23505") {
      return { ok: false, message: "A coupon with that code already exists." };
    }
    return { ok: false, message: "Could not save coupon." };
  }

  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: parsed.data.tenantId,
    p_action: "discount.saved",
    p_resource_type: "discount_code",
    p_resource_id: parsed.data.id ?? null,
    p_after_json: { code: parsed.data.code, applies_to: parsed.data.appliesTo },
  });

  revalidatePath("/dashboard/marketing/coupons");
  revalidatePath("/dashboard/settings/commerce");
  return { ok: true, message: `Coupon ${parsed.data.code} saved.` };
}

export async function toggleCouponActiveAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Database is not configured." };
  const tenantId = String(formData.get("tenantId") ?? "");
  const id = String(formData.get("id") ?? "");
  const nextActive = formData.get("nextActive") === "true";

  const actor = await requireRole(tenantId, ["owner", "admin", "manager"]);
  if (!actor) return { ok: false, message: "Not authorized." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("discount_codes")
    .update({ is_active: nextActive })
    .eq("id", id)
    .eq("tenant_id", tenantId);

  if (error) return { ok: false, message: "Could not update coupon status." };

  revalidatePath("/dashboard/marketing/coupons");
  revalidatePath("/dashboard/settings/commerce");
  return { ok: true, message: nextActive ? "Coupon activated." : "Coupon deactivated." };
}

export async function deleteUnusedCouponAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Database is not configured." };
  const tenantId = String(formData.get("tenantId") ?? "");
  const id = String(formData.get("id") ?? "");

  const actor = await requireRole(tenantId, ["owner", "admin", "manager"]);
  if (!actor) return { ok: false, message: "Not authorized." };

  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("discount_codes")
    .select("used_count, code")
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (!existing) return { ok: false, message: "Coupon not found." };
  if (Number(existing.used_count ?? 0) > 0) {
    return {
      ok: false,
      message: "Used coupons cannot be deleted to preserve financial history. Deactivate it instead.",
    };
  }

  const { error } = await supabase
    .from("discount_codes")
    .delete()
    .eq("id", id)
    .eq("tenant_id", tenantId);

  if (error) return { ok: false, message: "Could not delete coupon." };

  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: tenantId,
    p_action: "discount.deleted",
    p_resource_type: "discount_code",
    p_resource_id: id,
    p_after_json: { code: existing.code, deleted: true },
  });

  revalidatePath("/dashboard/marketing/coupons");
  revalidatePath("/dashboard/settings/commerce");
  return { ok: true, message: `Coupon ${existing.code} deleted.` };
}

export async function saveMarketingSettingsAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Database is not configured." };

  const parsed = marketingSettingsSchema.safeParse({
    tenantId: formData.get("tenantId"),
    abandonmentThresholdMinutes: formData.get("abandonmentThresholdMinutes") ?? 60,
    highValueThresholdMajor: formData.get("highValueThresholdMajor") ?? "100000",
    inactiveDaysThreshold: formData.get("inactiveDaysThreshold") ?? 60,
    frequentBuyerMinOrders: formData.get("frequentBuyerMinOrders") ?? 3,
    emailSenderName: formData.get("emailSenderName") ?? "",
    emailReplyTo: formData.get("emailReplyTo") ?? "",
    whatsappEnabled: formData.get("whatsappEnabled") === "on",
    whatsappPhoneNumberId: formData.get("whatsappPhoneNumberId") ?? "",
    whatsappBusinessAccountId: formData.get("whatsappBusinessAccountId") ?? "",
    whatsappTemplateName: formData.get("whatsappTemplateName") ?? "",
    whatsappAccessToken: formData.get("whatsappAccessToken") ?? "",
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Check marketing settings and try again.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const actor = await requireRole(parsed.data.tenantId, ["owner", "admin"]);
  if (!actor) return { ok: false, message: "Only owners and admins can configure marketing integrations." };

  const highValueMinor = parseMajorToMinorSafe(parsed.data.highValueThresholdMajor);
  if (highValueMinor === null) {
    return { ok: false, message: "Enter a valid high-value customer threshold." };
  }

  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin
    .from("marketing_settings")
    .select("encrypted_whatsapp_token, whatsapp_key_version")
    .eq("tenant_id", parsed.data.tenantId)
    .maybeSingle();

  let encryptedToken = existing?.encrypted_whatsapp_token ?? null;
  let keyVersion = existing?.whatsapp_key_version ?? null;

  if (parsed.data.whatsappAccessToken.trim()) {
    if (!isEncryptionConfigured()) {
      return {
        ok: false,
        message:
          "Server encryption (SECRETS_ENCRYPTION_MASTER_KEY) is not configured yet. Configure it on the server before storing WhatsApp Business API tokens.",
      };
    }
    const encrypted = encryptSecretValue(parsed.data.whatsappAccessToken.trim());
    encryptedToken = encrypted.ciphertext;
    keyVersion = encrypted.keyVersion;
  }

  if (parsed.data.whatsappEnabled && (!parsed.data.whatsappPhoneNumberId || !encryptedToken)) {
    return {
      ok: false,
      message:
        "Provide both your Meta WhatsApp Phone Number ID and Business API Access Token before enabling WhatsApp.",
    };
  }

  const { error } = await admin.from("marketing_settings").upsert(
    {
      tenant_id: parsed.data.tenantId,
      abandonment_threshold_minutes: parsed.data.abandonmentThresholdMinutes,
      high_value_threshold_minor: highValueMinor.toString(),
      inactive_days_threshold: parsed.data.inactiveDaysThreshold,
      frequent_buyer_min_orders: parsed.data.frequentBuyerMinOrders,
      email_sender_name: parsed.data.emailSenderName || null,
      email_reply_to: parsed.data.emailReplyTo || null,
      whatsapp_enabled: parsed.data.whatsappEnabled,
      whatsapp_phone_number_id: parsed.data.whatsappPhoneNumberId || null,
      whatsapp_business_account_id: parsed.data.whatsappBusinessAccountId || null,
      whatsapp_template_name: parsed.data.whatsappTemplateName || null,
      encrypted_whatsapp_token: encryptedToken,
      whatsapp_key_version: keyVersion,
    },
    { onConflict: "tenant_id" },
  );

  if (error) return { ok: false, message: "Could not save marketing settings." };

  const supabase = await createSupabaseServerClient();
  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: parsed.data.tenantId,
    p_action: "marketing.settings_updated",
    p_resource_type: "marketing_settings",
    p_after_json: {
      abandonment_threshold_minutes: parsed.data.abandonmentThresholdMinutes,
      whatsapp_enabled: parsed.data.whatsappEnabled,
    },
  });

  revalidatePath("/dashboard/marketing");
  revalidatePath("/dashboard/marketing/abandoned-carts");
  return { ok: true, message: "Marketing settings saved." };
}

/**
 * Generates an opaque, cryptographically random recovery URL for an abandoned cart.
 * Only the SHA-256 hash is stored in the database.
 */
export async function generateCartRecoveryLinkAction(formData: FormData): Promise<{
  ok: boolean;
  message: string;
  recoveryUrl?: string;
}> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Database is not configured." };

  const tenantId = String(formData.get("tenantId") ?? "");
  const cartId = String(formData.get("cartId") ?? "");
  const sendEmail = formData.get("sendEmail") === "true";

  const actor = await requireRole(tenantId, ["owner", "admin", "manager"]);
  if (!actor) return { ok: false, message: "Not authorized." };

  const { entitlements } = await getTenantEntitlements(tenantId);
  if (!canUseFeature(entitlements, "marketingTools")) {
    return {
      ok: false,
      message: "Upgrade your subscription plan to use abandoned-cart recovery tools.",
    };
  }

  const admin = createSupabaseAdminClient();
  const { data: cart } = await admin
    .from("carts")
    .select("id, customer_email, stores!inner(subdomain, name)")
    .eq("id", cartId)
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (!cart) return { ok: false, message: "Cart not found for this business." };

  const storeJoin = cart.stores;
  const storeObj = (Array.isArray(storeJoin) ? storeJoin[0] : storeJoin) as
    | Record<string, unknown>
    | undefined;
  const subdomain = String(storeObj?.subdomain ?? "");
  const storeName = String(storeObj?.name ?? "Store");

  const rawToken = crypto.randomBytes(24).toString("base64url");
  const tokenHash = hashOpaqueToken(rawToken);
  const recoveryUrl = `${getAppOrigin()}/api/storefront/${encodeURIComponent(
    subdomain,
  )}/cart/recover?token=${encodeURIComponent(rawToken)}`;

  let emailStatusMsg = "Secure recovery link generated.";
  let nextStatus: "abandoned" | "reminder_sent" = "abandoned";
  let reminderSentAt: string | null = null;

  if (sendEmail && cart.customer_email) {
    if (!isMarketingEmailConfigured()) {
      emailStatusMsg =
        "Recovery link generated, but no email provider is configured on this server so no email was sent.";
    } else {
      const sendRes = await sendMarketingEmail({
        to: String(cart.customer_email),
        subject: `Complete your order at ${storeName}`,
        bodyText: `You left items in your cart at ${storeName}.\n\nResume your checkout safely here:\n${recoveryUrl}`,
        senderName: storeName,
      });
      if (sendRes.sent) {
        nextStatus = "reminder_sent";
        reminderSentAt = new Date().toISOString();
        emailStatusMsg = `Recovery reminder email sent to ${cart.customer_email}.`;
      } else {
        emailStatusMsg = `Recovery link generated, but sending email failed: ${sendRes.error ?? "provider error"}`;
      }
    }
  }

  await admin
    .from("carts")
    .update({
      recovery_token_hash: tokenHash,
      recovery_status: nextStatus,
      abandoned_at: new Date().toISOString(),
      ...(reminderSentAt ? { reminder_sent_at: reminderSentAt } : {}),
    })
    .eq("id", cartId)
    .eq("tenant_id", tenantId);

  const supabase = await createSupabaseServerClient();
  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: tenantId,
    p_action: "marketing.cart_recovery_generated",
    p_resource_type: "cart",
    p_resource_id: cartId,
    p_after_json: { email_sent: Boolean(reminderSentAt) },
  });

  revalidatePath("/dashboard/marketing/abandoned-carts");
  return { ok: true, message: emailStatusMsg, recoveryUrl };
}

export async function saveMarketingCampaignAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Database is not configured." };

  const parsed = marketingCampaignSchema.safeParse({
    tenantId: formData.get("tenantId"),
    id: formData.get("id") || undefined,
    name: formData.get("name"),
    channel: formData.get("channel"),
    campaignType: formData.get("campaignType") ?? "promotional",
    audienceSegment: formData.get("audienceSegment") ?? "all_opted_in",
    audienceTag: formData.get("audienceTag") ?? "",
    subject: formData.get("subject") ?? "",
    bodyText: formData.get("bodyText"),
    whatsappTemplateName: formData.get("whatsappTemplateName") ?? "",
    discountCode: formData.get("discountCode") ?? "",
    utmCampaign: formData.get("utmCampaign") ?? "",
    scheduledAt: formData.get("scheduledAt") ?? "",
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Check campaign fields and try again.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const actor = await requireRole(parsed.data.tenantId, ["owner", "admin", "manager"]);
  if (!actor) return { ok: false, message: "Not authorized to manage campaigns." };

  const { entitlements } = await getTenantEntitlements(parsed.data.tenantId);
  if (!canUseFeature(entitlements, "marketingTools")) {
    return { ok: false, message: "Upgrade your plan to create marketing campaigns." };
  }

  if (parsed.data.channel === "email" && !parsed.data.subject.trim()) {
    return { ok: false, message: "Email campaigns require a subject line." };
  }

  const scheduledIso = parsed.data.scheduledAt
    ? new Date(parsed.data.scheduledAt).toISOString()
    : null;
  const status = scheduledIso && new Date(scheduledIso) > new Date() ? "scheduled" : "draft";

  const supabase = await createSupabaseServerClient();
  const payload = {
    tenant_id: parsed.data.tenantId,
    name: parsed.data.name,
    channel: parsed.data.channel,
    campaign_type: parsed.data.campaignType,
    status,
    audience_segment: parsed.data.audienceSegment,
    audience_tag: parsed.data.audienceSegment === "custom_tag" ? parsed.data.audienceTag || null : null,
    subject: parsed.data.subject || null,
    body_text: parsed.data.bodyText,
    whatsapp_template_name: parsed.data.whatsappTemplateName || null,
    discount_code: parsed.data.discountCode || null,
    utm_campaign:
      parsed.data.utmCampaign ||
      parsed.data.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 64),
    scheduled_at: scheduledIso,
    created_by: actor.userId,
  };

  const { error } = parsed.data.id
    ? await supabase
        .from("marketing_campaigns")
        .update(payload)
        .eq("id", parsed.data.id)
        .eq("tenant_id", parsed.data.tenantId)
    : await supabase.from("marketing_campaigns").insert(payload);

  if (error) return { ok: false, message: "Could not save campaign." };

  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: parsed.data.tenantId,
    p_action: "marketing.campaign_saved",
    p_resource_type: "marketing_campaign",
    p_after_json: { name: parsed.data.name, channel: parsed.data.channel, status },
  });

  revalidatePath("/dashboard/marketing");
  return {
    ok: true,
    message: status === "scheduled" ? "Campaign scheduled." : "Campaign saved as draft.",
  };
}

/**
 * Dispatches an email or official WhatsApp Business campaign ONLY to consented customers.
 * Honestly reports `provider_not_configured` / `failed` — never fabricates delivery counts.
 */
export async function dispatchMarketingCampaignAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Database is not configured." };

  const tenantId = String(formData.get("tenantId") ?? "");
  const campaignId = String(formData.get("campaignId") ?? "");
  const baseCurrency = String(formData.get("baseCurrency") ?? "NGN");

  const actor = await requireRole(tenantId, ["owner", "admin", "manager"]);
  if (!actor) return { ok: false, message: "Not authorized to send campaigns." };

  const { entitlements } = await getTenantEntitlements(tenantId);
  if (!canUseFeature(entitlements, "marketingTools")) {
    return { ok: false, message: "Upgrade your plan to send marketing campaigns." };
  }

  const admin = createSupabaseAdminClient();
  const { data: campaign } = await admin
    .from("marketing_campaigns")
    .select("*")
    .eq("id", campaignId)
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (!campaign) return { ok: false, message: "Campaign not found." };
  if (campaign.channel === "social") {
    return {
      ok: false,
      message: "Social campaigns use share links and UTM tracking instead of direct sending.",
    };
  }
  if (campaign.status === "sent") {
    return { ok: false, message: "This campaign has already been sent." };
  }

  // Filter strictly consented audience
  const segmentParam =
    campaign.audience_segment === "all_opted_in" || campaign.audience_segment === "custom_tag"
      ? "all"
      : (campaign.audience_segment as CustomerSegment);

  const { data: audience } = await getTenantEnrichedCustomers({
    tenantId,
    baseCurrency,
    segment: segmentParam,
    tag: campaign.audience_segment === "custom_tag" ? campaign.audience_tag ?? undefined : undefined,
  });

  const recipients = audience.filter((c) =>
    campaign.channel === "whatsapp"
      ? c.whatsappOptIn && Boolean(c.phone)
      : c.marketingOptIn && !c.marketingUnsubscribedAt,
  );

  if (recipients.length === 0) {
    return {
      ok: false,
      message:
        campaign.channel === "whatsapp"
          ? "No customers in this segment have opted in to WhatsApp updates with a phone number."
          : "No customers in this segment have opted in to marketing emails.",
    };
  }

  const { data: settings } = await admin
    .from("marketing_settings")
    .select(
      "email_sender_name, email_reply_to, whatsapp_enabled, whatsapp_phone_number_id, whatsapp_template_name, encrypted_whatsapp_token",
    )
    .eq("tenant_id", tenantId)
    .maybeSingle();

  // Honest provider availability checks before marking anything sent
  if (campaign.channel === "email" && !isMarketingEmailConfigured()) {
    await admin
      .from("marketing_campaigns")
      .update({
        status: "failed",
        recipient_count: recipients.length,
        delivered_count: 0,
        failed_count: recipients.length,
        last_error: "Email provider is not configured on this server.",
      })
      .eq("id", campaignId);
    revalidatePath("/dashboard/marketing");
    return {
      ok: false,
      message:
        "Email provider is not configured on this server (TRANSACTIONAL_EMAIL_API_KEY / RESEND_API_KEY missing). No emails were sent.",
    };
  }

  let waToken: string | null = null;
  if (campaign.channel === "whatsapp") {
    if (!settings?.whatsapp_enabled || !settings.whatsapp_phone_number_id || !settings.encrypted_whatsapp_token) {
      await admin
        .from("marketing_campaigns")
        .update({
          status: "failed",
          recipient_count: recipients.length,
          delivered_count: 0,
          failed_count: recipients.length,
          last_error: "Official WhatsApp Business API credentials are not connected.",
        })
        .eq("id", campaignId);
      revalidatePath("/dashboard/marketing");
      return {
        ok: false,
        message: "Official WhatsApp Business API is not connected. No messages were sent.",
      };
    }
    try {
      waToken = decryptSecretValue(String(settings.encrypted_whatsapp_token));
    } catch {
      return {
        ok: false,
        message: "Could not decrypt WhatsApp Business token on the server.",
      };
    }
  }

  const appOrigin = getAppOrigin();
  let deliveredCount = 0;
  let failedCount = 0;
  let lastError: string | null = null;

  const recipientRows: Array<Record<string, unknown>> = [];

  for (const recipient of recipients.slice(0, 200)) {
    if (campaign.channel === "email") {
      const unsubToken = crypto.randomBytes(24).toString("base64url");
      await admin
        .from("customers")
        .update({ unsubscribe_token_hash: hashOpaqueToken(unsubToken) })
        .eq("id", recipient.id)
        .eq("tenant_id", tenantId);

      const unsubUrl = `${appOrigin}/api/marketing/unsubscribe?token=${encodeURIComponent(unsubToken)}`;
      const res = await sendMarketingEmail({
        to: recipient.email,
        subject: String(campaign.subject ?? campaign.name),
        bodyText: String(campaign.body_text ?? ""),
        senderName: settings?.email_sender_name ? String(settings.email_sender_name) : null,
        replyTo: settings?.email_reply_to ? String(settings.email_reply_to) : null,
        unsubscribeUrl: unsubUrl,
      });

      if (res.sent) deliveredCount += 1;
      else {
        failedCount += 1;
        lastError = res.error ?? lastError;
      }

      recipientRows.push({
        tenant_id: tenantId,
        campaign_id: campaignId,
        customer_id: recipient.id,
        channel: "email",
        destination: recipient.email,
        status: res.status,
        provider_message_id: res.providerMessageId ?? null,
        error_message: res.error ?? null,
        sent_at: res.sent ? new Date().toISOString() : null,
      });
    } else {
      const templateName = String(
        campaign.whatsapp_template_name || settings?.whatsapp_template_name || "",
      );
      const res = await sendWhatsAppTemplateMessage({
        config: {
          enabled: true,
          phoneNumberId: String(settings?.whatsapp_phone_number_id ?? ""),
          accessToken: waToken,
          templateName,
        },
        recipientPhone: recipient.phone ?? "",
        templateName,
        bodyParameters: [recipient.firstName || "Customer", String(campaign.body_text ?? "")],
      });

      if (res.sent) deliveredCount += 1;
      else {
        failedCount += 1;
        lastError = res.error ?? lastError;
      }

      recipientRows.push({
        tenant_id: tenantId,
        campaign_id: campaignId,
        customer_id: recipient.id,
        channel: "whatsapp",
        destination: recipient.phone ?? "",
        status: res.status,
        provider_message_id: res.providerMessageId ?? null,
        error_message: res.error ?? null,
        sent_at: res.sent ? new Date().toISOString() : null,
      });
    }
  }

  if (recipientRows.length > 0) {
    await admin.from("marketing_campaign_recipients").insert(recipientRows);
  }

  const finalStatus =
    deliveredCount === 0
      ? "failed"
      : failedCount === 0
        ? "sent"
        : "partial";

  await admin
    .from("marketing_campaigns")
    .update({
      status: finalStatus,
      sent_at: deliveredCount > 0 ? new Date().toISOString() : null,
      recipient_count: recipientRows.length,
      delivered_count: deliveredCount,
      failed_count: failedCount,
      last_error: lastError,
    })
    .eq("id", campaignId);

  const supabase = await createSupabaseServerClient();
  await supabase.rpc("record_tenant_audit_event", {
    p_tenant_id: tenantId,
    p_action: "marketing.campaign_dispatched",
    p_resource_type: "marketing_campaign",
    p_resource_id: campaignId,
    p_after_json: { final_status: finalStatus, deliveredCount, failedCount },
  });

  revalidatePath("/dashboard/marketing");
  return {
    ok: deliveredCount > 0,
    message:
      deliveredCount > 0
        ? `Sent to ${deliveredCount} of ${recipientRows.length} opted-in recipients.`
        : `Campaign failed to send: ${lastError ?? "No messages delivered."}`,
  };
}
