import "server-only";
import { isSupabaseConfigured } from "@/config/env";
import {
  classifyCustomerSegments,
  computeFinancialSummariesByCurrency,
  computeProductAndCategoryAnalytics,
  computeRevenueTrend,
  isPaidOrderStatus,
  type AnalyticsCatalogProductInput,
  type AnalyticsOrderInput,
  type AnalyticsOrderItemInput,
} from "@/lib/analytics/calculations";
import { parsePlanEntitlements } from "@/lib/billing/entitlements";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { PlanEntitlements } from "@/types/billing";
import type {
  CategoryPerformanceRow,
  CurrencyFinancialSummary,
  CustomerOrderHistoryItem,
  CustomerSegment,
  DateRangeWindow,
  EnrichedCustomerRecord,
  ProductPerformanceRow,
  RevenueTrendPoint,
  SegmentThresholds,
} from "@/types/phase10";

const DEFAULT_FREE_ENTITLEMENTS: PlanEntitlements = parsePlanEntitlements(
  { max_products: 25, max_staff: 1, custom_domains: 0, storage_mb: 250, ai_credits_monthly: 0 },
  {
    custom_domain: false,
    advanced_analytics: false,
    ai_access: false,
    marketing_tools: false,
    integrations: false,
    priority_support: false,
    dedicated_support: false,
  },
);

export const DEFAULT_SEGMENT_THRESHOLDS: SegmentThresholds = {
  highValueThresholdMinor: 10_000_000n, // e.g. ₦100,000.00
  inactiveDaysThreshold: 60,
  frequentBuyerMinOrders: 3,
};

/**
 * Loads the active tenant's server-verified plan entitlements.
 * Never trusts client-sent plan flags.
 */
export async function getTenantEntitlements(tenantId: string): Promise<{
  planName: string;
  planCode: string;
  entitlements: PlanEntitlements;
}> {
  if (!isSupabaseConfigured()) {
    return { planName: "Free", planCode: "free", entitlements: DEFAULT_FREE_ENTITLEMENTS };
  }

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("subscriptions")
    .select(
      `
      status,
      subscription_plans!subscriptions_plan_id_fkey (
        code, name, limits_json, features_json
      )
    `,
    )
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (!data) {
    return { planName: "Free", planCode: "free", entitlements: DEFAULT_FREE_ENTITLEMENTS };
  }

  const rawPlan = data.subscription_plans;
  const planObj = (Array.isArray(rawPlan) ? rawPlan[0] : rawPlan) as
    | Record<string, unknown>
    | undefined;
  if (!planObj) {
    return { planName: "Free", planCode: "free", entitlements: DEFAULT_FREE_ENTITLEMENTS };
  }

  return {
    planName: String(planObj.name ?? "Free"),
    planCode: String(planObj.code ?? "free"),
    entitlements: parsePlanEntitlements(
      planObj.limits_json as Record<string, unknown> | undefined,
      planObj.features_json as Record<string, unknown> | undefined,
    ),
  };
}

export async function getTenantSegmentThresholds(tenantId: string): Promise<SegmentThresholds> {
  if (!isSupabaseConfigured()) return DEFAULT_SEGMENT_THRESHOLDS;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("marketing_settings")
    .select("high_value_threshold_minor, inactive_days_threshold, frequent_buyer_min_orders")
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (!data) return DEFAULT_SEGMENT_THRESHOLDS;
  return {
    highValueThresholdMinor: BigInt(String(data.high_value_threshold_minor ?? 10_000_000)),
    inactiveDaysThreshold: Math.max(7, Number(data.inactive_days_threshold ?? 60)),
    frequentBuyerMinOrders: Math.max(2, Number(data.frequent_buyer_min_orders ?? 3)),
  };
}

export interface TenantAdvancedAnalyticsBundle {
  summariesByCurrency: CurrencyFinancialSummary[];
  availableCurrencies: string[];
  activeCurrency: string;
  activeSummary: CurrencyFinancialSummary;
  trend: RevenueTrendPoint[];
  products: ProductPerformanceRow[];
  bestSellers: ProductPerformanceRow[];
  lowestPerformers: ProductPerformanceRow[];
  noSalesProducts: ProductPerformanceRow[];
  categories: CategoryPerformanceRow[];
  allCategories: Array<{ id: string; name: string }>;
  funnel: {
    productViews: number;
    addToCarts: number;
    checkoutStarts: number;
    recoveredCarts: number;
  };
  error: string | null;
}

function emptyCurrencySummary(currency: string): CurrencyFinancialSummary {
  return {
    currency,
    paidOrderCount: 0,
    totalOrderCount: 0,
    pendingOrderCount: 0,
    failedOrderCount: 0,
    grossSalesMinor: "0",
    discountsMinor: "0",
    refundsMinor: "0",
    taxesMinor: "0",
    shippingMinor: "0",
    netSalesMinor: "0",
    totalCollectedMinor: "0",
    averageOrderValueMinor: "0",
    paymentFeesMinor: null,
    cogsMinor: null,
    estimatedProfitMinor: null,
    hasCompleteCostData: false,
    totalCustomers: 0,
    newCustomers: 0,
    returningCustomers: 0,
  };
}

export async function getTenantAdvancedAnalytics(params: {
  tenantId: string;
  baseCurrency: string;
  window: DateRangeWindow;
  selectedCurrency?: string | null;
  categoryFilterId?: string | null;
}): Promise<TenantAdvancedAnalyticsBundle> {
  const fallbackCurrency = params.baseCurrency.toUpperCase();
  const emptyResult = (error: string | null): TenantAdvancedAnalyticsBundle => ({
    summariesByCurrency: [],
    availableCurrencies: [fallbackCurrency],
    activeCurrency: fallbackCurrency,
    activeSummary: emptyCurrencySummary(fallbackCurrency),
    trend: [],
    products: [],
    bestSellers: [],
    lowestPerformers: [],
    noSalesProducts: [],
    categories: [],
    allCategories: [],
    funnel: { productViews: 0, addToCarts: 0, checkoutStarts: 0, recoveredCarts: 0 },
    error,
  });

  if (!isSupabaseConfigured()) return emptyResult(null);

  const supabase = await createSupabaseServerClient();

  const [ordersRes, paymentsRes, productsRes, categoriesRes, invRes, eventsRes] =
    await Promise.all([
      supabase
        .from("orders")
        .select(
          "id, customer_email, currency, payment_status, subtotal_minor, discount_minor, shipping_minor, tax_minor, total_minor, refunded_minor, created_at, paid_at",
        )
        .eq("tenant_id", params.tenantId)
        .order("created_at", { ascending: false })
        .limit(5000),
      supabase
        .from("payments")
        .select("order_id, fees_minor, status")
        .eq("tenant_id", params.tenantId)
        .in("status", ["paid", "partially_refunded", "refunded"])
        .limit(5000),
      supabase
        .from("products")
        .select("id, name, sku, category_id, currency, status, cost_price_minor")
        .eq("tenant_id", params.tenantId)
        .neq("status", "archived")
        .limit(1000),
      supabase
        .from("categories")
        .select("id, name")
        .eq("tenant_id", params.tenantId)
        .order("name", { ascending: true }),
      supabase
        .from("inventory_items")
        .select("product_id, quantity_available, quantity_reserved")
        .eq("tenant_id", params.tenantId)
        .limit(3000),
      supabase
        .from("analytics_events")
        .select("event_type, created_at")
        .eq("tenant_id", params.tenantId)
        .gte("created_at", new Date(params.window.startMs).toISOString())
        .lt("created_at", new Date(params.window.endMs).toISOString())
        .limit(5000),
    ]);

  if (ordersRes.error) {
    return emptyResult("Could not load analytics orders data.");
  }

  const feeByOrder = new Map<string, bigint>();
  for (const p of paymentsRes.data ?? []) {
    if (p.fees_minor === null || p.fees_minor === undefined) continue;
    const oid = String(p.order_id);
    feeByOrder.set(oid, (feeByOrder.get(oid) ?? 0n) + BigInt(String(p.fees_minor)));
  }

  const orders: AnalyticsOrderInput[] = (ordersRes.data ?? []).map((o) => {
    const id = String(o.id);
    return {
      id,
      customerEmail: String(o.customer_email ?? ""),
      currency: String(o.currency ?? fallbackCurrency).toUpperCase(),
      paymentStatus: String(o.payment_status ?? "pending"),
      subtotalMinor: BigInt(String(o.subtotal_minor ?? 0)),
      discountMinor: BigInt(String(o.discount_minor ?? 0)),
      shippingMinor: BigInt(String(o.shipping_minor ?? 0)),
      taxMinor: BigInt(String(o.tax_minor ?? 0)),
      totalMinor: BigInt(String(o.total_minor ?? 0)),
      refundedMinor: BigInt(String(o.refunded_minor ?? 0)),
      paymentFeesMinor: feeByOrder.has(id) ? feeByOrder.get(id)! : null,
      createdAt: String(o.created_at),
      paidAt: o.paid_at ? String(o.paid_at) : null,
    };
  });

  // Load order items strictly for orders inside the reporting window
  const windowPaidOrderIds = orders
    .filter((o) => {
      if (!isPaidOrderStatus(o.paymentStatus)) return false;
      const ts = Date.parse(o.paidAt ?? o.createdAt);
      return Number.isFinite(ts) && ts >= params.window.startMs && ts < params.window.endMs;
    })
    .map((o) => o.id);

  // Build prior paid customer lookup before window.startMs
  const priorEmailsByCurrency = new Map<string, Set<string>>();
  for (const o of orders) {
    if (!isPaidOrderStatus(o.paymentStatus)) continue;
    const ts = Date.parse(o.paidAt ?? o.createdAt);
    if (!Number.isFinite(ts) || ts >= params.window.startMs) continue;
    const email = o.customerEmail.trim().toLowerCase();
    if (!email) continue;
    const set = priorEmailsByCurrency.get(o.currency) ?? new Set<string>();
    set.add(email);
    priorEmailsByCurrency.set(o.currency, set);
  }

  const productCostMap = new Map<string, bigint | null>();
  for (const p of productsRes.data ?? []) {
    const rawCost = p.cost_price_minor;
    productCostMap.set(
      String(p.id),
      rawCost !== null && rawCost !== undefined ? BigInt(String(rawCost)) : null,
    );
  }

  let orderItems: AnalyticsOrderItemInput[] = [];
  if (windowPaidOrderIds.length > 0) {
    const { data: itemsRows } = await supabase
      .from("order_items")
      .select("order_id, product_id, product_name_snapshot, sku_snapshot, quantity, line_total_minor")
      .eq("tenant_id", params.tenantId)
      .in("order_id", windowPaidOrderIds.slice(0, 500));

    orderItems = (itemsRows ?? []).map((i) => {
      const pid = i.product_id ? String(i.product_id) : null;
      return {
        orderId: String(i.order_id),
        productId: pid,
        productName: String(i.product_name_snapshot ?? "Product"),
        sku: i.sku_snapshot ? String(i.sku_snapshot) : null,
        quantity: Number(i.quantity ?? 0),
        lineTotalMinor: BigInt(String(i.line_total_minor ?? 0)),
        unitCostMinor: pid ? productCostMap.get(pid) ?? null : null,
      };
    });
  }

  const summariesByCurrency = computeFinancialSummariesByCurrency({
    orders,
    orderItems,
    window: params.window,
    allPriorPaidOrderEmailsByCurrency: priorEmailsByCurrency,
  });

  const availableCurrencies = Array.from(
    new Set([fallbackCurrency, ...summariesByCurrency.map((s) => s.currency)]),
  ).sort();

  const requestedCurrency = params.selectedCurrency?.trim().toUpperCase();
  const activeCurrency =
    requestedCurrency && availableCurrencies.includes(requestedCurrency)
      ? requestedCurrency
      : summariesByCurrency[0]?.currency ?? fallbackCurrency;

  const activeSummary =
    summariesByCurrency.find((s) => s.currency === activeCurrency) ??
    emptyCurrencySummary(activeCurrency);

  const trend = computeRevenueTrend({ orders, currency: activeCurrency, window: params.window });

  const categoryMap = new Map<string, string>();
  const allCategories = (categoriesRes.data ?? []).map((c) => {
    const id = String(c.id);
    const name = String(c.name);
    categoryMap.set(id, name);
    return { id, name };
  });

  const stockMap = new Map<string, number>();
  for (const inv of invRes.data ?? []) {
    const pid = String(inv.product_id);
    const free = Math.max(
      0,
      Number(inv.quantity_available ?? 0) - Number(inv.quantity_reserved ?? 0),
    );
    stockMap.set(pid, (stockMap.get(pid) ?? 0) + free);
  }

  const catalog: AnalyticsCatalogProductInput[] = (productsRes.data ?? []).map((p) => {
    const id = String(p.id);
    const catId = p.category_id ? String(p.category_id) : null;
    return {
      id,
      name: String(p.name),
      sku: p.sku ? String(p.sku) : null,
      categoryId: catId,
      categoryName: catId ? categoryMap.get(catId) ?? "Uncategorized" : "Uncategorized",
      currency: String(p.currency ?? fallbackCurrency).toUpperCase(),
      status: String(p.status ?? "draft"),
      stockLevel: stockMap.has(id) ? stockMap.get(id)! : null,
      costPriceMinor: p.cost_price_minor !== null ? BigInt(String(p.cost_price_minor)) : null,
    };
  });

  const prodAnalytics = computeProductAndCategoryAnalytics({
    catalog,
    orders,
    orderItems,
    currency: activeCurrency,
    window: params.window,
    categoryFilterId: params.categoryFilterId || null,
  });

  const funnel = { productViews: 0, addToCarts: 0, checkoutStarts: 0, recoveredCarts: 0 };
  for (const ev of eventsRes.data ?? []) {
    if (ev.event_type === "product_view") funnel.productViews += 1;
    else if (ev.event_type === "add_to_cart") funnel.addToCarts += 1;
    else if (ev.event_type === "checkout_started") funnel.checkoutStarts += 1;
    else if (ev.event_type === "cart_recovered") funnel.recoveredCarts += 1;
  }

  return {
    summariesByCurrency,
    availableCurrencies,
    activeCurrency,
    activeSummary,
    trend,
    products: prodAnalytics.products,
    bestSellers: prodAnalytics.bestSellers,
    lowestPerformers: prodAnalytics.lowestPerformers,
    noSalesProducts: prodAnalytics.noSalesProducts,
    categories: prodAnalytics.categories,
    allCategories,
    funnel,
    error: null,
  };
}

export async function getTenantEnrichedCustomers(params: {
  tenantId: string;
  baseCurrency: string;
  search?: string;
  segment?: CustomerSegment | "all" | "opted_in";
  tag?: string;
}): Promise<{ data: EnrichedCustomerRecord[]; allTags: string[]; error: string | null }> {
  if (!isSupabaseConfigured()) return { data: [], allTags: [], error: null };

  const supabase = await createSupabaseServerClient();
  const [customersRes, ordersRes, thresholds] = await Promise.all([
    supabase
      .from("customers")
      .select(
        "id, email, first_name, last_name, phone, notes, tags, marketing_opt_in, marketing_opt_in_at, marketing_unsubscribed_at, whatsapp_opt_in, created_at",
      )
      .eq("tenant_id", params.tenantId)
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase
      .from("orders")
      .select("customer_id, customer_email, currency, total_minor, refunded_minor, payment_status, created_at, paid_at")
      .eq("tenant_id", params.tenantId)
      .in("payment_status", ["paid", "partially_refunded", "refunded"])
      .limit(5000),
    getTenantSegmentThresholds(params.tenantId),
  ]);

  if (customersRes.error) {
    return { data: [], allTags: [], error: "Could not load customers." };
  }

  interface CustAgg {
    orderCount: number;
    currencyTotals: Map<string, bigint>;
    firstPurchaseAt: string | null;
    lastPurchaseAt: string | null;
  }

  const aggByEmail = new Map<string, CustAgg>();
  for (const o of ordersRes.data ?? []) {
    const emailKey = String(o.customer_email ?? "").trim().toLowerCase();
    if (!emailKey) continue;
    const agg = aggByEmail.get(emailKey) ?? {
      orderCount: 0,
      currencyTotals: new Map<string, bigint>(),
      firstPurchaseAt: null,
      lastPurchaseAt: null,
    };
    const net = BigInt(String(o.total_minor ?? 0)) - BigInt(String(o.refunded_minor ?? 0));
    const cur = String(o.currency ?? params.baseCurrency).toUpperCase();
    agg.orderCount += 1;
    agg.currencyTotals.set(cur, (agg.currencyTotals.get(cur) ?? 0n) + (net > 0n ? net : 0n));
    const ts = String(o.paid_at ?? o.created_at);
    if (!agg.firstPurchaseAt || ts < agg.firstPurchaseAt) agg.firstPurchaseAt = ts;
    if (!agg.lastPurchaseAt || ts > agg.lastPurchaseAt) agg.lastPurchaseAt = ts;
    aggByEmail.set(emailKey, agg);
  }

  const allTagsSet = new Set<string>();
  const baseCur = params.baseCurrency.toUpperCase();

  const records: EnrichedCustomerRecord[] = (customersRes.data ?? []).map((c) => {
    const emailKey = String(c.email ?? "").trim().toLowerCase();
    const agg = aggByEmail.get(emailKey);
    const currencyTotalsObj: Record<string, string> = {};
    let primaryTotal = 0n;
    if (agg) {
      for (const [cur, val] of agg.currencyTotals.entries()) {
        currencyTotalsObj[cur] = val.toString(10);
      }
      primaryTotal = agg.currencyTotals.get(baseCur) ?? 0n;
    }

    const orderCount = agg?.orderCount ?? 0;
    const aov = orderCount > 0 ? primaryTotal / BigInt(orderCount) : 0n;
    const tags = Array.isArray(c.tags) ? c.tags.map(String).filter(Boolean) : [];
    for (const t of tags) allTagsSet.add(t);

    const segments = classifyCustomerSegments({
      orderCount,
      totalSpentMinor: primaryTotal,
      lastPurchaseAt: agg?.lastPurchaseAt ?? null,
      thresholds,
    });

    return {
      id: String(c.id),
      email: String(c.email),
      firstName: String(c.first_name ?? ""),
      lastName: String(c.last_name ?? ""),
      phone: c.phone ? String(c.phone) : null,
      notes: c.notes ? String(c.notes) : null,
      tags,
      marketingOptIn: Boolean(c.marketing_opt_in),
      marketingOptInAt: c.marketing_opt_in_at ? String(c.marketing_opt_in_at) : null,
      marketingUnsubscribedAt: c.marketing_unsubscribed_at
        ? String(c.marketing_unsubscribed_at)
        : null,
      whatsappOptIn: Boolean(c.whatsapp_opt_in),
      orderCount,
      currencyTotals: currencyTotalsObj,
      primaryCurrency: baseCur,
      totalSpentMinor: primaryTotal.toString(10),
      averageOrderValueMinor: aov.toString(10),
      firstPurchaseAt: agg?.firstPurchaseAt ?? null,
      lastPurchaseAt: agg?.lastPurchaseAt ?? null,
      isReturning: orderCount >= 2,
      segments,
      createdAt: String(c.created_at),
    };
  });

  const q = params.search?.trim().toLowerCase() ?? "";
  const tagFilter = params.tag?.trim().toLowerCase() ?? "";

  const filtered = records.filter((r) => {
    if (q) {
      const hay = `${r.firstName} ${r.lastName} ${r.email} ${r.phone ?? ""} ${r.tags.join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (params.segment && params.segment !== "all") {
      if (params.segment === "opted_in") {
        if (!r.marketingOptIn) return false;
      } else if (!r.segments.includes(params.segment)) {
        return false;
      }
    }
    if (tagFilter && !r.tags.some((t) => t.toLowerCase() === tagFilter)) {
      return false;
    }
    return true;
  });

  return { data: filtered, allTags: Array.from(allTagsSet).sort(), error: null };
}

export async function getTenantCustomerProfile(params: {
  tenantId: string;
  customerId: string;
  baseCurrency: string;
}): Promise<{
  customer: EnrichedCustomerRecord | null;
  orders: CustomerOrderHistoryItem[];
  error: string | null;
}> {
  if (!isSupabaseConfigured()) return { customer: null, orders: [], error: null };

  const supabase = await createSupabaseServerClient();
  const [custRes, thresholds] = await Promise.all([
    supabase
      .from("customers")
      .select(
        "id, email, first_name, last_name, phone, notes, tags, marketing_opt_in, marketing_opt_in_at, marketing_unsubscribed_at, whatsapp_opt_in, created_at",
      )
      .eq("tenant_id", params.tenantId)
      .eq("id", params.customerId)
      .maybeSingle(),
    getTenantSegmentThresholds(params.tenantId),
  ]);

  if (custRes.error || !custRes.data) {
    return { customer: null, orders: [], error: "Customer not found." };
  }

  const c = custRes.data;
  const email = String(c.email);
  const { data: orderRows } = await supabase
    .from("orders")
    .select(
      "id, order_number, currency, total_minor, refunded_minor, payment_status, fulfilment_status, discount_code, created_at, paid_at",
    )
    .eq("tenant_id", params.tenantId)
    .ilike("customer_email", email)
    .order("created_at", { ascending: false })
    .limit(200);

  const orders: CustomerOrderHistoryItem[] = (orderRows ?? []).map((o) => ({
    id: String(o.id),
    orderNumber: String(o.order_number),
    currency: String(o.currency ?? params.baseCurrency).toUpperCase(),
    totalMinor: String(o.total_minor ?? 0),
    refundedMinor: String(o.refunded_minor ?? 0),
    paymentStatus: String(o.payment_status),
    fulfilmentStatus: String(o.fulfilment_status),
    discountCode: o.discount_code ? String(o.discount_code) : null,
    createdAt: String(o.created_at),
  }));

  const baseCur = params.baseCurrency.toUpperCase();
  const currencyTotals = new Map<string, bigint>();
  let paidCount = 0;
  let firstPurchaseAt: string | null = null;
  let lastPurchaseAt: string | null = null;

  for (const o of orderRows ?? []) {
    if (!isPaidOrderStatus(String(o.payment_status))) continue;
    paidCount += 1;
    const cur = String(o.currency ?? baseCur).toUpperCase();
    const net = BigInt(String(o.total_minor ?? 0)) - BigInt(String(o.refunded_minor ?? 0));
    currencyTotals.set(cur, (currencyTotals.get(cur) ?? 0n) + (net > 0n ? net : 0n));
    const ts = String(o.paid_at ?? o.created_at);
    if (!firstPurchaseAt || ts < firstPurchaseAt) firstPurchaseAt = ts;
    if (!lastPurchaseAt || ts > lastPurchaseAt) lastPurchaseAt = ts;
  }

  const primaryTotal = currencyTotals.get(baseCur) ?? 0n;
  const currencyTotalsObj: Record<string, string> = {};
  for (const [cur, val] of currencyTotals.entries()) {
    currencyTotalsObj[cur] = val.toString(10);
  }

  const customer: EnrichedCustomerRecord = {
    id: String(c.id),
    email,
    firstName: String(c.first_name ?? ""),
    lastName: String(c.last_name ?? ""),
    phone: c.phone ? String(c.phone) : null,
    notes: c.notes ? String(c.notes) : null,
    tags: Array.isArray(c.tags) ? c.tags.map(String).filter(Boolean) : [],
    marketingOptIn: Boolean(c.marketing_opt_in),
    marketingOptInAt: c.marketing_opt_in_at ? String(c.marketing_opt_in_at) : null,
    marketingUnsubscribedAt: c.marketing_unsubscribed_at
      ? String(c.marketing_unsubscribed_at)
      : null,
    whatsappOptIn: Boolean(c.whatsapp_opt_in),
    orderCount: paidCount,
    currencyTotals: currencyTotalsObj,
    primaryCurrency: baseCur,
    totalSpentMinor: primaryTotal.toString(10),
    averageOrderValueMinor: (paidCount > 0 ? primaryTotal / BigInt(paidCount) : 0n).toString(10),
    firstPurchaseAt,
    lastPurchaseAt,
    isReturning: paidCount >= 2,
    segments: classifyCustomerSegments({
      orderCount: paidCount,
      totalSpentMinor: primaryTotal,
      lastPurchaseAt,
      thresholds,
    }),
    createdAt: String(c.created_at),
  };

  return { customer, orders, error: null };
}
