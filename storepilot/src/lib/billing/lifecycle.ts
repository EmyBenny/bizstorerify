import type { TenantLifecycle } from "@/types/database";

export type LifecycleNoticeKind =
  | "reminder_7d"
  | "reminder_3d"
  | "expired_notice"
  | "grace_period_started"
  | "store_suspended"
  | "subdomain_reserved"
  | "eligible_for_release";

export interface SubscriptionLifecycleInput {
  currentStatus: TenantLifecycle;
  planCode: string;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  lastReminder7dAt: string | null;
  lastReminder3dAt: string | null;
  lastExpiryNoticeAt: string | null;
  lastSuspensionNoticeAt: string | null;
  now?: Date;
}

export interface SubscriptionLifecycleDecision {
  nextStatus: TenantLifecycle;
  storefrontShouldBeLive: boolean;
  dashboardAccess: "full" | "limited_renew_export";
  preserveData: boolean;
  subdomainReserved: boolean;
  eligibleForRelease: boolean;
  noticesToSend: LifecycleNoticeKind[];
  daysUntilOrPastExpiry: number | null; // positive = before expiry, 0 = expiry day, negative = past expiry
  daysPastExpiry: number;
  graceEndsAt: string | null;
  suspendedAt: string | null;
  reservationEndsAt: string | null;
  releaseEligibleAt: string | null;
}

const MS_PER_DAY = 86_400_000;

function addDays(base: Date, days: number): string {
  return new Date(base.getTime() + days * MS_PER_DAY).toISOString();
}

/**
 * Pure deterministic implementation of the Phase 8 Bizstorerify subscription lifecycle:
 * - 7 days before expiry: renewal reminder
 * - 3 days before expiry: renewal reminder
 * - Day 0 (expiry date): expiry notification
 * - Days 1–7 after expiry: grace_period (storefront ONLINE, full dashboard + renew)
 * - Days 8–30 after expiry: suspended (storefront SUSPENDED, limited dashboard + renew + export)
 * - Days 31–90 after expiry: subdomain_reserved (suspended, data preserved, subdomain reserved)
 * - After day 90: eligible_for_release (only after notices & retention policy checks)
 */
export function evaluateSubscriptionLifecycle(
  input: SubscriptionLifecycleInput,
): SubscriptionLifecycleDecision {
  const now = input.now ?? new Date();

  // Closed tenants stay closed; Free plan never expires on overdue schedule.
  if (input.currentStatus === "closed") {
    return {
      nextStatus: "closed",
      storefrontShouldBeLive: false,
      dashboardAccess: "limited_renew_export",
      preserveData: true,
      subdomainReserved: true,
      eligibleForRelease: false,
      noticesToSend: [],
      daysUntilOrPastExpiry: null,
      daysPastExpiry: 0,
      graceEndsAt: null,
      suspendedAt: null,
      reservationEndsAt: null,
      releaseEligibleAt: null,
    };
  }

  if (input.planCode === "free" && !input.currentPeriodEnd) {
    return {
      nextStatus: "active",
      storefrontShouldBeLive: true,
      dashboardAccess: "full",
      preserveData: true,
      subdomainReserved: false,
      eligibleForRelease: false,
      noticesToSend: [],
      daysUntilOrPastExpiry: null,
      daysPastExpiry: 0,
      graceEndsAt: null,
      suspendedAt: null,
      reservationEndsAt: null,
      releaseEligibleAt: null,
    };
  }

  if (!input.currentPeriodEnd) {
    return {
      nextStatus: input.currentStatus,
      storefrontShouldBeLive:
        input.currentStatus === "active" ||
        input.currentStatus === "trial" ||
        input.currentStatus === "grace_period" ||
        input.currentStatus === "past_due",
      dashboardAccess:
        input.currentStatus === "suspended" ||
        input.currentStatus === "subdomain_reserved" ||
        input.currentStatus === "eligible_for_release"
          ? "limited_renew_export"
          : "full",
      preserveData: true,
      subdomainReserved:
        input.currentStatus === "subdomain_reserved" ||
        input.currentStatus === "eligible_for_release",
      eligibleForRelease: input.currentStatus === "eligible_for_release",
      noticesToSend: [],
      daysUntilOrPastExpiry: null,
      daysPastExpiry: 0,
      graceEndsAt: null,
      suspendedAt: null,
      reservationEndsAt: null,
      releaseEligibleAt: null,
    };
  }

  const periodEnd = new Date(input.currentPeriodEnd);
  const diffMs = periodEnd.getTime() - now.getTime();
  const daysRemaining = Math.ceil(diffMs / MS_PER_DAY);
  const daysPastExpiry = diffMs < 0 ? Math.floor(Math.abs(diffMs) / MS_PER_DAY) : 0;
  const notices: LifecycleNoticeKind[] = [];

  // Before expiry: send 7-day and 3-day reminders (idempotently)
  if (diffMs > 0) {
    if (daysRemaining <= 7 && daysRemaining > 3 && !input.lastReminder7dAt) {
      notices.push("reminder_7d");
    }
    if (daysRemaining <= 3 && daysRemaining >= 1 && !input.lastReminder3dAt) {
      notices.push("reminder_3d");
    }

    return {
      nextStatus: input.currentStatus === "trial" ? "trial" : "active",
      storefrontShouldBeLive: true,
      dashboardAccess: "full",
      preserveData: true,
      subdomainReserved: false,
      eligibleForRelease: false,
      noticesToSend: notices,
      daysUntilOrPastExpiry: daysRemaining,
      daysPastExpiry: 0,
      graceEndsAt: null,
      suspendedAt: null,
      reservationEndsAt: null,
      releaseEligibleAt: null,
    };
  }

  // On expiry date (Day 0) or Days 1–7 after expiry -> grace_period
  if (daysPastExpiry <= 7) {
    if (!input.lastExpiryNoticeAt) {
      notices.push("expired_notice");
    }
    if (daysPastExpiry >= 1 && input.currentStatus !== "grace_period") {
      notices.push("grace_period_started");
    }
    return {
      nextStatus: daysPastExpiry === 0 ? "expired" : "grace_period",
      storefrontShouldBeLive: true, // Grace period keeps storefront online
      dashboardAccess: "full",
      preserveData: true,
      subdomainReserved: false,
      eligibleForRelease: false,
      noticesToSend: notices,
      daysUntilOrPastExpiry: -daysPastExpiry,
      daysPastExpiry,
      graceEndsAt: addDays(periodEnd, 7),
      suspendedAt: null,
      reservationEndsAt: null,
      releaseEligibleAt: addDays(periodEnd, 90),
    };
  }

  // Days 8–30 after expiry -> suspended (storefront suspended, limited dashboard)
  if (daysPastExpiry <= 30) {
    if (!input.lastSuspensionNoticeAt) {
      notices.push("store_suspended");
    }
    return {
      nextStatus: "suspended",
      storefrontShouldBeLive: false,
      dashboardAccess: "limited_renew_export",
      preserveData: true,
      subdomainReserved: false,
      eligibleForRelease: false,
      noticesToSend: notices,
      daysUntilOrPastExpiry: -daysPastExpiry,
      daysPastExpiry,
      graceEndsAt: addDays(periodEnd, 7),
      suspendedAt: addDays(periodEnd, 8),
      reservationEndsAt: addDays(periodEnd, 90),
      releaseEligibleAt: addDays(periodEnd, 90),
    };
  }

  // Days 31–90 after expiry -> subdomain_reserved (store suspended, data preserved, subdomain reserved)
  if (daysPastExpiry <= 90) {
    if (input.currentStatus !== "subdomain_reserved") {
      notices.push("subdomain_reserved");
    }
    return {
      nextStatus: "subdomain_reserved",
      storefrontShouldBeLive: false,
      dashboardAccess: "limited_renew_export",
      preserveData: true,
      subdomainReserved: true,
      eligibleForRelease: false,
      noticesToSend: notices,
      daysUntilOrPastExpiry: -daysPastExpiry,
      daysPastExpiry,
      graceEndsAt: addDays(periodEnd, 7),
      suspendedAt: addDays(periodEnd, 8),
      reservationEndsAt: addDays(periodEnd, 90),
      releaseEligibleAt: addDays(periodEnd, 90),
    };
  }

  // After day 90 -> eligible_for_release (requires notice & retention policy checks before actual release)
  if (input.currentStatus !== "eligible_for_release") {
    notices.push("eligible_for_release");
  }
  return {
    nextStatus: "eligible_for_release",
    storefrontShouldBeLive: false,
    dashboardAccess: "limited_renew_export",
    preserveData: true,
    subdomainReserved: true,
    eligibleForRelease: true,
    noticesToSend: notices,
    daysUntilOrPastExpiry: -daysPastExpiry,
    daysPastExpiry,
    graceEndsAt: addDays(periodEnd, 7),
    suspendedAt: addDays(periodEnd, 8),
    reservationEndsAt: addDays(periodEnd, 90),
    releaseEligibleAt: addDays(periodEnd, 90),
  };
}
