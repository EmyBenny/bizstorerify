import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  canUseFeature,
  evaluateDowngradeImpact,
  isWithinLimit,
  parsePlanEntitlements,
} from "@/lib/billing/entitlements";
import {
  aggregateSubscriptionFinancials,
  calculateRecurringRevenue,
  escapeCsvCell,
} from "@/lib/billing/financials";
import { evaluateSubscriptionLifecycle } from "@/lib/billing/lifecycle";
import {
  generateSubscriptionPaymentReference,
  isPlatformPaystackConfigured,
  verifyPlatformPaystackWebhookSignature,
} from "@/lib/billing/paystack-platform";
import { generateInvoicePdfBuffer } from "@/lib/billing/pdf-invoice";
import { PaystackProvider, verifyPaystackSignature } from "@/lib/payments/paystack";

describe("Phase 8 centralized plan entitlements & non-destructive downgrades", () => {
  it("parses dynamic database limits/features and evaluates limits cleanly", () => {
    const entitlements = parsePlanEntitlements(
      { max_products: 250, max_staff: 3, custom_domains: 1, storage_mb: 2048, ai_credits_monthly: 50 },
      { custom_domain: true, advanced_analytics: false, ai_access: true, marketing_tools: true, integrations: false },
    );

    expect(canUseFeature(entitlements, "customDomain")).toBe(true);
    expect(canUseFeature(entitlements, "advancedAnalytics")).toBe(false);
    expect(canUseFeature(entitlements, "aiAccess")).toBe(true);
    expect(isWithinLimit(entitlements, "maxProducts", 249, 1)).toBe(true);
    expect(isWithinLimit(entitlements, "maxProducts", 250, 1)).toBe(false);
    expect(isWithinLimit(entitlements, "customDomains", 0, 1)).toBe(true);
    expect(isWithinLimit(entitlements, "customDomains", 1, 1)).toBe(false);
  });

  it("warns on downgrade without deleting merchant data", () => {
    const freeEntitlements = parsePlanEntitlements(
      { max_products: 25, max_staff: 1, custom_domains: 0, storage_mb: 250 },
      { custom_domain: false },
    );
    const warnings = evaluateDowngradeImpact(freeEntitlements, {
      productsCount: 60,
      staffCount: 3,
      customDomainsCount: 1,
      storageUsedMb: 400,
    });
    expect(warnings).toHaveLength(4);
    expect(warnings[0]?.message).toContain("preserved");
    expect(warnings[3]?.message).toContain("never deleted");
  });
});

describe("Phase 8 subscription lifecycle schedule (7d/3d/0d/1-7d/8-30d/31-90d/>90d)", () => {
  const baseInput = {
    currentStatus: "active" as const,
    planCode: "starter",
    cancelAtPeriodEnd: false,
    lastReminder7dAt: null,
    lastReminder3dAt: null,
    lastExpiryNoticeAt: null,
    lastSuspensionNoticeAt: null,
  };
  const now = new Date("2026-06-15T12:00:00.000Z");
  const dayMs = 86_400_000;

  it("emits 7-day and 3-day renewal reminders before expiry", () => {
    const d7 = evaluateSubscriptionLifecycle({
      ...baseInput,
      currentPeriodEnd: new Date(now.getTime() + 6 * dayMs).toISOString(),
      now,
    });
    expect(d7.nextStatus).toBe("active");
    expect(d7.storefrontShouldBeLive).toBe(true);
    expect(d7.noticesToSend).toContain("reminder_7d");

    const d3 = evaluateSubscriptionLifecycle({
      ...baseInput,
      currentPeriodEnd: new Date(now.getTime() + 2 * dayMs).toISOString(),
      lastReminder7dAt: now.toISOString(),
      now,
    });
    expect(d3.noticesToSend).toContain("reminder_3d");
    expect(d3.noticesToSend).not.toContain("reminder_7d");
  });

  it("handles expiry day (0), grace period (days 1-7), suspension (8-30), reservation (31-90), and release eligibility (>90)", () => {
    const day0 = evaluateSubscriptionLifecycle({
      ...baseInput,
      currentPeriodEnd: new Date(now.getTime() - 1000).toISOString(),
      now,
    });
    expect(day0.nextStatus).toBe("expired");
    expect(day0.storefrontShouldBeLive).toBe(true);
    expect(day0.noticesToSend).toContain("expired_notice");

    const day4 = evaluateSubscriptionLifecycle({
      ...baseInput,
      currentPeriodEnd: new Date(now.getTime() - 4 * dayMs).toISOString(),
      lastExpiryNoticeAt: now.toISOString(),
      now,
    });
    expect(day4.nextStatus).toBe("grace_period");
    expect(day4.storefrontShouldBeLive).toBe(true);
    expect(day4.dashboardAccess).toBe("full");

    const day15 = evaluateSubscriptionLifecycle({
      ...baseInput,
      currentStatus: "grace_period",
      currentPeriodEnd: new Date(now.getTime() - 15 * dayMs).toISOString(),
      now,
    });
    expect(day15.nextStatus).toBe("suspended");
    expect(day15.storefrontShouldBeLive).toBe(false);
    expect(day15.dashboardAccess).toBe("limited_renew_export");
    expect(day15.preserveData).toBe(true);
    expect(day15.noticesToSend).toContain("store_suspended");

    const day45 = evaluateSubscriptionLifecycle({
      ...baseInput,
      currentStatus: "suspended",
      currentPeriodEnd: new Date(now.getTime() - 45 * dayMs).toISOString(),
      lastSuspensionNoticeAt: now.toISOString(),
      now,
    });
    expect(day45.nextStatus).toBe("subdomain_reserved");
    expect(day45.storefrontShouldBeLive).toBe(false);
    expect(day45.subdomainReserved).toBe(true);
    expect(day45.eligibleForRelease).toBe(false);

    const day95 = evaluateSubscriptionLifecycle({
      ...baseInput,
      currentStatus: "subdomain_reserved",
      currentPeriodEnd: new Date(now.getTime() - 95 * dayMs).toISOString(),
      now,
    });
    expect(day95.nextStatus).toBe("eligible_for_release");
    expect(day95.eligibleForRelease).toBe(true);
    expect(day95.preserveData).toBe(true);
  });

  it("never expires Free plan accounts without a period end", () => {
    const free = evaluateSubscriptionLifecycle({
      ...baseInput,
      planCode: "free",
      currentPeriodEnd: null,
      now,
    });
    expect(free.nextStatus).toBe("active");
    expect(free.storefrontShouldBeLive).toBe(true);
    expect(free.noticesToSend).toEqual([]);
  });
});

describe("Phase 8 platform Paystack integration (mocked unit tests)", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.PAYSTACK_SECRET_KEY;
    delete process.env.PAYSTACK_WEBHOOK_SECRET;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("reports honestly when platform Paystack credentials are absent", () => {
    expect(isPlatformPaystackConfigured()).toBe(false);
    expect(verifyPlatformPaystackWebhookSignature("{}", "deadbeef")).toBe(false);
  });

  it("generates unique SP-SUB prefixed payment references and verifies HMAC-SHA512 webhook signatures", () => {
    const ref1 = generateSubscriptionPaymentReference("professional");
    const ref2 = generateSubscriptionPaymentReference("professional");
    expect(ref1).toMatch(/^SP-SUB-PROFESSI-[A-Z0-9]+-[A-F0-9]{12}$/);
    expect(ref1).not.toBe(ref2);

    const secret = "sk_test_placeholder_1234567890";
    process.env.PAYSTACK_WEBHOOK_SECRET = secret;
    const rawBody = JSON.stringify({ event: "charge.success", data: { reference: ref1, amount: 2000000 } });
    const sig = crypto.createHmac("sha512", secret).update(rawBody, "utf8").digest("hex");

    expect(verifyPlatformPaystackWebhookSignature(rawBody, sig)).toBe(true);
    expect(verifyPlatformPaystackWebhookSignature(`${rawBody} `, sig)).toBe(false);
    expect(verifyPaystackSignature(rawBody, "invalid", secret)).toBe(false);
  });

  it("initializes and verifies mocked Paystack subscription transactions using integer minor units", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("/transaction/initialize")) {
        return new Response(
          JSON.stringify({
            status: true,
            data: {
              authorization_url: "https://checkout.paystack.com/mock-session",
              access_code: "acc_mock_123",
              reference: "SP-SUB-STARTER-TEST-1",
            },
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          status: true,
          data: {
            id: 998877,
            reference: "SP-SUB-STARTER-TEST-1",
            status: "success",
            amount: 750000,
            fees: 11250,
            currency: "NGN",
            channel: "card",
            paid_at: "2026-06-15T12:00:00.000Z",
          },
        }),
        { status: 200 },
      );
    });

    const provider = new PaystackProvider({
      secretKey: "sk_test_mock_secret_123456",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const init = await provider.initializeCharge({
      reference: "SP-SUB-STARTER-TEST-1",
      amountMinor: 750_000n,
      currency: "NGN",
      customerEmail: "owner@example.com",
      callbackUrl: "http://localhost:3000/dashboard/settings/billing/callback",
    });
    expect(init.authorizationUrl).toContain("paystack.com");

    const verified = await provider.verifyTransaction("SP-SUB-STARTER-TEST-1");
    expect(verified.status).toBe("succeeded");
    expect(verified.amountMinor).toBe(750_000n);
    expect(verified.feesMinor).toBe(11_250n);
  });
});

describe("Phase 8 financial reporting & PDF invoice generation", () => {
  it("computes exact BigInt MRR/ARR, plan/period breakdowns, and neutralizes CSV formula injection", () => {
    const rr = calculateRecurringRevenue(
      [
        {
          status: "active",
          billingInterval: "monthly",
          monthlyPriceMinor: 750_000n,
          annualPriceMinor: 7_500_000n,
          currency: "NGN",
        },
        {
          status: "active",
          billingInterval: "annual",
          monthlyPriceMinor: 2_000_000n,
          annualPriceMinor: 20_000_000n,
          currency: "NGN",
        },
        {
          status: "suspended",
          billingInterval: "monthly",
          monthlyPriceMinor: 5_000_000n,
          annualPriceMinor: 50_000_000n,
          currency: "NGN",
        },
      ],
      "NGN",
    );

    expect(rr.activePaidSubscriptions).toBe(2);
    expect(rr.arrMinor).toBe(29_000_000n); // (750k * 12) + 20M
    expect(rr.mrrMinor).toBe(2_416_667n); // 750k + round(20M / 12)

    const fin = aggregateSubscriptionFinancials(
      [
        {
          planCode: "starter",
          planName: "Starter",
          billingInterval: "monthly",
          status: "succeeded",
          amountMinor: 750_000n,
          refundedAmountMinor: 0n,
          currency: "NGN",
          paidAt: "2026-06-10T10:00:00.000Z",
        },
        {
          planCode: "professional",
          planName: "Professional",
          billingInterval: "monthly",
          status: "failed",
          amountMinor: 2_000_000n,
          refundedAmountMinor: 0n,
          currency: "NGN",
          paidAt: null,
        },
        {
          planCode: "starter",
          planName: "Starter",
          billingInterval: "monthly",
          status: "refunded",
          amountMinor: 750_000n,
          refundedAmountMinor: 750_000n,
          currency: "NGN",
          paidAt: "2026-05-10T10:00:00.000Z",
        },
      ],
      "NGN",
    );

    expect(fin.grossSucceededMinor).toBe(750_000n);
    expect(fin.totalRefundedMinor).toBe(750_000n);
    expect(fin.netRevenueMinor).toBe(0n);
    expect(fin.succeededCount).toBe(1);
    expect(fin.failedCount).toBe(1);
    expect(fin.refundedCount).toBe(1);

    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("Acme, Ltd")).toBe('"Acme, Ltd"');
  });

  it("generates a valid PDF 1.4 subscription invoice buffer with Bizstorerify details", () => {
    const pdf = generateInvoicePdfBuffer({
      invoiceNumber: "SP-INV-202606-000001",
      issuedAt: "2026-06-15T12:00:00.000Z",
      status: "paid",
      providerReference: "SP-SUB-STARTER-TEST-1",
      platformName: "Bizstorerify",
      platformOwner: "Benny Digital Access",
      supportEmail: "support@bizstorerify.com",
      merchantName: "Amanda Boutique",
      merchantEmail: "owner@amandaboutique.com",
      merchantAddress: "14 Victoria Island, Lagos, NG",
      planName: "Starter",
      billingInterval: "monthly",
      periodStart: "2026-06-15T00:00:00.000Z",
      periodEnd: "2026-07-15T00:00:00.000Z",
      amountMinor: "750000",
      currency: "NGN",
    });

    const text = pdf.toString("utf8");
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("SP-INV-202606-000001");
    expect(text).toContain("Benny Digital Access");
    expect(text).toContain("Amanda Boutique");
    expect(text).toContain("SP-SUB-STARTER-TEST-1");
    expect(text).toContain("%%EOF");
  });
});
