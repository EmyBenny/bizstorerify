import type {
  CategoryPerformanceRow,
  CurrencyFinancialSummary,
  CustomerSegment,
  DateRangePreset,
  DateRangeWindow,
  ProductPerformanceRow,
  RevenueTrendPoint,
  SegmentThresholds,
} from "@/types/phase10";

const DAY_MS = 86_400_000;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function startOfUtcDay(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

/**
 * Resolves a reporting window in UTC using deterministic date boundaries.
 * `endMs` is exclusive so timestamp comparisons are always `t >= startMs && t < endMs`.
 */
export function resolveDateRange(
  presetInput: string | null | undefined,
  customFrom?: string | null,
  customTo?: string | null,
  now = new Date(),
): DateRangeWindow {
  const todayStart = startOfUtcDay(now);
  const preset: DateRangePreset = isValidPreset(presetInput) ? presetInput : "30d";

  if (preset === "today") {
    const iso = formatUtcDate(new Date(todayStart));
    return { preset, fromIso: iso, toIso: iso, startMs: todayStart, endMs: todayStart + DAY_MS, label: "Today" };
  }

  if (preset === "yesterday") {
    const yStart = todayStart - DAY_MS;
    const iso = formatUtcDate(new Date(yStart));
    return { preset, fromIso: iso, toIso: iso, startMs: yStart, endMs: todayStart, label: "Yesterday" };
  }

  if (preset === "7d") {
    const startMs = todayStart - 6 * DAY_MS;
    return {
      preset,
      fromIso: formatUtcDate(new Date(startMs)),
      toIso: formatUtcDate(new Date(todayStart)),
      startMs,
      endMs: todayStart + DAY_MS,
      label: "Last 7 days",
    };
  }

  if (preset === "90d") {
    const startMs = todayStart - 89 * DAY_MS;
    return {
      preset,
      fromIso: formatUtcDate(new Date(startMs)),
      toIso: formatUtcDate(new Date(todayStart)),
      startMs,
      endMs: todayStart + DAY_MS,
      label: "Last 90 days",
    };
  }

  if (preset === "this_month") {
    const startMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
    return {
      preset,
      fromIso: formatUtcDate(new Date(startMs)),
      toIso: formatUtcDate(new Date(todayStart)),
      startMs,
      endMs: todayStart + DAY_MS,
      label: "This month",
    };
  }

  if (preset === "prev_month") {
    const startMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1);
    const endMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
    return {
      preset,
      fromIso: formatUtcDate(new Date(startMs)),
      toIso: formatUtcDate(new Date(endMs - DAY_MS)),
      startMs,
      endMs,
      label: "Previous month",
    };
  }

  if (
    preset === "custom" &&
    customFrom &&
    customTo &&
    ISO_DATE_RE.test(customFrom) &&
    ISO_DATE_RE.test(customTo)
  ) {
    const fromMs = Date.parse(`${customFrom}T00:00:00.000Z`);
    const toMs = Date.parse(`${customTo}T00:00:00.000Z`);
    if (Number.isFinite(fromMs) && Number.isFinite(toMs) && fromMs <= toMs) {
      return {
        preset: "custom",
        fromIso: customFrom,
        toIso: customTo,
        startMs: fromMs,
        endMs: toMs + DAY_MS,
        label: `${customFrom} to ${customTo}`,
      };
    }
  }

  // Default: last 30 days
  const startMs = todayStart - 29 * DAY_MS;
  return {
    preset: "30d",
    fromIso: formatUtcDate(new Date(startMs)),
    toIso: formatUtcDate(new Date(todayStart)),
    startMs,
    endMs: todayStart + DAY_MS,
    label: "Last 30 days",
  };
}

function isValidPreset(value: string | null | undefined): value is DateRangePreset {
  return (
    value === "today" ||
    value === "yesterday" ||
    value === "7d" ||
    value === "30d" ||
    value === "90d" ||
    value === "this_month" ||
    value === "prev_month" ||
    value === "custom"
  );
}

export interface AnalyticsOrderInput {
  id: string;
  customerEmail: string;
  currency: string;
  paymentStatus: string;
  subtotalMinor: bigint;
  discountMinor: bigint;
  shippingMinor: bigint;
  taxMinor: bigint;
  totalMinor: bigint;
  refundedMinor: bigint;
  paymentFeesMinor: bigint | null;
  createdAt: string;
  paidAt: string | null;
}

export interface AnalyticsOrderItemInput {
  orderId: string;
  productId: string | null;
  productName: string;
  sku: string | null;
  quantity: number;
  lineTotalMinor: bigint;
  unitCostMinor: bigint | null; // null when merchant has not recorded cost
}

export interface AnalyticsCatalogProductInput {
  id: string;
  name: string;
  sku: string | null;
  categoryId: string | null;
  categoryName: string;
  currency: string;
  status: string;
  stockLevel: number | null;
  costPriceMinor: bigint | null;
}

const PAID_STATUSES = new Set(["paid", "partially_refunded", "refunded"]);

export function isPaidOrderStatus(status: string): boolean {
  return PAID_STATUSES.has(status);
}

function toBigIntSafe(v: bigint | number | string | null | undefined): bigint {
  if (typeof v === "bigint") return v;
  if (v === null || v === undefined || v === "") return 0n;
  try {
    return BigInt(String(v));
  } catch {
    return 0n;
  }
}

/**
 * Computes strictly currency-separated financial summaries using integer BigInt math.
 * - Pending and failed orders are NEVER counted as sales.
 * - Duplicate order IDs are ignored so retries/webhooks never double-count revenue.
 * - Net sales = gross item subtotals - discounts - refunds (distinct from taxes/shipping).
 * - Profit is ONLY computed when product COGS exists; never labels revenue as profit.
 */
export function computeFinancialSummariesByCurrency(params: {
  orders: ReadonlyArray<AnalyticsOrderInput>;
  orderItems: ReadonlyArray<AnalyticsOrderItemInput>;
  window: DateRangeWindow;
  allPriorPaidOrderEmailsByCurrency?: Map<string, Set<string>>;
}): CurrencyFinancialSummary[] {
  const { orders, orderItems, window, allPriorPaidOrderEmailsByCurrency } = params;

  const seenOrderIds = new Set<string>();
  const itemsByOrder = new Map<string, AnalyticsOrderItemInput[]>();
  for (const item of orderItems) {
    const arr = itemsByOrder.get(item.orderId) ?? [];
    arr.push(item);
    itemsByOrder.set(item.orderId, arr);
  }

  interface Bucket {
    paidOrderCount: number;
    totalOrderCount: number;
    pendingOrderCount: number;
    failedOrderCount: number;
    gross: bigint;
    discounts: bigint;
    refunds: bigint;
    taxes: bigint;
    shipping: bigint;
    totalCollected: bigint;
    fees: bigint;
    hasAnyFees: boolean;
    cogs: bigint;
    paidItemCount: number;
    paidItemWithCostCount: number;
    customerCountsInWindow: Map<string, number>;
  }

  const buckets = new Map<string, Bucket>();
  const getBucket = (currency: string): Bucket => {
    const key = currency.toUpperCase();
    let b = buckets.get(key);
    if (!b) {
      b = {
        paidOrderCount: 0,
        totalOrderCount: 0,
        pendingOrderCount: 0,
        failedOrderCount: 0,
        gross: 0n,
        discounts: 0n,
        refunds: 0n,
        taxes: 0n,
        shipping: 0n,
        totalCollected: 0n,
        fees: 0n,
        hasAnyFees: false,
        cogs: 0n,
        paidItemCount: 0,
        paidItemWithCostCount: 0,
        customerCountsInWindow: new Map(),
      };
      buckets.set(key, b);
    }
    return b;
  };

  for (const order of orders) {
    if (seenOrderIds.has(order.id)) continue;
    seenOrderIds.add(order.id);

    const tsSource = isPaidOrderStatus(order.paymentStatus) && order.paidAt ? order.paidAt : order.createdAt;
    const ts = Date.parse(tsSource);
    if (!Number.isFinite(ts) || ts < window.startMs || ts >= window.endMs) continue;

    const cur = order.currency.toUpperCase();
    const b = getBucket(cur);
    b.totalOrderCount += 1;

    if (order.paymentStatus === "pending" || order.paymentStatus === "processing") {
      b.pendingOrderCount += 1;
      continue;
    }
    if (order.paymentStatus === "failed") {
      b.failedOrderCount += 1;
      continue;
    }
    if (!isPaidOrderStatus(order.paymentStatus)) {
      continue;
    }

    b.paidOrderCount += 1;
    b.gross += toBigIntSafe(order.subtotalMinor);
    b.discounts += toBigIntSafe(order.discountMinor);
    b.refunds += toBigIntSafe(order.refundedMinor);
    b.taxes += toBigIntSafe(order.taxMinor);
    b.shipping += toBigIntSafe(order.shippingMinor);
    b.totalCollected += toBigIntSafe(order.totalMinor) - toBigIntSafe(order.refundedMinor);

    if (order.paymentFeesMinor !== null) {
      b.hasAnyFees = true;
      b.fees += toBigIntSafe(order.paymentFeesMinor);
    }

    const emailKey = order.customerEmail.trim().toLowerCase();
    if (emailKey) {
      b.customerCountsInWindow.set(emailKey, (b.customerCountsInWindow.get(emailKey) ?? 0) + 1);
    }

    const oItems = itemsByOrder.get(order.id) ?? [];
    for (const item of oItems) {
      b.paidItemCount += 1;
      if (item.unitCostMinor !== null && item.unitCostMinor > 0n) {
        b.paidItemWithCostCount += 1;
        b.cogs += item.unitCostMinor * BigInt(Math.max(0, item.quantity));
      }
    }
  }

  const summaries: CurrencyFinancialSummary[] = [];
  for (const [currency, b] of Array.from(buckets.entries()).sort(([a], [c]) => a.localeCompare(c))) {
    const netSales = b.gross - b.discounts - b.refunds;
    const aov = b.paidOrderCount > 0 ? (b.gross - b.discounts) / BigInt(b.paidOrderCount) : 0n;
    const hasCompleteCostData = b.paidItemCount > 0 && b.paidItemWithCostCount === b.paidItemCount;
    const cogsOut = b.paidItemWithCostCount > 0 ? b.cogs : null;
    const profitOut =
      hasCompleteCostData
        ? netSales - b.cogs - (b.hasAnyFees ? b.fees : 0n)
        : null;

    const priorEmails = allPriorPaidOrderEmailsByCurrency?.get(currency) ?? new Set<string>();
    let newCustomers = 0;
    let returningCustomers = 0;
    for (const [email, countInWindow] of b.customerCountsInWindow.entries()) {
      if (priorEmails.has(email) || countInWindow > 1) {
        returningCustomers += 1;
      } else {
        newCustomers += 1;
      }
    }

    summaries.push({
      currency,
      paidOrderCount: b.paidOrderCount,
      totalOrderCount: b.totalOrderCount,
      pendingOrderCount: b.pendingOrderCount,
      failedOrderCount: b.failedOrderCount,
      grossSalesMinor: b.gross.toString(10),
      discountsMinor: b.discounts.toString(10),
      refundsMinor: b.refunds.toString(10),
      taxesMinor: b.taxes.toString(10),
      shippingMinor: b.shipping.toString(10),
      netSalesMinor: netSales.toString(10),
      totalCollectedMinor: b.totalCollected.toString(10),
      averageOrderValueMinor: aov.toString(10),
      paymentFeesMinor: b.hasAnyFees ? b.fees.toString(10) : null,
      cogsMinor: cogsOut !== null ? cogsOut.toString(10) : null,
      estimatedProfitMinor: profitOut !== null ? profitOut.toString(10) : null,
      hasCompleteCostData,
      totalCustomers: b.customerCountsInWindow.size,
      newCustomers,
      returningCustomers,
    });
  }

  return summaries;
}

/**
 * Generates daily revenue trend points for a single currency within the selected window.
 */
export function computeRevenueTrend(params: {
  orders: ReadonlyArray<AnalyticsOrderInput>;
  currency: string;
  window: DateRangeWindow;
}): RevenueTrendPoint[] {
  const { orders, currency, window } = params;
  const targetCurrency = currency.toUpperCase();
  const daily = new Map<string, { gross: bigint; discounts: bigint; refunds: bigint; paidOrders: number }>();

  const maxDays = Math.min(180, Math.max(1, Math.round((window.endMs - window.startMs) / DAY_MS)));
  for (let i = 0; i < maxDays; i += 1) {
    const key = formatUtcDate(new Date(window.startMs + i * DAY_MS));
    daily.set(key, { gross: 0n, discounts: 0n, refunds: 0n, paidOrders: 0 });
  }

  const seen = new Set<string>();
  for (const order of orders) {
    if (seen.has(order.id)) continue;
    seen.add(order.id);
    if (order.currency.toUpperCase() !== targetCurrency) continue;
    if (!isPaidOrderStatus(order.paymentStatus)) continue;

    const ts = Date.parse(order.paidAt ?? order.createdAt);
    if (!Number.isFinite(ts) || ts < window.startMs || ts >= window.endMs) continue;
    const key = formatUtcDate(new Date(ts));
    const entry = daily.get(key) ?? { gross: 0n, discounts: 0n, refunds: 0n, paidOrders: 0 };
    entry.gross += toBigIntSafe(order.subtotalMinor);
    entry.discounts += toBigIntSafe(order.discountMinor);
    entry.refunds += toBigIntSafe(order.refundedMinor);
    entry.paidOrders += 1;
    daily.set(key, entry);
  }

  return Array.from(daily.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, val]) => ({
      date,
      grossSalesMinor: val.gross.toString(10),
      netSalesMinor: (val.gross - val.discounts - val.refunds).toString(10),
      refundsMinor: val.refunds.toString(10),
      paidOrders: val.paidOrders,
    }));
}

/**
 * Computes product and category performance strictly for paid orders within the window
 * and a single currency (to prevent cross-currency summation).
 */
export function computeProductAndCategoryAnalytics(params: {
  catalog: ReadonlyArray<AnalyticsCatalogProductInput>;
  orders: ReadonlyArray<AnalyticsOrderInput>;
  orderItems: ReadonlyArray<AnalyticsOrderItemInput>;
  currency: string;
  window: DateRangeWindow;
  categoryFilterId?: string | null;
}): {
  products: ProductPerformanceRow[];
  bestSellers: ProductPerformanceRow[];
  lowestPerformers: ProductPerformanceRow[];
  noSalesProducts: ProductPerformanceRow[];
  categories: CategoryPerformanceRow[];
} {
  const { catalog, orders, orderItems, currency, window, categoryFilterId } = params;
  const targetCurrency = currency.toUpperCase();

  const paidOrderIds = new Set<string>();
  const seen = new Set<string>();
  for (const order of orders) {
    if (seen.has(order.id)) continue;
    seen.add(order.id);
    if (order.currency.toUpperCase() !== targetCurrency) continue;
    if (!isPaidOrderStatus(order.paymentStatus)) continue;
    const ts = Date.parse(order.paidAt ?? order.createdAt);
    if (!Number.isFinite(ts) || ts < window.startMs || ts >= window.endMs) continue;
    paidOrderIds.add(order.id);
  }

  interface Agg {
    units: number;
    orders: Set<string>;
    revenue: bigint;
  }
  const aggByProduct = new Map<string, Agg>();
  for (const item of orderItems) {
    if (!paidOrderIds.has(item.orderId) || !item.productId) continue;
    const a = aggByProduct.get(item.productId) ?? { units: 0, orders: new Set(), revenue: 0n };
    a.units += Math.max(0, item.quantity);
    a.orders.add(item.orderId);
    a.revenue += toBigIntSafe(item.lineTotalMinor);
    aggByProduct.set(item.productId, a);
  }

  const productRows: ProductPerformanceRow[] = [];
  const catMap = new Map<
    string,
    { categoryId: string | null; categoryName: string; productCount: number; units: number; orders: Set<string>; revenue: bigint }
  >();

  for (const prod of catalog) {
    if (categoryFilterId && prod.categoryId !== categoryFilterId) continue;
    const a = aggByProduct.get(prod.id);
    const unitsSold = a?.units ?? 0;
    const orderCount = a?.orders.size ?? 0;
    const revenueMinor = a?.revenue ?? 0n;
    const stockLevel = prod.stockLevel;
    const inventoryTurnoverPct =
      stockLevel !== null && stockLevel >= 0 && unitsSold + stockLevel > 0
        ? Math.round((unitsSold / (unitsSold + stockLevel)) * 100)
        : null;

    productRows.push({
      productId: prod.id,
      name: prod.name,
      sku: prod.sku,
      categoryId: prod.categoryId,
      categoryName: prod.categoryName,
      currency: targetCurrency,
      unitsSold,
      orderCount,
      revenueMinor: revenueMinor.toString(10),
      stockLevel,
      inventoryTurnoverPct,
      hasSales: unitsSold > 0,
      status: prod.status,
    });

    const catKey = prod.categoryId ?? "__uncategorized__";
    const c = catMap.get(catKey) ?? {
      categoryId: prod.categoryId,
      categoryName: prod.categoryName,
      productCount: 0,
      units: 0,
      orders: new Set<string>(),
      revenue: 0n,
    };
    c.productCount += 1;
    c.units += unitsSold;
    if (a) {
      for (const oid of a.orders) c.orders.add(oid);
    }
    c.revenue += revenueMinor;
    catMap.set(catKey, c);
  }

  productRows.sort((x, y) => {
    const revDiff = BigInt(y.revenueMinor) - BigInt(x.revenueMinor);
    if (revDiff !== 0n) return revDiff > 0n ? 1 : -1;
    return y.unitsSold - x.unitsSold;
  });

  const sold = productRows.filter((p) => p.hasSales);
  const bestSellers = sold.slice(0, 10);
  const lowestPerformers = [...sold].sort((a, b) => a.unitsSold - b.unitsSold).slice(0, 10);
  const noSalesProducts = productRows.filter((p) => !p.hasSales);

  const categories: CategoryPerformanceRow[] = Array.from(catMap.values())
    .map((c) => ({
      categoryId: c.categoryId,
      categoryName: c.categoryName,
      currency: targetCurrency,
      productCount: c.productCount,
      unitsSold: c.units,
      orderCount: c.orders.size,
      revenueMinor: c.revenue.toString(10),
    }))
    .sort((a, b) => {
      const diff = BigInt(b.revenueMinor) - BigInt(a.revenueMinor);
      return diff > 0n ? 1 : diff < 0n ? -1 : 0;
    });

  return { products: productRows, bestSellers, lowestPerformers, noSalesProducts, categories };
}

/**
 * Classifies a customer into retention segments using configurable merchant thresholds.
 */
export function classifyCustomerSegments(params: {
  orderCount: number;
  totalSpentMinor: bigint;
  lastPurchaseAt: string | null;
  thresholds: SegmentThresholds;
  now?: Date;
}): CustomerSegment[] {
  const { orderCount, totalSpentMinor, lastPurchaseAt, thresholds, now = new Date() } = params;
  const segments: CustomerSegment[] = [];

  if (orderCount === 1) {
    segments.push("new");
  }
  if (orderCount >= 2) {
    segments.push("returning");
  }
  if (orderCount >= thresholds.frequentBuyerMinOrders) {
    segments.push("frequent_buyer");
  }
  if (totalSpentMinor >= thresholds.highValueThresholdMinor && totalSpentMinor > 0n) {
    segments.push("high_value");
  }
  if (lastPurchaseAt) {
    const lastMs = Date.parse(lastPurchaseAt);
    if (Number.isFinite(lastMs)) {
      const ageDays = (now.getTime() - lastMs) / DAY_MS;
      if (ageDays >= thresholds.inactiveDaysThreshold) {
        segments.push("inactive");
      }
    }
  } else {
    segments.push("inactive");
  }

  return segments;
}

/**
 * Determines whether a cart with items qualifies as abandoned.
 */
export function isCartAbandoned(params: {
  lastActivityAt: string;
  itemCount: number;
  recoveryStatus: string;
  thresholdMinutes: number;
  now?: Date;
}): boolean {
  if (params.itemCount <= 0) return false;
  if (params.recoveryStatus === "recovered" || params.recoveryStatus === "expired") return false;
  const lastMs = Date.parse(params.lastActivityAt);
  if (!Number.isFinite(lastMs)) return false;
  const nowMs = (params.now ?? new Date()).getTime();
  return nowMs - lastMs >= Math.max(15, params.thresholdMinutes) * 60_000;
}
