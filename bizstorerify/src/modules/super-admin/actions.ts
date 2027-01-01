"use server";

import { revalidatePath } from "next/cache";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requirePlatformAdmin } from "@/modules/auth/service";
import {
  manualPlanAssignSchema,
  merchantSuspensionSchema,
  reservedSubdomainSchema,
  updatePlatformSettingsSchema,
  upsertPlanSchema,
} from "@/modules/super-admin/schemas";
import type { BillingActionResult } from "@/types/billing";

export async function upsertSubscriptionPlanAction(
  formData: FormData,
): Promise<BillingActionResult> {
  const context = await requirePlatformAdmin(["super_admin", "finance"]);
  const rl = await checkRateLimit("super_admin:plan", context.userId, 20, 60_000);
  if (!rl.allowed) {
    return { ok: false, message: "Rate limit reached. Please wait briefly." };
  }

  const parsed = upsertPlanSchema.safeParse({
    id: formData.get("id") || "",
    code: formData.get("code"),
    name: formData.get("name"),
    description: formData.get("description") || "",
    monthlyPriceMinor: formData.get("monthlyPriceMinor"),
    annualPriceMinor: formData.get("annualPriceMinor"),
    currency: formData.get("currency"),
    sortOrder: formData.get("sortOrder"),
    isActive: formData.get("isActive") === "true",
    isPublic: formData.get("isPublic") === "true",
    maxProducts: formData.get("maxProducts"),
    maxStaff: formData.get("maxStaff"),
    customDomains: formData.get("customDomains"),
    storageMb: formData.get("storageMb"),
    aiCreditsMonthly: formData.get("aiCreditsMonthly"),
    featureCustomDomain: formData.get("featureCustomDomain") === "true",
    featureAdvancedAnalytics: formData.get("featureAdvancedAnalytics") === "true",
    featureAiAccess: formData.get("featureAiAccess") === "true",
    featureMarketingTools: formData.get("featureMarketingTools") === "true",
    featureIntegrations: formData.get("featureIntegrations") === "true",
    featurePrioritySupport: formData.get("featurePrioritySupport") === "true",
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid plan details.",
    };
  }

  const d = parsed.data;
  const admin = createSupabaseAdminClient();
  const payload = {
    code: d.code,
    name: d.name,
    description: d.description || null,
    monthly_price_minor: d.monthlyPriceMinor,
    annual_price_minor: d.annualPriceMinor,
    currency: d.currency,
    sort_order: d.sortOrder,
    is_active: d.isActive,
    is_public: d.isPublic,
    limits_json: {
      max_products: d.maxProducts,
      max_staff: d.maxStaff,
      custom_domains: d.customDomains,
      storage_mb: d.storageMb,
      ai_credits_monthly: d.aiCreditsMonthly,
    },
    features_json: {
      custom_domain: d.featureCustomDomain,
      advanced_analytics: d.featureAdvancedAnalytics,
      ai_access: d.featureAiAccess,
      marketing_tools: d.featureMarketingTools,
      integrations: d.featureIntegrations,
      priority_support: d.featurePrioritySupport,
    },
  };

  const result = d.id
    ? await admin.from("subscription_plans").update(payload).eq("id", d.id).select("id").single()
    : await admin.from("subscription_plans").insert(payload).select("id").single();

  if (result.error) {
    return { ok: false, message: "Could not save subscription plan (code may already exist)." };
  }

  await admin.from("audit_logs").insert({
    tenant_id: null,
    actor_type: "platform_admin",
    actor_id: context.userId,
    action: d.id ? "platform.plan_updated" : "platform.plan_created",
    resource_type: "subscription_plan",
    resource_id: result.data.id,
    after_json: {
      code: d.code,
      name: d.name,
      monthly_price_minor: d.monthlyPriceMinor,
      annual_price_minor: d.annualPriceMinor,
      currency: d.currency,
    },
  });

  revalidatePath("/super-admin/subscriptions");
  revalidatePath("/superadminportal");
  revalidatePath("/dashboard/settings/billing");
  return { ok: true, message: `Plan "${d.name}" saved.` };
}

export async function toggleMerchantSuspensionAction(
  formData: FormData,
): Promise<BillingActionResult> {
  const context = await requirePlatformAdmin(["super_admin", "ops"]);
  const rl = await checkRateLimit("super_admin:suspend", context.userId, 20, 60_000);
  if (!rl.allowed) {
    return { ok: false, message: "Rate limit reached. Please wait briefly." };
  }

  const parsed = merchantSuspensionSchema.safeParse({
    tenantId: formData.get("tenantId"),
    action: formData.get("action"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Provide a valid reason (at least 3 characters)." };
  }

  const { tenantId, action, reason } = parsed.data;
  const admin = createSupabaseAdminClient();
  const nextStatus = action === "suspend" ? "suspended" : "active";
  const nextLive = action === "reactivate";

  const { data: tenant, error } = await admin
    .from("tenants")
    .update({
      lifecycle_status: nextStatus,
      status_changed_at: new Date().toISOString(),
    })
    .eq("id", tenantId)
    .select("id, owner_user_id, business_name")
    .maybeSingle();

  if (error || !tenant) {
    return { ok: false, message: "Could not update merchant account status." };
  }

  await admin
    .from("stores")
    .update({ is_live: nextLive })
    .eq("tenant_id", tenantId)
    .is("subdomain_released_at", null);

  await admin.from("notifications").insert({
    tenant_id: tenantId,
    recipient_user_id: tenant.owner_user_id,
    event_type: action === "suspend" ? "subscription.suspended" : "subscription.restored",
    title:
      action === "suspend"
        ? "Store account suspended by platform admin"
        : "Store account reactivated",
    body: reason,
    action_url: "/dashboard/settings/billing",
  });

  await admin.from("audit_logs").insert({
    tenant_id: tenantId,
    actor_type: "platform_admin",
    actor_id: context.userId,
    action: action === "suspend" ? "platform.merchant_suspended" : "platform.merchant_reactivated",
    resource_type: "tenant",
    resource_id: tenantId,
    after_json: { reason, next_status: nextStatus },
  });

  revalidatePath("/super-admin/merchants");
  revalidatePath("/super-admin");
  revalidatePath("/superadminportal");
  return {
    ok: true,
    message: `${tenant.business_name} ${action === "suspend" ? "suspended" : "reactivated"}.`,
  };
}

export async function assignMerchantPlanAction(
  formData: FormData,
): Promise<BillingActionResult> {
  const context = await requirePlatformAdmin(["super_admin", "finance"]);
  const rl = await checkRateLimit("super_admin:assign_plan", context.userId, 20, 60_000);
  if (!rl.allowed) {
    return { ok: false, message: "Rate limit reached. Please wait briefly." };
  }

  const parsed = manualPlanAssignSchema.safeParse({
    tenantId: formData.get("tenantId"),
    planId: formData.get("planId"),
    billingInterval: formData.get("billingInterval"),
    periodDays: formData.get("periodDays") || 30,
    note: formData.get("note"),
  });
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid plan assignment." };
  }

  const admin = createSupabaseAdminClient();
  const { data: plan } = await admin
    .from("subscription_plans")
    .select("id, code, name")
    .eq("id", parsed.data.planId)
    .maybeSingle();

  if (!plan) {
    return { ok: false, message: "Selected plan does not exist." };
  }

  const now = new Date();
  const periodEnd = new Date(now.getTime() + parsed.data.periodDays * 86_400_000);

  const { error } = await admin
    .from("subscriptions")
    .update({
      plan_id: plan.id,
      billing_interval: parsed.data.billingInterval,
      status: "active",
      current_period_start: now.toISOString(),
      current_period_end: periodEnd.toISOString(),
      past_due_at: null,
      grace_ends_at: null,
      suspended_at: null,
      cancel_at_period_end: false,
      notes: parsed.data.note,
    })
    .eq("tenant_id", parsed.data.tenantId);

  if (error) {
    return { ok: false, message: "Could not assign plan to merchant." };
  }

  await admin
    .from("tenants")
    .update({ lifecycle_status: "active", status_changed_at: now.toISOString() })
    .eq("id", parsed.data.tenantId);

  await admin.from("audit_logs").insert({
    tenant_id: parsed.data.tenantId,
    actor_type: "platform_admin",
    actor_id: context.userId,
    action: "platform.subscription_manually_assigned",
    resource_type: "subscription",
    resource_id: parsed.data.tenantId,
    after_json: {
      plan_code: plan.code,
      billing_interval: parsed.data.billingInterval,
      period_days: parsed.data.periodDays,
      note: parsed.data.note,
    },
  });

  revalidatePath("/super-admin/subscriptions");
  revalidatePath("/super-admin/merchants");
  revalidatePath("/superadminportal");
  return { ok: true, message: `Assigned ${plan.name} plan (${parsed.data.periodDays} days).` };
}

export async function updatePlatformSettingsAction(
  formData: FormData,
): Promise<BillingActionResult> {
  const context = await requirePlatformAdmin(["super_admin", "ops"]);
  const rl = await checkRateLimit("super_admin:settings", context.userId, 15, 60_000);
  if (!rl.allowed) {
    return { ok: false, message: "Rate limit reached. Please wait briefly." };
  }

  const parsed = updatePlatformSettingsSchema.safeParse({
    platformName: formData.get("platformName"),
    platformOwner: formData.get("platformOwner"),
    platformLogoUrl: formData.get("platformLogoUrl") || "",
    defaultCurrency: formData.get("defaultCurrency"),
    supportEmail: formData.get("supportEmail"),
    supportPhone: formData.get("supportPhone") || "",
    gracePeriodDays: formData.get("gracePeriodDays"),
    suspensionDays: formData.get("suspensionDays"),
    subdomainReservationDays: formData.get("subdomainReservationDays"),
    autoSuspendEnabled: formData.get("autoSuspendEnabled") === "true",
    allowSelfServiceUpgrades: formData.get("allowSelfServiceUpgrades") === "true",
    customDomainsEnabled: formData.get("customDomainsEnabled") === "true",
    aiFeaturesEnabled: formData.get("aiFeaturesEnabled") === "true",
    emailRemindersEnabled: formData.get("emailRemindersEnabled") === "true",
    billingAlertsEmail: formData.get("billingAlertsEmail") || "",
  });

  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid platform settings." };
  }

  const d = parsed.data;
  const admin = createSupabaseAdminClient();
  const entries = [
    { key: "platform_name", value_json: d.platformName },
    { key: "platform_owner", value_json: d.platformOwner },
    { key: "platform_logo_url", value_json: d.platformLogoUrl || "" },
    { key: "default_currency", value_json: d.defaultCurrency },
    { key: "support_email", value_json: d.supportEmail },
    { key: "support_phone", value_json: d.supportPhone || "" },
    {
      key: "subscription_settings",
      value_json: {
        reminder_days: [7, 3],
        grace_period_days: d.gracePeriodDays,
        suspension_days: d.suspensionDays,
        subdomain_reservation_days: d.subdomainReservationDays,
        auto_suspend_enabled: d.autoSuspendEnabled,
        allow_self_service_upgrades: d.allowSelfServiceUpgrades,
      },
    },
    {
      key: "feature_flags",
      value_json: {
        custom_domains_enabled: d.customDomainsEnabled,
        ai_features_enabled: d.aiFeaturesEnabled,
        super_admin_mfa_enforced: true,
        csv_financial_exports: true,
      },
    },
    {
      key: "notification_settings",
      value_json: {
        in_app_enabled: true,
        email_reminders_enabled: d.emailRemindersEnabled,
        billing_alerts_email: d.billingAlertsEmail || "",
      },
    },
  ];

  for (const entry of entries) {
    await admin.from("platform_settings").upsert({
      key: entry.key,
      value_json: entry.value_json,
      updated_by: context.userId,
    });
  }

  await admin.from("audit_logs").insert({
    tenant_id: null,
    actor_type: "platform_admin",
    actor_id: context.userId,
    action: "platform.settings_updated",
    resource_type: "platform_settings",
    resource_id: "global",
    after_json: {
      platform_name: d.platformName,
      default_currency: d.defaultCurrency,
      grace_period_days: d.gracePeriodDays,
    },
  });

  revalidatePath("/super-admin/settings");
  revalidatePath("/super-admin");
  revalidatePath("/superadminportal");
  return { ok: true, message: "Platform settings saved." };
}

export async function manageReservedSubdomainAction(
  formData: FormData,
): Promise<BillingActionResult> {
  const context = await requirePlatformAdmin(["super_admin", "ops"]);
  const parsed = reservedSubdomainSchema.safeParse({
    operation: formData.get("operation"),
    label: formData.get("label"),
    reason: formData.get("reason") || "Reserved by platform admin",
  });
  if (!parsed.success) {
    return { ok: false, message: "Enter a valid subdomain label (lowercase letters, numbers, hyphens)." };
  }

  const admin = createSupabaseAdminClient();
  if (parsed.data.operation === "add") {
    const { error } = await admin.from("reserved_subdomains").upsert({
      label: parsed.data.label,
      reason: parsed.data.reason || "Reserved by platform admin",
    });
    if (error) return { ok: false, message: "Could not reserve subdomain." };
  } else {
    const { error } = await admin
      .from("reserved_subdomains")
      .delete()
      .eq("label", parsed.data.label);
    if (error) return { ok: false, message: "Could not remove reserved subdomain." };
  }

  await admin.from("audit_logs").insert({
    tenant_id: null,
    actor_type: "platform_admin",
    actor_id: context.userId,
    action:
      parsed.data.operation === "add"
        ? "platform.reserved_subdomain_added"
        : "platform.reserved_subdomain_removed",
    resource_type: "reserved_subdomain",
    resource_id: parsed.data.label,
  });

  revalidatePath("/super-admin/settings");
  revalidatePath("/superadminportal");
  return {
    ok: true,
    message:
      parsed.data.operation === "add"
        ? `Subdomain "${parsed.data.label}" reserved.`
        : `Subdomain "${parsed.data.label}" removed from blocklist.`,
  };
}
