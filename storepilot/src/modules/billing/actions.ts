"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { evaluateDowngradeImpact, parsePlanEntitlements } from "@/lib/billing/entitlements";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { roleHasPermission } from "@/lib/security/rbac";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import {
  scheduleDowngradeSchema,
  startSubscriptionCheckoutSchema,
  tenantBillingMutationSchema,
  verifySubscriptionPaymentSchema,
} from "@/modules/billing/schemas";
import {
  getTenantUsageSnapshot,
  initializeSubscriptionCheckout,
  verifyAndActivateSubscriptionPayment,
} from "@/modules/billing/service";
import type { BillingActionResult } from "@/types/billing";

async function resolveAppBaseUrl(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return configured.replace(/\/$/, "");
      }
    } catch {
      // fall through
    }
  }
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const proto = host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https";
  return `${proto}://${host}`;
}

export async function initializeSubscriptionPaymentAction(
  formData: FormData,
): Promise<BillingActionResult<{ authorizationUrl: string; reference: string }>> {
  const context = await requireAuthenticatedUser();
  const parsed = startSubscriptionCheckoutSchema.safeParse({
    tenantId: formData.get("tenantId"),
    planId: formData.get("planId"),
    billingInterval: formData.get("billingInterval"),
  });

  if (!parsed.success) {
    return { ok: false, message: "Invalid subscription checkout request." };
  }

  const membership = context.memberships.find((m) => m.id === parsed.data.tenantId);
  if (!membership || !roleHasPermission(membership.role, "billing.manage")) {
    return { ok: false, message: "Only business owners and admins can manage subscriptions." };
  }

  const rl = await checkRateLimit("billing:checkout", `${context.userId}:${parsed.data.tenantId}`, 10, 60_000);
  if (!rl.allowed) {
    return { ok: false, message: "Too many checkout attempts. Please wait a minute and retry." };
  }

  const appBaseUrl = await resolveAppBaseUrl();
  const init = await initializeSubscriptionCheckout({
    tenantId: parsed.data.tenantId,
    userId: context.userId,
    userEmail: context.email,
    planId: parsed.data.planId,
    billingInterval: parsed.data.billingInterval,
    appBaseUrl,
  });

  if (!init.ok) {
    return { ok: false, message: init.message };
  }

  revalidatePath("/dashboard/settings/billing");
  return {
    ok: true,
    message: "Redirecting to secure Paystack checkout...",
    data: {
      authorizationUrl: init.authorizationUrl,
      reference: init.reference,
    },
  };
}

export async function verifySubscriptionPaymentAction(
  formData: FormData,
): Promise<BillingActionResult<{ status: string; invoiceNumber?: string }>> {
  const context = await requireAuthenticatedUser();
  const parsed = verifySubscriptionPaymentSchema.safeParse({
    tenantId: formData.get("tenantId"),
    reference: formData.get("reference"),
  });

  if (!parsed.success) {
    return { ok: false, message: "Invalid payment reference." };
  }

  const membership = context.memberships.find((m) => m.id === parsed.data.tenantId);
  if (!membership || !roleHasPermission(membership.role, "billing.manage")) {
    return { ok: false, message: "You do not have permission to verify billing payments." };
  }

  const rl = await checkRateLimit("billing:verify", `${context.userId}:${parsed.data.reference}`, 15, 60_000);
  if (!rl.allowed) {
    return { ok: false, message: "Too many verification checks. Please wait briefly." };
  }

  const result = await verifyAndActivateSubscriptionPayment({
    tenantId: parsed.data.tenantId,
    reference: parsed.data.reference,
  });

  revalidatePath("/dashboard/settings/billing");
  revalidatePath("/dashboard");
  return {
    ok: result.ok,
    message: result.message,
    data: { status: result.status, invoiceNumber: result.invoiceNumber },
  };
}

export async function scheduleDowngradeAction(
  formData: FormData,
): Promise<BillingActionResult<{ warningsCount: number }>> {
  const context = await requireAuthenticatedUser();
  const parsed = scheduleDowngradeSchema.safeParse({
    tenantId: formData.get("tenantId"),
    planId: formData.get("planId"),
    billingInterval: formData.get("billingInterval"),
  });

  if (!parsed.success) {
    return { ok: false, message: "Invalid downgrade request." };
  }

  const membership = context.memberships.find((m) => m.id === parsed.data.tenantId);
  if (!membership || !roleHasPermission(membership.role, "billing.manage")) {
    return { ok: false, message: "Only business owners and admins can change subscription plans." };
  }

  const admin = createSupabaseAdminClient();
  const [targetPlanRes, subRes, usage] = await Promise.all([
    admin
      .from("subscription_plans")
      .select("id, code, name, monthly_price_minor, annual_price_minor, limits_json, features_json")
      .eq("id", parsed.data.planId)
      .eq("is_active", true)
      .maybeSingle(),
    admin
      .from("subscriptions")
      .select("id, plan_id, current_period_end")
      .eq("tenant_id", parsed.data.tenantId)
      .maybeSingle(),
    getTenantUsageSnapshot(parsed.data.tenantId),
  ]);

  if (targetPlanRes.error || !targetPlanRes.data || !subRes.data) {
    return { ok: false, message: "Target plan or current subscription could not be found." };
  }

  const targetPlan = targetPlanRes.data;
  const warnings = evaluateDowngradeImpact(
    parsePlanEntitlements(
      targetPlan.limits_json as Record<string, unknown>,
      targetPlan.features_json as Record<string, unknown>,
    ),
    usage,
  );

  // Never delete merchant products, staff, domains, or files — record scheduled downgrade cleanly.
  const isImmediateFree =
    Number(targetPlan.monthly_price_minor ?? 0) === 0 &&
    (!subRes.data.current_period_end || new Date(subRes.data.current_period_end) <= new Date());

  const updatePayload = isImmediateFree
    ? {
        plan_id: targetPlan.id,
        billing_interval: parsed.data.billingInterval,
        status: "active",
        cancel_at_period_end: false,
        scheduled_plan_id: null,
        scheduled_billing_interval: null,
      }
    : {
        scheduled_plan_id: targetPlan.id,
        scheduled_billing_interval: parsed.data.billingInterval,
        cancel_at_period_end: true,
      };

  const { error } = await admin
    .from("subscriptions")
    .update(updatePayload)
    .eq("id", subRes.data.id)
    .eq("tenant_id", parsed.data.tenantId);

  if (error) {
    return { ok: false, message: "Could not save your plan change request." };
  }

  await admin.from("audit_logs").insert({
    tenant_id: parsed.data.tenantId,
    actor_type: "merchant_user",
    actor_id: context.userId,
    action: isImmediateFree ? "subscription.downgraded" : "subscription.downgrade_scheduled",
    resource_type: "subscription",
    resource_id: subRes.data.id,
    after_json: {
      target_plan_code: targetPlan.code,
      billing_interval: parsed.data.billingInterval,
      warnings_count: warnings.length,
    },
  });

  revalidatePath("/dashboard/settings/billing");
  return {
    ok: true,
    message: isImmediateFree
      ? `Plan changed to ${targetPlan.name}. All existing products, customers, and business records were preserved.`
      : `Downgrade to ${targetPlan.name} scheduled for the end of your current billing period. Your existing data will never be deleted.`,
    data: { warningsCount: warnings.length },
  };
}

export async function cancelSubscriptionRenewalAction(
  formData: FormData,
): Promise<BillingActionResult> {
  const context = await requireAuthenticatedUser();
  const parsed = tenantBillingMutationSchema.safeParse({
    tenantId: formData.get("tenantId"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Invalid business ID." };
  }

  const membership = context.memberships.find((m) => m.id === parsed.data.tenantId);
  if (!membership || !roleHasPermission(membership.role, "billing.manage")) {
    return { ok: false, message: "Only business owners and admins can cancel renewal." };
  }

  const admin = createSupabaseAdminClient();
  const { data: sub, error } = await admin
    .from("subscriptions")
    .update({
      cancel_at_period_end: true,
      cancelled_at: new Date().toISOString(),
    })
    .eq("tenant_id", parsed.data.tenantId)
    .select("id")
    .maybeSingle();

  if (error || !sub) {
    return { ok: false, message: "Could not cancel renewal right now." };
  }

  await admin.from("audit_logs").insert({
    tenant_id: parsed.data.tenantId,
    actor_type: "merchant_user",
    actor_id: context.userId,
    action: "subscription.renewal_cancelled",
    resource_type: "subscription",
    resource_id: sub.id,
  });

  revalidatePath("/dashboard/settings/billing");
  return {
    ok: true,
    message:
      "Auto-renewal cancelled. Your store stays active until the end of your current billing period.",
  };
}

export async function resumeSubscriptionRenewalAction(
  formData: FormData,
): Promise<BillingActionResult> {
  const context = await requireAuthenticatedUser();
  const parsed = tenantBillingMutationSchema.safeParse({
    tenantId: formData.get("tenantId"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Invalid business ID." };
  }

  const membership = context.memberships.find((m) => m.id === parsed.data.tenantId);
  if (!membership || !roleHasPermission(membership.role, "billing.manage")) {
    return { ok: false, message: "Only business owners and admins can resume renewal." };
  }

  const admin = createSupabaseAdminClient();
  const { data: sub, error } = await admin
    .from("subscriptions")
    .update({
      cancel_at_period_end: false,
      cancelled_at: null,
      scheduled_plan_id: null,
      scheduled_billing_interval: null,
    })
    .eq("tenant_id", parsed.data.tenantId)
    .select("id")
    .maybeSingle();

  if (error || !sub) {
    return { ok: false, message: "Could not resume renewal right now." };
  }

  await admin.from("audit_logs").insert({
    tenant_id: parsed.data.tenantId,
    actor_type: "merchant_user",
    actor_id: context.userId,
    action: "subscription.renewal_resumed",
    resource_type: "subscription",
    resource_id: sub.id,
  });

  revalidatePath("/dashboard/settings/billing");
  return {
    ok: true,
    message: "Scheduled cancellation cleared. Your subscription remains active.",
  };
}
