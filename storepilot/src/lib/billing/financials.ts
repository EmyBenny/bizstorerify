import type { BillingInterval, SubscriptionPaymentStatus } from "@/types/billing";
import type { TenantLifecycle } from "@/types/database";

export interface ActiveSubscriptionFinancialRow {
  status: TenantLifecycle;
  billingInterval: BillingInterval;
  monthlyPriceMinor: bigint;
  annualPriceMinor: bigint;
  currency: string;
}

export interface SubscriptionPaymentFinancialRow {
  planCode: string;
  planName: string;
  billingInterval: BillingInterval;
  status: SubscriptionPaymentStatus;
  amountMinor: bigint;
  refundedAmountMinor: bigint;
  currency: string;
  paidAt: string | null;
}

export interface RecurringRevenueSummary {
  mrrMinor: bigint;
  arrMinor: bigint;
  activePaidSubscriptions: number;
}

/**
 * Computes exact MRR and ARR using integer minor units (BigInt only).
 * Annual subscriptions contribute annualPriceMinor / 12 (rounded half-up) to MRR,
 * and monthly subscriptions contribute monthlyPriceMinor * 12 to ARR.
 */
export function calculateRecurringRevenue(
  subscriptions: ActiveSubscriptionFinancialRow[],
  targetCurrency = "NGN",
): RecurringRevenueSummary {
  let mrrMinor = 0n;
  let arrMinor = 0n;
  let activePaidSubscriptions = 0;

  for (const sub of subscriptions) {
    if (sub.currency.toUpperCase() !== targetCurrency.toUpperCase()) continue;
    if (sub.status !== "active" && sub.status !== "grace_period") continue;

    if (sub.billingInterval === "annual") {
      if (sub.annualPriceMinor <= 0n) continue;
      activePaidSubscriptions += 1;
      arrMinor += sub.annualPriceMinor;
      mrrMinor += (sub.annualPriceMinor + 6n) / 12n;
    } else {
      if (sub.monthlyPriceMinor <= 0n) continue;
      activePaidSubscriptions += 1;
      mrrMinor += sub.monthlyPriceMinor;
      arrMinor += sub.monthlyPriceMinor * 12n;
    }
  }

  return { mrrMinor, arrMinor, activePaidSubscriptions };
}

export interface FinancialBreakdownResult {
  grossSucceededMinor: bigint;
  totalRefundedMinor: bigint;
  netRevenueMinor: bigint;
  succeededCount: number;
  failedCount: number;
  refundedCount: number;
  byPlan: Array<{
    planCode: string;
    planName: string;
    revenueMinor: bigint;
    count: number;
  }>;
  byPeriod: Array<{
    period: string; // YYYY-MM
    revenueMinor: bigint;
    count: number;
  }>;
}

export function aggregateSubscriptionFinancials(
  payments: SubscriptionPaymentFinancialRow[],
  targetCurrency = "NGN",
): FinancialBreakdownResult {
  let grossSucceededMinor = 0n;
  let totalRefundedMinor = 0n;
  let succeededCount = 0;
  let failedCount = 0;
  let refundedCount = 0;

  const planMap = new Map<string, { planCode: string; planName: string; revenueMinor: bigint; count: number }>();
  const periodMap = new Map<string, { period: string; revenueMinor: bigint; count: number }>();

  for (const p of payments) {
    if (p.currency.toUpperCase() !== targetCurrency.toUpperCase()) continue;

    if (p.status === "failed") {
      failedCount += 1;
      continue;
    }

    if (p.status === "refunded") {
      refundedCount += 1;
      totalRefundedMinor += p.refundedAmountMinor > 0n ? p.refundedAmountMinor : p.amountMinor;
      continue;
    }

    if (p.status === "succeeded") {
      succeededCount += 1;
      grossSucceededMinor += p.amountMinor;
      totalRefundedMinor += p.refundedAmountMinor;

      const netForRow = p.amountMinor - p.refundedAmountMinor;

      const existingPlan = planMap.get(p.planCode);
      if (existingPlan) {
        existingPlan.revenueMinor += netForRow;
        existingPlan.count += 1;
      } else {
        planMap.set(p.planCode, {
          planCode: p.planCode,
          planName: p.planName,
          revenueMinor: netForRow,
          count: 1,
        });
      }

      const period = p.paidAt ? p.paidAt.slice(0, 7) : "unknown";
      const existingPeriod = periodMap.get(period);
      if (existingPeriod) {
        existingPeriod.revenueMinor += netForRow;
        existingPeriod.count += 1;
      } else {
        periodMap.set(period, { period, revenueMinor: netForRow, count: 1 });
      }
    }
  }

  return {
    grossSucceededMinor,
    totalRefundedMinor,
    netRevenueMinor: grossSucceededMinor - totalRefundedMinor,
    succeededCount,
    failedCount,
    refundedCount,
    byPlan: Array.from(planMap.values()).sort((a, b) =>
      b.revenueMinor > a.revenueMinor ? 1 : b.revenueMinor < a.revenueMinor ? -1 : 0,
    ),
    byPeriod: Array.from(periodMap.values()).sort((a, b) => b.period.localeCompare(a.period)),
  };
}

/**
 * Escapes CSV cells and neutralizes spreadsheet formula injection (=, +, -, @, tab, CR).
 */
export function escapeCsvCell(raw: string | number | null | undefined): string {
  const str = String(raw ?? "");
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}
