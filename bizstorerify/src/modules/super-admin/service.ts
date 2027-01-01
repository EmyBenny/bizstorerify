import "server-only";
import { parsePlanEntitlements } from "@/lib/billing/entitlements";
import {
  aggregateSubscriptionFinancials,
  calculateRecurringRevenue,
  type ActiveSubscriptionFinancialRow,
  type SubscriptionPaymentFinancialRow,
} from "@/lib/billing/financials";
import type { CurrencyCode } from "@/lib/money";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type {
  BillingInterval,
  SubscriptionPaymentRecord,
  SubscriptionPlanRecord,
  SuperAdminMerchantRow,
  SuperAdminOverviewMetrics,
  SuperAdminRegisteredUserRow,
} from "@/types/billing";
import type { TenantLifecycle } from "@/types/database";

interface AuthUserSummary {
  id: string;
  email: string;
  email_confirmed_at: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  full_name: string | null;
}

async function listAllAuthUsers(
  admin: ReturnType<typeof createSupabaseAdminClient>,
): Promise<AuthUserSummary[]> {
  const users: AuthUserSummary[] = [];
  const perPage = 500;
  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error || !data?.users) break;
    for (const u of data.users) {
      const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
      users.push({
        id: u.id,
        email: u.email ?? "",
        email_confirmed_at: u.email_confirmed_at ?? null,
        created_at: u.created_at,
        last_sign_in_at: u.last_sign_in_at ?? null,
        full_name: typeof meta.full_name === "string" && meta.full_name.trim() ? meta.full_name.trim() : null,
      });
    }
    if (data.users.length < perPage) break;
  }
  return users;
}

export async function getSuperAdminOverview(): Promise<SuperAdminOverviewMetrics> {
  const admin = createSupabaseAdminClient();
  const queryErrors: string[] = [];
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000).toISOString();

  const [
    tenantsCountRes,
    newTenantsRes,
    storesRes,
    subsRes,
    subPaymentsRes,
    merchantOrdersRes,
    auditRes,
    defaultCurrencyRes,
  ] = await Promise.all([
    admin.from("tenants").select("id", { count: "exact", head: true }),
    admin
      .from("tenants")
      .select("id", { count: "exact", head: true })
      .gte("created_at", thirtyDaysAgo),
    admin.from("stores").select("id, is_live"),
    admin
      .from("subscriptions")
      .select(
        "id, status, billing_interval, subscription_plans!subscriptions_plan_id_fkey(monthly_price_minor, annual_price_minor, currency)",
      ),
    admin
      .from("subscription_payments")
      .select(
        "id, status, billing_interval, amount_minor, refunded_amount_minor, currency, paid_at, subscription_plans(code, name)",
      ),
    admin
      .from("orders")
      .select("total_minor, currency, payment_status")
      .eq("payment_status", "paid"),
    admin
      .from("audit_logs")
      .select("id, tenant_id, actor_type, action, resource_type, resource_id, created_at")
      .order("created_at", { ascending: false })
      .limit(20),
    admin
      .from("platform_settings")
      .select("value_json")
      .eq("key", "default_currency")
      .maybeSingle(),
  ]);

  if (tenantsCountRes.error) queryErrors.push("Could not load merchants.");
  if (storesRes.error) queryErrors.push("Could not load stores.");
  if (subsRes.error) queryErrors.push("Could not load subscriptions.");
  if (subPaymentsRes.error) queryErrors.push("Could not load subscription payments.");

  const currencyRaw = defaultCurrencyRes.data?.value_json;
  const currency = (typeof currencyRaw === "string" ? currencyRaw : "NGN").toUpperCase() as CurrencyCode;

  const stores = storesRes.data ?? [];
  const activeStores = stores.filter((s) => Boolean(s.is_live)).length;
  const suspendedStores = stores.length - activeStores;

  const subRows = subsRes.data ?? [];
  let activeSubscriptions = 0;
  let expiredSubscriptions = 0;
  const rrInputs: ActiveSubscriptionFinancialRow[] = [];

  for (const row of subRows) {
    const r = row as Record<string, unknown>;
    const status = String(r.status ?? "active") as TenantLifecycle;
    if (status === "active" || status === "trial" || status === "grace_period") {
      activeSubscriptions += 1;
    } else if (
      status === "expired" ||
      status === "suspended" ||
      status === "subdomain_reserved" ||
      status === "eligible_for_release"
    ) {
      expiredSubscriptions += 1;
    }

    const planJoin = r.subscription_plans;
    const planObj = (Array.isArray(planJoin) ? planJoin[0] : planJoin) as
      | Record<string, unknown>
      | undefined;
    if (planObj) {
      rrInputs.push({
        status,
        billingInterval: r.billing_interval === "annual" ? "annual" : "monthly",
        monthlyPriceMinor: BigInt(String(planObj.monthly_price_minor ?? 0)),
        annualPriceMinor: BigInt(String(planObj.annual_price_minor ?? 0)),
        currency: String(planObj.currency ?? "NGN"),
      });
    }
  }

  const rr = calculateRecurringRevenue(rrInputs, currency);

  const payInputs: SubscriptionPaymentFinancialRow[] = (subPaymentsRes.data ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    const planJoin = r.subscription_plans;
    const planObj = (Array.isArray(planJoin) ? planJoin[0] : planJoin) as
      | Record<string, unknown>
      | undefined;
    return {
      planCode: String(planObj?.code ?? "unknown"),
      planName: String(planObj?.name ?? "Unknown"),
      billingInterval: r.billing_interval === "annual" ? "annual" : "monthly",
      status: String(r.status ?? "pending") as SubscriptionPaymentFinancialRow["status"],
      amountMinor: BigInt(String(r.amount_minor ?? 0)),
      refundedAmountMinor: BigInt(String(r.refunded_amount_minor ?? 0)),
      currency: String(r.currency ?? "NGN"),
      paidAt: r.paid_at ? String(r.paid_at) : null,
    };
  });

  const fin = aggregateSubscriptionFinancials(payInputs, currency);

  // Separate merchant order GMV for clear reporting contrast (never merged with SaaS revenue!)
  let merchantOrderGmvMinor = 0n;
  for (const ord of merchantOrdersRes.data ?? []) {
    const o = ord as Record<string, unknown>;
    if (String(o.currency ?? "").toUpperCase() === currency) {
      merchantOrderGmvMinor += BigInt(String(o.total_minor ?? 0));
    }
  }

  return {
    totalMerchants: tenantsCountRes.count ?? 0,
    totalStores: stores.length,
    activeStores,
    suspendedStores,
    activeSubscriptions,
    expiredSubscriptions,
    mrrMinor: rr.mrrMinor.toString(10),
    arrMinor: rr.arrMinor.toString(10),
    totalSubscriptionRevenueMinor: fin.netRevenueMinor.toString(10),
    merchantOrderGmvMinor: merchantOrderGmvMinor.toString(10),
    currency,
    successfulPaymentsCount: fin.succeededCount,
    failedPaymentsCount: fin.failedCount,
    newRegistrations30d: newTenantsRes.count ?? 0,
    recentActivities: (auditRes.data ?? []).map((a) => ({
      id: String(a.id),
      tenant_id: a.tenant_id ? String(a.tenant_id) : null,
      actor_type: String(a.actor_type),
      action: String(a.action),
      resource_type: String(a.resource_type),
      resource_id: a.resource_id ? String(a.resource_id) : null,
      created_at: String(a.created_at),
    })),
    queryErrors,
  };
}

export async function listSuperAdminMerchants(params?: {
  search?: string;
  status?: string;
}): Promise<{ rows: SuperAdminMerchantRow[]; error: string | null }> {
  const admin = createSupabaseAdminClient();
  let query = admin
    .from("tenants")
    .select(
      `
      id, owner_user_id, business_name, slug, country_code, base_currency,
      lifecycle_status, support_email, created_at,
      stores(name, subdomain, is_live, domains(hostname, is_primary)),
      subscriptions(
        status, billing_interval, current_period_end,
        subscription_plans!subscriptions_plan_id_fkey(code, name)
      )
    `,
    )
    .order("created_at", { ascending: false })
    .limit(250);

  if (params?.status && params.status !== "all") {
    query = query.eq("lifecycle_status", params.status);
  }

  const [{ data, error }, authUsers] = await Promise.all([query, listAllAuthUsers(admin)]);
  if (error) return { rows: [], error: "Could not load merchants." };

  const tenantIds = (data ?? []).map((t) => String(t.id));
  const ownerIds = Array.from(
    new Set((data ?? []).map((t) => (t.owner_user_id ? String(t.owner_user_id) : "")).filter(Boolean)),
  );

  const [productsRes, staffRes, profilesRes] =
    tenantIds.length > 0
      ? await Promise.all([
          admin
            .from("products")
            .select("tenant_id")
            .in("tenant_id", tenantIds)
            .neq("status", "archived"),
          admin
            .from("tenant_memberships")
            .select("tenant_id")
            .in("tenant_id", tenantIds)
            .eq("status", "active"),
          ownerIds.length > 0
            ? admin.from("user_profiles").select("id, full_name").in("id", ownerIds)
            : Promise.resolve({ data: [] }),
        ])
      : [{ data: [] }, { data: [] }, { data: [] }];

  const productCounts = new Map<string, number>();
  for (const p of productsRes.data ?? []) {
    const id = String(p.tenant_id);
    productCounts.set(id, (productCounts.get(id) ?? 0) + 1);
  }

  const staffCounts = new Map<string, number>();
  for (const m of staffRes.data ?? []) {
    const id = String(m.tenant_id);
    staffCounts.set(id, (staffCounts.get(id) ?? 0) + 1);
  }

  const authById = new Map<string, AuthUserSummary>();
  for (const u of authUsers) {
    authById.set(u.id, u);
  }

  const profileNames = new Map<string, string>();
  for (const pr of profilesRes.data ?? []) {
    if (pr.full_name) profileNames.set(String(pr.id), String(pr.full_name));
  }

  const needle = params?.search?.trim().toLowerCase() ?? "";

  const rows: SuperAdminMerchantRow[] = (data ?? [])
    .map((row) => {
      const r = row as Record<string, unknown>;
      const storesArr = Array.isArray(r.stores) ? r.stores : [];
      const firstStore = storesArr[0] as Record<string, unknown> | undefined;
      const domainsArr = Array.isArray(firstStore?.domains)
        ? (firstStore.domains as Array<Record<string, unknown>>)
        : [];
      const primaryDomain =
        domainsArr.find((d) => Boolean(d.is_primary)) ?? domainsArr[0] ?? null;
      const subsRaw = r.subscriptions;
      const subObj = (Array.isArray(subsRaw) ? subsRaw[0] : subsRaw) as
        | Record<string, unknown>
        | undefined;
      const planRaw = subObj?.subscription_plans;
      const planObj = (Array.isArray(planRaw) ? planRaw[0] : planRaw) as
        | Record<string, unknown>
        | undefined;
      const tenantId = String(r.id);
      const ownerId = r.owner_user_id ? String(r.owner_user_id) : null;
      const ownerAuth = ownerId ? authById.get(ownerId) : undefined;
      const ownerName = ownerId
        ? profileNames.get(ownerId) ?? ownerAuth?.full_name ?? null
        : null;

      return {
        tenant_id: tenantId,
        business_name: String(r.business_name),
        slug: String(r.slug),
        country_code: String(r.country_code ?? "NG"),
        base_currency: String(r.base_currency ?? "NGN"),
        lifecycle_status: String(r.lifecycle_status ?? "active") as TenantLifecycle,
        support_email: r.support_email ? String(r.support_email) : null,
        owner_email: ownerAuth?.email ?? null,
        owner_name: ownerName,
        created_at: String(r.created_at),
        store_name: firstStore?.name ? String(firstStore.name) : null,
        store_subdomain: firstStore?.subdomain ? String(firstStore.subdomain) : null,
        primary_hostname: primaryDomain?.hostname ? String(primaryDomain.hostname) : null,
        store_is_live: firstStore ? Boolean(firstStore.is_live) : false,
        plan_code: planObj?.code ? String(planObj.code) : null,
        plan_name: planObj?.name ? String(planObj.name) : null,
        subscription_status: subObj?.status ? (String(subObj.status) as TenantLifecycle) : null,
        billing_interval: subObj?.billing_interval
          ? (String(subObj.billing_interval) as BillingInterval)
          : null,
        current_period_end: subObj?.current_period_end ? String(subObj.current_period_end) : null,
        products_count: productCounts.get(tenantId) ?? 0,
        staff_count: staffCounts.get(tenantId) ?? 0,
      };
    })
    .filter((row) => {
      if (!needle) return true;
      return (
        row.business_name.toLowerCase().includes(needle) ||
        row.slug.toLowerCase().includes(needle) ||
        (row.support_email ?? "").toLowerCase().includes(needle) ||
        (row.owner_email ?? "").toLowerCase().includes(needle) ||
        (row.owner_name ?? "").toLowerCase().includes(needle) ||
        (row.store_subdomain ?? "").toLowerCase().includes(needle) ||
        (row.primary_hostname ?? "").toLowerCase().includes(needle)
      );
    });

  return { rows, error: null };
}

export async function listSuperAdminRegisteredUsers(): Promise<{
  rows: SuperAdminRegisteredUserRow[];
  error: string | null;
}> {
  const admin = createSupabaseAdminClient();
  const [authUsers, profilesRes, tenantsRes] = await Promise.all([
    listAllAuthUsers(admin),
    admin.from("user_profiles").select("id, full_name, phone"),
    admin
      .from("tenants")
      .select(
        `
        id, owner_user_id, business_name, slug, lifecycle_status, created_at,
        stores(name, subdomain, is_live, domains(hostname, is_primary)),
        subscriptions(
          subscription_plans!subscriptions_plan_id_fkey(name)
        )
      `,
      )
      .order("created_at", { ascending: false }),
  ]);

  if (authUsers.length === 0 && tenantsRes.error) {
    return { rows: [], error: "Could not load registered users." };
  }

  const profileMap = new Map<string, { full_name: string | null; phone: string | null }>();
  for (const p of profilesRes.data ?? []) {
    profileMap.set(String(p.id), {
      full_name: p.full_name ? String(p.full_name) : null,
      phone: p.phone ? String(p.phone) : null,
    });
  }

  const ownedTenants = new Map<string, Array<Record<string, unknown>>>();
  for (const t of tenantsRes.data ?? []) {
    const r = t as Record<string, unknown>;
    const ownerId = r.owner_user_id ? String(r.owner_user_id) : "";
    if (!ownerId) continue;
    const list = ownedTenants.get(ownerId) ?? [];
    list.push(r);
    ownedTenants.set(ownerId, list);
  }

  const rows: SuperAdminRegisteredUserRow[] = authUsers
    .map((u) => {
      const profile = profileMap.get(u.id);
      const userTenants = ownedTenants.get(u.id) ?? [];
      const firstTenant = userTenants[0];
      const storesArr = Array.isArray(firstTenant?.stores)
        ? (firstTenant.stores as Array<Record<string, unknown>>)
        : [];
      const firstStore = storesArr[0];
      const domainsArr = Array.isArray(firstStore?.domains)
        ? (firstStore.domains as Array<Record<string, unknown>>)
        : [];
      const primaryDomain =
        domainsArr.find((d) => Boolean(d.is_primary)) ?? domainsArr[0] ?? null;
      const subsRaw = firstTenant?.subscriptions;
      const subObj = (Array.isArray(subsRaw) ? subsRaw[0] : subsRaw) as
        | Record<string, unknown>
        | undefined;
      const planRaw = subObj?.subscription_plans;
      const planObj = (Array.isArray(planRaw) ? planRaw[0] : planRaw) as
        | Record<string, unknown>
        | undefined;

      return {
        user_id: u.id,
        full_name: profile?.full_name ?? u.full_name ?? null,
        email: u.email,
        email_confirmed: Boolean(u.email_confirmed_at),
        phone: profile?.phone ?? null,
        created_at: u.created_at,
        last_sign_in_at: u.last_sign_in_at,
        stores_count: userTenants.length,
        tenant_id: firstTenant ? String(firstTenant.id) : null,
        business_name: firstTenant ? String(firstTenant.business_name) : null,
        store_name: firstStore?.name ? String(firstStore.name) : null,
        store_subdomain: firstStore?.subdomain ? String(firstStore.subdomain) : null,
        primary_hostname: primaryDomain?.hostname ? String(primaryDomain.hostname) : null,
        store_is_live: firstStore ? Boolean(firstStore.is_live) : false,
        plan_name: planObj?.name ? String(planObj.name) : null,
        lifecycle_status: firstTenant?.lifecycle_status
          ? String(firstTenant.lifecycle_status)
          : null,
      };
    })
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));

  return { rows, error: null };
}

export async function listSuperAdminPlans(): Promise<SubscriptionPlanRecord[]> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("subscription_plans")
    .select(
      "id, code, name, description, monthly_price_minor, annual_price_minor, currency, sort_order, is_active, is_public, limits_json, features_json, paystack_monthly_plan_code, paystack_annual_plan_code, created_at, updated_at",
    )
    .order("sort_order", { ascending: true });

  return (data ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    const limitsJson = (r.limits_json ?? {}) as Record<string, unknown>;
    const featuresJson = (r.features_json ?? {}) as Record<string, unknown>;
    return {
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      description: r.description ? String(r.description) : null,
      monthly_price_minor: String(r.monthly_price_minor ?? 0),
      annual_price_minor: String(r.annual_price_minor ?? 0),
      currency: String(r.currency ?? "NGN").toUpperCase() as CurrencyCode,
      sort_order: Number(r.sort_order ?? 100),
      is_active: Boolean(r.is_active),
      is_public: r.is_public === undefined ? true : Boolean(r.is_public),
      limits_json: limitsJson,
      features_json: featuresJson,
      entitlements: parsePlanEntitlements(limitsJson, featuresJson),
      paystack_monthly_plan_code: r.paystack_monthly_plan_code
        ? String(r.paystack_monthly_plan_code)
        : null,
      paystack_annual_plan_code: r.paystack_annual_plan_code
        ? String(r.paystack_annual_plan_code)
        : null,
      created_at: String(r.created_at ?? ""),
      updated_at: String(r.updated_at ?? ""),
    };
  });
}

export async function getSuperAdminFinancials(): Promise<{
  currency: CurrencyCode;
  grossMinor: string;
  refundedMinor: string;
  netMinor: string;
  merchantOrderGmvMinor: string;
  succeededCount: number;
  failedCount: number;
  refundedCount: number;
  byPlan: Array<{ planCode: string; planName: string; revenueMinor: string; count: number }>;
  byPeriod: Array<{ period: string; revenueMinor: string; count: number }>;
  payments: SubscriptionPaymentRecord[];
}> {
  const admin = createSupabaseAdminClient();
  const [paymentsRes, ordersRes, currencyRes] = await Promise.all([
    admin
      .from("subscription_payments")
      .select(
        "id, tenant_id, plan_id, billing_interval, provider, provider_reference, provider_transaction_id, amount_minor, fees_minor, refunded_amount_minor, currency, status, payment_purpose, channel, customer_email, failure_reason, paid_at, refunded_at, created_at, tenants(business_name), subscription_plans(code, name)",
      )
      .order("created_at", { ascending: false })
      .limit(250),
    admin
      .from("orders")
      .select("total_minor, currency, payment_status")
      .eq("payment_status", "paid"),
    admin
      .from("platform_settings")
      .select("value_json")
      .eq("key", "default_currency")
      .maybeSingle(),
  ]);

  const currency = (
    typeof currencyRes.data?.value_json === "string" ? currencyRes.data.value_json : "NGN"
  ).toUpperCase() as CurrencyCode;

  const payments: SubscriptionPaymentRecord[] = (paymentsRes.data ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    const tJoin = r.tenants;
    const tObj = (Array.isArray(tJoin) ? tJoin[0] : tJoin) as Record<string, unknown> | undefined;
    const pJoin = r.subscription_plans;
    const pObj = (Array.isArray(pJoin) ? pJoin[0] : pJoin) as Record<string, unknown> | undefined;
    return {
      id: String(r.id),
      tenant_id: String(r.tenant_id),
      tenant_name: tObj?.business_name ? String(tObj.business_name) : undefined,
      plan_id: String(r.plan_id),
      plan_code: pObj?.code ? String(pObj.code) : undefined,
      plan_name: pObj?.name ? String(pObj.name) : undefined,
      billing_interval: r.billing_interval === "annual" ? "annual" : "monthly",
      provider: r.provider === "manual" ? "manual" : "paystack",
      provider_reference: String(r.provider_reference),
      provider_transaction_id: r.provider_transaction_id ? String(r.provider_transaction_id) : null,
      amount_minor: String(r.amount_minor ?? 0),
      fees_minor: r.fees_minor !== null && r.fees_minor !== undefined ? String(r.fees_minor) : null,
      refunded_amount_minor: String(r.refunded_amount_minor ?? 0),
      currency: String(r.currency ?? "NGN").toUpperCase() as CurrencyCode,
      status: String(r.status ?? "pending") as SubscriptionPaymentRecord["status"],
      payment_purpose: String(r.payment_purpose ?? "upgrade"),
      channel: r.channel ? String(r.channel) : null,
      customer_email: r.customer_email ? String(r.customer_email) : null,
      failure_reason: r.failure_reason ? String(r.failure_reason) : null,
      paid_at: r.paid_at ? String(r.paid_at) : null,
      refunded_at: r.refunded_at ? String(r.refunded_at) : null,
      created_at: String(r.created_at),
    };
  });

  const fin = aggregateSubscriptionFinancials(
    payments.map((p) => ({
      planCode: p.plan_code ?? "unknown",
      planName: p.plan_name ?? "Unknown",
      billingInterval: p.billing_interval,
      status: p.status,
      amountMinor: BigInt(p.amount_minor),
      refundedAmountMinor: BigInt(p.refunded_amount_minor),
      currency: p.currency,
      paidAt: p.paid_at,
    })),
    currency,
  );

  let merchantOrderGmvMinor = 0n;
  for (const ord of ordersRes.data ?? []) {
    const o = ord as Record<string, unknown>;
    if (String(o.currency ?? "").toUpperCase() === currency) {
      merchantOrderGmvMinor += BigInt(String(o.total_minor ?? 0));
    }
  }

  return {
    currency,
    grossMinor: fin.grossSucceededMinor.toString(10),
    refundedMinor: fin.totalRefundedMinor.toString(10),
    netMinor: fin.netRevenueMinor.toString(10),
    merchantOrderGmvMinor: merchantOrderGmvMinor.toString(10),
    succeededCount: fin.succeededCount,
    failedCount: fin.failedCount,
    refundedCount: fin.refundedCount,
    byPlan: fin.byPlan.map((b) => ({
      ...b,
      revenueMinor: b.revenueMinor.toString(10),
    })),
    byPeriod: fin.byPeriod.map((b) => ({
      ...b,
      revenueMinor: b.revenueMinor.toString(10),
    })),
    payments,
  };
}

export async function getSuperAdminSettingsData(): Promise<{
  settings: Record<string, unknown>;
  reservedSubdomains: Array<{ label: string; reason: string; created_at: string }>;
  platformAdmins: Array<{
    user_id: string;
    role: string;
    mfa_required: boolean;
    is_active: boolean;
    created_at: string;
  }>;
  auditLogs: Array<{
    id: string;
    actor_type: string;
    actor_id: string | null;
    action: string;
    resource_type: string;
    resource_id: string | null;
    created_at: string;
  }>;
}> {
  const admin = createSupabaseAdminClient();
  const [settingsRes, subdomainsRes, adminsRes, logsRes] = await Promise.all([
    admin.from("platform_settings").select("key, value_json"),
    admin
      .from("reserved_subdomains")
      .select("label, reason, created_at")
      .order("label", { ascending: true })
      .limit(200),
    admin
      .from("platform_admins")
      .select("user_id, role, mfa_required, is_active, created_at")
      .order("created_at", { ascending: true }),
    admin
      .from("audit_logs")
      .select("id, actor_type, actor_id, action, resource_type, resource_id, created_at")
      .order("created_at", { ascending: false })
      .limit(40),
  ]);

  const settings: Record<string, unknown> = {};
  for (const row of settingsRes.data ?? []) {
    settings[String(row.key)] = row.value_json;
  }

  return {
    settings,
    reservedSubdomains: (subdomainsRes.data ?? []).map((s) => ({
      label: String(s.label),
      reason: String(s.reason),
      created_at: String(s.created_at),
    })),
    platformAdmins: (adminsRes.data ?? []).map((a) => ({
      user_id: String(a.user_id),
      role: String(a.role),
      mfa_required: Boolean(a.mfa_required),
      is_active: Boolean(a.is_active),
      created_at: String(a.created_at),
    })),
    auditLogs: (logsRes.data ?? []).map((l) => ({
      id: String(l.id),
      actor_type: String(l.actor_type),
      actor_id: l.actor_id ? String(l.actor_id) : null,
      action: String(l.action),
      resource_type: String(l.resource_type),
      resource_id: l.resource_id ? String(l.resource_id) : null,
      created_at: String(l.created_at),
    })),
  };
}
