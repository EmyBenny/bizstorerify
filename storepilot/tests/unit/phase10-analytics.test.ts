import { describe, expect, it } from "vitest";
import {
  classifyCustomerSegments,
  computeFinancialSummariesByCurrency,
  computeProductAndCategoryAnalytics,
  computeRevenueTrend,
  resolveDateRange,
  type AnalyticsCatalogProductInput,
  type AnalyticsOrderInput,
  type AnalyticsOrderItemInput,
} from "@/lib/analytics/calculations";

const NOW = new Date("2026-12-30T12:00:00.000Z");

describe("Phase 10 analytics date ranges & financial accuracy", () => {
  it("resolves all supported presets deterministically in UTC", () => {
    expect(resolveDateRange("today", null, null, NOW).fromIso).toBe("2026-12-30");
    expect(resolveDateRange("yesterday", null, null, NOW).fromIso).toBe("2026-12-29");
    expect(resolveDateRange("7d", null, null, NOW).fromIso).toBe("2026-12-24");
    expect(resolveDateRange("30d", null, null, NOW).fromIso).toBe("2026-12-01");
    expect(resolveDateRange("this_month", null, null, NOW).fromIso).toBe("2026-12-01");
    const prev = resolveDateRange("prev_month", null, null, NOW);
    expect(prev.fromIso).toBe("2026-11-01");
    expect(prev.toIso).toBe("2026-11-30");
    const custom = resolveDateRange("custom", "2026-10-01", "2026-10-15", NOW);
    expect(custom.fromIso).toBe("2026-10-01");
    expect(custom.toIso).toBe("2026-10-15");
  });

  it("excludes pending/failed orders, deduplicates order IDs, separates currencies, and distinguishes gross vs net vs profit", () => {
    const window = resolveDateRange("30d", null, null, NOW);
    const orders: AnalyticsOrderInput[] = [
      {
        id: "ord-1",
        customerEmail: "ada@example.com",
        currency: "NGN",
        paymentStatus: "paid",
        subtotalMinor: 100000n,
        discountMinor: 10000n,
        shippingMinor: 5000n,
        taxMinor: 6750n,
        totalMinor: 101750n,
        refundedMinor: 20000n,
        paymentFeesMinor: 1500n,
        createdAt: "2026-12-20T10:00:00.000Z",
        paidAt: "2026-12-20T10:05:00.000Z",
      },
      // Duplicate order ID (must not double count)
      {
        id: "ord-1",
        customerEmail: "ada@example.com",
        currency: "NGN",
        paymentStatus: "paid",
        subtotalMinor: 100000n,
        discountMinor: 10000n,
        shippingMinor: 5000n,
        taxMinor: 6750n,
        totalMinor: 101750n,
        refundedMinor: 20000n,
        paymentFeesMinor: 1500n,
        createdAt: "2026-12-20T10:00:00.000Z",
        paidAt: "2026-12-20T10:05:00.000Z",
      },
      // Pending order (must be excluded from sales)
      {
        id: "ord-pending",
        customerEmail: "pending@example.com",
        currency: "NGN",
        paymentStatus: "pending",
        subtotalMinor: 500000n,
        discountMinor: 0n,
        shippingMinor: 0n,
        taxMinor: 0n,
        totalMinor: 500000n,
        refundedMinor: 0n,
        paymentFeesMinor: null,
        createdAt: "2026-12-21T10:00:00.000Z",
        paidAt: null,
      },
      // Failed order (must be excluded from sales)
      {
        id: "ord-failed",
        customerEmail: "failed@example.com",
        currency: "NGN",
        paymentStatus: "failed",
        subtotalMinor: 300000n,
        discountMinor: 0n,
        shippingMinor: 0n,
        taxMinor: 0n,
        totalMinor: 300000n,
        refundedMinor: 0n,
        paymentFeesMinor: null,
        createdAt: "2026-12-21T11:00:00.000Z",
        paidAt: null,
      },
      // USD order (must stay separated from NGN)
      {
        id: "ord-usd",
        customerEmail: "global@example.com",
        currency: "USD",
        paymentStatus: "paid",
        subtotalMinor: 5000n,
        discountMinor: 0n,
        shippingMinor: 1000n,
        taxMinor: 0n,
        totalMinor: 6000n,
        refundedMinor: 0n,
        paymentFeesMinor: null,
        createdAt: "2026-12-22T10:00:00.000Z",
        paidAt: "2026-12-22T10:02:00.000Z",
      },
    ];

    const items: AnalyticsOrderItemInput[] = [
      {
        orderId: "ord-1",
        productId: "p1",
        productName: "Bag",
        sku: "BG-1",
        quantity: 2,
        lineTotalMinor: 100000n,
        unitCostMinor: 20000n,
      },
      {
        orderId: "ord-usd",
        productId: "p2",
        productName: "Course",
        sku: "CR-1",
        quantity: 1,
        lineTotalMinor: 5000n,
        unitCostMinor: null,
      },
    ];

    const priorEmails = new Map<string, Set<string>>([["NGN", new Set(["ada@example.com"])]]);
    const summaries = computeFinancialSummariesByCurrency({
      orders,
      orderItems: items,
      window,
      allPriorPaidOrderEmailsByCurrency: priorEmails,
    });

    expect(summaries).toHaveLength(2);
    const ngn = summaries.find((s) => s.currency === "NGN")!;
    const usd = summaries.find((s) => s.currency === "USD")!;

    expect(ngn.paidOrderCount).toBe(1);
    expect(ngn.pendingOrderCount).toBe(1);
    expect(ngn.failedOrderCount).toBe(1);
    expect(ngn.grossSalesMinor).toBe("100000");
    expect(ngn.discountsMinor).toBe("10000");
    expect(ngn.refundsMinor).toBe("20000");
    expect(ngn.taxesMinor).toBe("6750");
    expect(ngn.shippingMinor).toBe("5000");
    expect(ngn.netSalesMinor).toBe("70000"); // 100000 - 10000 - 20000
    expect(ngn.cogsMinor).toBe("40000"); // 2 * 20000
    expect(ngn.paymentFeesMinor).toBe("1500");
    expect(ngn.estimatedProfitMinor).toBe("28500"); // 70000 - 40000 - 1500
    expect(ngn.returningCustomers).toBe(1);
    expect(ngn.newCustomers).toBe(0);

    expect(usd.grossSalesMinor).toBe("5000");
    expect(usd.cogsMinor).toBeNull();
    expect(usd.estimatedProfitMinor).toBeNull(); // Never label revenue as profit!
    expect(usd.newCustomers).toBe(1);
  });

  it("computes daily trends, product best sellers, no-sales products, categories, and turnover", () => {
    const window = resolveDateRange("7d", null, null, NOW);
    const catalog: AnalyticsCatalogProductInput[] = [
      { id: "p1", name: "Leather Tote", sku: "LT-1", categoryId: "c1", categoryName: "Bags", currency: "NGN", status: "published", stockLevel: 6, costPriceMinor: 1000n },
      { id: "p2", name: "Silk Scarf", sku: "SS-1", categoryId: "c2", categoryName: "Accessories", currency: "NGN", status: "published", stockLevel: 10, costPriceMinor: null },
    ];
    const orders: AnalyticsOrderInput[] = [
      {
        id: "o1",
        customerEmail: "a@example.com",
        currency: "NGN",
        paymentStatus: "paid",
        subtotalMinor: 40000n,
        discountMinor: 0n,
        shippingMinor: 0n,
        taxMinor: 0n,
        totalMinor: 40000n,
        refundedMinor: 0n,
        paymentFeesMinor: null,
        createdAt: "2026-12-28T10:00:00.000Z",
        paidAt: "2026-12-28T10:00:00.000Z",
      },
    ];
    const items: AnalyticsOrderItemInput[] = [
      { orderId: "o1", productId: "p1", productName: "Leather Tote", sku: "LT-1", quantity: 4, lineTotalMinor: 40000n, unitCostMinor: 1000n },
    ];

    const trend = computeRevenueTrend({ orders, currency: "NGN", window });
    expect(trend).toHaveLength(7);
    expect(trend.find((t) => t.date === "2026-12-28")?.netSalesMinor).toBe("40000");

    const res = computeProductAndCategoryAnalytics({
      catalog,
      orders,
      orderItems: items,
      currency: "NGN",
      window,
    });
    expect(res.bestSellers[0]?.productId).toBe("p1");
    expect(res.bestSellers[0]?.inventoryTurnoverPct).toBe(40); // 4 / (4 + 6) * 100
    expect(res.noSalesProducts.map((p) => p.productId)).toEqual(["p2"]);
    expect(res.categories[0]?.categoryName).toBe("Bags");
  });

  it("classifies customer retention segments using configurable thresholds", () => {
    const thresholds = {
      highValueThresholdMinor: 500000n,
      inactiveDaysThreshold: 30,
      frequentBuyerMinOrders: 3,
    };

    const vip = classifyCustomerSegments({
      orderCount: 4,
      totalSpentMinor: 900000n,
      lastPurchaseAt: "2026-12-28T00:00:00.000Z",
      thresholds,
      now: NOW,
    });
    expect(vip).toEqual(expect.arrayContaining(["returning", "frequent_buyer", "high_value"]));
    expect(vip).not.toContain("inactive");

    const lapsed = classifyCustomerSegments({
      orderCount: 1,
      totalSpentMinor: 50000n,
      lastPurchaseAt: "2026-10-01T00:00:00.000Z",
      thresholds,
      now: NOW,
    });
    expect(lapsed).toEqual(expect.arrayContaining(["new", "inactive"]));
  });
});
