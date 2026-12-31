import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/config/env";
import { evaluateSubscriptionLifecycle, type LifecycleNoticeKind } from "@/lib/billing/lifecycle";
import { sendSubscriptionNotification } from "@/lib/billing/notifications";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { TenantLifecycle } from "@/types/database";

function authorizeCron(req: NextRequest): boolean {
  const secret = process.env.CRON_SHARED_SECRET?.trim();
  const authHeader = req.headers.get("authorization") ?? "";
  const supplied = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!secret || !supplied) return false;
  const a = Buffer.from(secret, "utf8");
  const b = Buffer.from(supplied, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function noticeContent(kind: LifecycleNoticeKind, businessName: string, planName: string): {
  title: string;
  body: string;
} {
  switch (kind) {
    case "reminder_7d":
      return {
        title: "Subscription renewal in 7 days",
        body: `Your ${planName} plan for ${businessName} expires in 7 days. Renew early to avoid any interruption.`,
      };
    case "reminder_3d":
      return {
        title: "Subscription renewal in 3 days",
        body: `Your ${planName} plan for ${businessName} expires in 3 days. Renew now from Billing settings.`,
      };
    case "expired_notice":
      return {
        title: "Subscription expired",
        body: `Your ${planName} plan for ${businessName} has reached its expiry date. You have a 7-day grace period while your storefront stays online.`,
      };
    case "grace_period_started":
      return {
        title: "Grace period active (7 days)",
        body: `${businessName} is in a 7-day grace period. Your storefront remains online while you renew your subscription.`,
      };
    case "store_suspended":
      return {
        title: "Storefront suspended due to expired subscription",
        body: `${businessName} is temporarily suspended because the grace period ended. All your data is safely preserved. Renew anytime to restore immediately.`,
      };
    case "subdomain_reserved":
      return {
        title: "Store suspended — subdomain reserved",
        body: `${businessName} remains suspended beyond 30 days. Your business data and Bizstorerify subdomain stay reserved through day 90.`,
      };
    case "eligible_for_release":
      return {
        title: "Account past 90-day retention window",
        body: `${businessName} has been expired for over 90 days. Resources may become eligible for release following policy review. Renew to restore.`,
      };
  }
}

async function runLifecycleSweep(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }
  if (!authorizeCron(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createSupabaseAdminClient();
  const { data: subs, error } = await admin
    .from("subscriptions")
    .select(
      `
      id, tenant_id, status, current_period_end, cancel_at_period_end,
      last_reminder_7d_at, last_reminder_3d_at, last_expiry_notice_at, last_suspension_notice_at,
      subscription_plans!subscriptions_plan_id_fkey(code, name),
      tenants(business_name, owner_user_id, support_email, lifecycle_status)
    `,
    )
    .not("current_period_end", "is", null)
    .limit(500);

  if (error) {
    return NextResponse.json({ error: "Could not load subscriptions for lifecycle sweep." }, { status: 500 });
  }

  const now = new Date();
  let evaluated = 0;
  let transitioned = 0;
  let noticesSent = 0;
  let emailsSent = 0;

  for (const row of subs ?? []) {
    const r = row as Record<string, unknown>;
    const planRaw = r.subscription_plans;
    const plan = (Array.isArray(planRaw) ? planRaw[0] : planRaw) as Record<string, unknown> | undefined;
    const tenantRaw = r.tenants;
    const tenant = (Array.isArray(tenantRaw) ? tenantRaw[0] : tenantRaw) as
      | Record<string, unknown>
      | undefined;
    if (!plan || !tenant) continue;

    evaluated += 1;
    const tenantId = String(r.tenant_id);
    const subId = String(r.id);
    const currentStatus = String(r.status ?? "active") as TenantLifecycle;
    const decision = evaluateSubscriptionLifecycle({
      currentStatus,
      planCode: String(plan.code ?? "free"),
      currentPeriodEnd: r.current_period_end ? String(r.current_period_end) : null,
      cancelAtPeriodEnd: Boolean(r.cancel_at_period_end),
      lastReminder7dAt: r.last_reminder_7d_at ? String(r.last_reminder_7d_at) : null,
      lastReminder3dAt: r.last_reminder_3d_at ? String(r.last_reminder_3d_at) : null,
      lastExpiryNoticeAt: r.last_expiry_notice_at ? String(r.last_expiry_notice_at) : null,
      lastSuspensionNoticeAt: r.last_suspension_notice_at ? String(r.last_suspension_notice_at) : null,
      now,
    });

    const periodTag = String(r.current_period_end ?? "none").slice(0, 10);
    const subUpdates: Record<string, unknown> = {};

    if (decision.nextStatus !== currentStatus) {
      subUpdates.status = decision.nextStatus;
      if (decision.graceEndsAt) subUpdates.grace_ends_at = decision.graceEndsAt;
      if (decision.suspendedAt) subUpdates.suspended_at = decision.suspendedAt;
      if (decision.reservationEndsAt) subUpdates.reservation_ends_at = decision.reservationEndsAt;
      if (decision.releaseEligibleAt) subUpdates.release_eligible_at = decision.releaseEligibleAt;
      if (decision.daysPastExpiry >= 0) {
        subUpdates.expired_at = r.current_period_end;
      }

      await admin
        .from("tenants")
        .update({
          lifecycle_status: decision.nextStatus,
          status_changed_at: now.toISOString(),
        })
        .eq("id", tenantId)
        .neq("lifecycle_status", "closed");

      if (!decision.storefrontShouldBeLive) {
        await admin
          .from("stores")
          .update({ is_live: false })
          .eq("tenant_id", tenantId)
          .is("subdomain_released_at", null);
      }

      transitioned += 1;
    }

    for (const notice of decision.noticesToSend) {
      const dedupeKey = `lifecycle:${subId}:${periodTag}:${notice}`;
      const { error: evErr } = await admin.from("subscription_lifecycle_events").insert({
        tenant_id: tenantId,
        subscription_id: subId,
        event_type: `subscription.${notice}`,
        dedupe_key: dedupeKey,
        from_status: currentStatus,
        to_status: decision.nextStatus,
        details_json: {
          days_past_expiry: decision.daysPastExpiry,
          storefront_live: decision.storefrontShouldBeLive,
          dashboard_access: decision.dashboardAccess,
        },
      });

      // Skip if already processed (idempotency)
      if (evErr && evErr.code === "23505") continue;

      const copy = noticeContent(
        notice,
        String(tenant.business_name ?? "Your store"),
        String(plan.name ?? "Bizstorerify"),
      );
      const delivery = await sendSubscriptionNotification({
        tenantId,
        recipientUserId: String(tenant.owner_user_id),
        recipientEmail: tenant.support_email ? String(tenant.support_email) : null,
        eventType: `subscription.${notice}`,
        title: copy.title,
        body: copy.body,
        actionUrl: "/dashboard/settings/billing",
      });

      noticesSent += delivery.inAppCreated ? 1 : 0;
      emailsSent += delivery.emailSent ? 1 : 0;

      if (notice === "reminder_7d") subUpdates.last_reminder_7d_at = now.toISOString();
      if (notice === "reminder_3d") subUpdates.last_reminder_3d_at = now.toISOString();
      if (notice === "expired_notice") subUpdates.last_expiry_notice_at = now.toISOString();
      if (notice === "store_suspended") subUpdates.last_suspension_notice_at = now.toISOString();
    }

    if (Object.keys(subUpdates).length > 0) {
      await admin.from("subscriptions").update(subUpdates).eq("id", subId);
    }
  }

  return NextResponse.json({
    ok: true,
    evaluated,
    transitioned,
    noticesSent,
    emailsSent,
    ranAt: now.toISOString(),
  });
}

// Vercel Cron invokes GET with Authorization: Bearer CRON_SHARED_SECRET; POST supported too.
export async function GET(req: NextRequest) {
  return runLifecycleSweep(req);
}

export async function POST(req: NextRequest) {
  return runLifecycleSweep(req);
}
