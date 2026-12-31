import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { isCartAbandoned } from "@/lib/analytics/calculations";
import { computeOrderTotals, evaluateDiscountMinor, type DiscountRuleInput } from "@/lib/commerce/calculations";
import { sendMarketingEmail } from "@/lib/marketing/email";
import { buildSocialShareLinks, buildUtmUrl } from "@/lib/marketing/social";
import { normalizeWhatsAppPhone, sendWhatsAppTemplateMessage } from "@/lib/marketing/whatsapp";

describe("Phase 10 coupons, abandoned carts, and marketing adapters", () => {
  it("enforces maxDiscountMinor cap on percentage coupons", () => {
    const rule: DiscountRuleInput = {
      code: "CAP10",
      discountType: "percentage",
      valueAmount: 2000n, // 20%
      currency: "NGN",
      minPurchaseMinor: 10000n,
      maxDiscountMinor: 5000n,
      maxUses: 10,
      usedCount: 0,
      startsAt: null,
      expiresAt: null,
      isActive: true,
    };

    const res = evaluateDiscountMinor(100000n, "NGN", rule);
    expect(res.valid).toBe(true);
    expect(res.discountMinor).toBe(5000n);
  });

  it("scopes coupons to eligible products and categories only", () => {
    const totals = computeOrderTotals({
      lines: [
        { unitPriceMinor: 10000n, quantity: 1, productId: "prod-a", categoryId: "cat-1" },
        { unitPriceMinor: 30000n, quantity: 1, productId: "prod-b", categoryId: "cat-2" },
      ],
      currency: "NGN",
      countryCode: "NG",
      hasPhysicalItems: false,
      discountRule: {
        code: "CATA10",
        discountType: "percentage",
        valueAmount: 1000n, // 10%
        currency: "NGN",
        minPurchaseMinor: 0n,
        maxUses: null,
        usedCount: 0,
        startsAt: null,
        expiresAt: null,
        isActive: true,
        appliesTo: "categories",
        applicableCategoryIds: ["cat-1"],
      },
      shippingRule: null,
      taxRule: null,
    });

    expect(totals.discountValid).toBe(true);
    expect(totals.discountMinor).toBe(1000n); // 10% of 10000 only, NOT 40000
    expect(totals.totalMinor).toBe(39000n);
  });

  it("detects abandoned carts accurately and excludes recovered/empty carts", () => {
    const now = new Date("2026-12-30T12:00:00.000Z");
    expect(
      isCartAbandoned({
        lastActivityAt: "2026-12-30T10:30:00.000Z",
        itemCount: 2,
        recoveryStatus: "active",
        thresholdMinutes: 60,
        now,
      }),
    ).toBe(true);

    expect(
      isCartAbandoned({
        lastActivityAt: "2026-12-30T11:40:00.000Z",
        itemCount: 2,
        recoveryStatus: "active",
        thresholdMinutes: 60,
        now,
      }),
    ).toBe(false);

    expect(
      isCartAbandoned({
        lastActivityAt: "2026-12-30T08:00:00.000Z",
        itemCount: 2,
        recoveryStatus: "recovered",
        thresholdMinutes: 60,
        now,
      }),
    ).toBe(false);
  });

  it("builds valid UTM tracking URLs and social share links", () => {
    const url = buildUtmUrl({
      baseUrl: "https://shop.example.com/products/bag",
      source: "Instagram",
      medium: "Social",
      campaign: "Holiday Sale",
    });
    expect(url).toContain("utm_source=instagram");
    expect(url).toContain("utm_medium=social");
    expect(url).toContain("utm_campaign=holiday+sale");

    const shares = buildSocialShareLinks({ url, title: "Leather Bag" });
    expect(shares.whatsapp).toContain("https://wa.me/?text=");
    expect(shares.x).toContain("twitter.com/intent/tweet");
  });

  it("reports honest unconfigured states for email and official WhatsApp Business API", async () => {
    delete process.env.RESEND_API_KEY;
    delete process.env.TRANSACTIONAL_EMAIL_API_KEY;
    delete process.env.TRANSACTIONAL_EMAIL_FROM;
    delete process.env.EMAIL_FROM_ADDRESS;

    const emailRes = await sendMarketingEmail({
      to: "buyer@example.com",
      subject: "Test",
      bodyText: "Hello",
    });
    expect(emailRes.sent).toBe(false);
    expect(emailRes.status).toBe("provider_not_configured");

    const waRes = await sendWhatsAppTemplateMessage({
      config: { enabled: false, phoneNumberId: null, accessToken: null, templateName: null },
      recipientPhone: "+2348012345678",
      templateName: "promo_update",
    });
    expect(waRes.sent).toBe(false);
    expect(waRes.status).toBe("provider_not_configured");
    expect(normalizeWhatsAppPhone("+234 801 234 5678")).toBe("2348012345678");
    expect(normalizeWhatsAppPhone("123")).toBeNull();
  });
});
