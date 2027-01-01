import { PLAN_CATALOG } from "@/config/plans";
import { createMoney, formatMoney, isSupportedCurrency } from "@/lib/money";
import { getAuthenticatedContext } from "@/modules/auth/service";
import {
  getSuperAdminFinancials,
  getSuperAdminOverview,
  getSuperAdminSettingsData,
  listSuperAdminMerchants,
  listSuperAdminPlans,
} from "@/modules/super-admin/service";
import {
  SuperAdminPortalClient,
  type PortalFinancialsData,
  type PortalMerchantRow,
  type PortalOverviewData,
  type PortalPlanCard,
  type PortalSettingsData,
} from "./super-admin-portal-client";

export const dynamic = "force-dynamic";

function fmtMinor(minor: string, currency: string): string {
  const n = BigInt(minor || "0");
  if (isSupportedCurrency(currency)) return formatMoney(createMoney(n, currency));
  return `${currency} ${minor}`;
}

function buildPreviewData(): {
  overview: PortalOverviewData;
  merchants: PortalMerchantRow[];
  plans: PortalPlanCard[];
  financials: PortalFinancialsData;
  settings: PortalSettingsData;
} {
  const overview: PortalOverviewData = {
    totalMerchants: 48,
    totalStores: 52,
    activeStores: 44,
    suspendedStores: 3,
    activeSubscriptions: 41,
    expiredSubscriptions: 4,
    mrrFormatted: "₦1,245,000.00",
    arrFormatted: "₦14,940,000.00",
    netRevenueFormatted: "₦4,820,000.00",
    merchantGmvFormatted: "₦18,640,500.00",
    successfulPaymentsCount: 162,
    failedPaymentsCount: 7,
    newRegistrations30d: 14,
    recentActivities: [
      {
        id: "sample-1",
        action: "subscription.renewed",
        actorType: "system",
        resourceType: "subscription",
        createdAt: "Sample · 2h ago",
      },
      {
        id: "sample-2",
        action: "store.published",
        actorType: "merchant",
        resourceType: "store",
        createdAt: "Sample · 5h ago",
      },
      {
        id: "sample-3",
        action: "domain.verified",
        actorType: "system",
        resourceType: "domain",
        createdAt: "Sample · 1d ago",
      },
      {
        id: "sample-4",
        action: "plan.updated",
        actorType: "platform_admin",
        resourceType: "subscription_plan",
        createdAt: "Sample · 2d ago",
      },
    ],
  };

  const merchants: PortalMerchantRow[] = [
    {
      id: "sample-m1",
      businessName: "Kola Studio (Sample)",
      subdomain: "kola-studio.bizstorerify.com",
      status: "active",
      planName: "Growth",
      storeLive: true,
      productsCount: 64,
      staffCount: 4,
      countryCode: "NG",
      createdAt: "Mar 2026",
    },
    {
      id: "sample-m2",
      businessName: "Zuri Skincare (Sample)",
      subdomain: "zuri-skincare.bizstorerify.com",
      status: "active",
      planName: "Business",
      storeLive: true,
      productsCount: 128,
      staffCount: 7,
      countryCode: "NG",
      createdAt: "Feb 2026",
    },
    {
      id: "sample-m3",
      businessName: "Apex Gadgets (Sample)",
      subdomain: "apex-gadgets.bizstorerify.com",
      status: "trial",
      planName: "Starter",
      storeLive: true,
      productsCount: 19,
      staffCount: 2,
      countryCode: "GH",
      createdAt: "Apr 2026",
    },
    {
      id: "sample-m4",
      businessName: "Loom Crafts (Sample)",
      subdomain: "loom-crafts.bizstorerify.com",
      status: "grace_period",
      planName: "Growth",
      storeLive: true,
      productsCount: 42,
      staffCount: 3,
      countryCode: "NG",
      createdAt: "Jan 2026",
    },
    {
      id: "sample-m5",
      businessName: "Metro Apparel (Sample)",
      subdomain: "metro-apparel.bizstorerify.com",
      status: "suspended",
      planName: "Starter",
      storeLive: false,
      productsCount: 11,
      staffCount: 1,
      countryCode: "KE",
      createdAt: "Dec 2025",
    },
  ];

  const plans: PortalPlanCard[] = PLAN_CATALOG.map((p) => {
    const highlights: string[] = [];
    if (p.limits.customDomains > 0) highlights.push("Custom domains");
    if (p.limits.aiCreditsMonthly > 0) {
      highlights.push(`${p.limits.aiCreditsMonthly.toLocaleString()} AI credits/mo`);
    }
    highlights.push(`${Math.round(p.limits.storageMb / 1024 * 10) / 10} GB storage`);

    return {
      id: p.code,
      code: p.code,
      name: p.name,
      description: p.audience,
      monthlyFormatted: formatMoney(createMoney(p.monthlyPriceMinor, p.currency)),
      annualFormatted: formatMoney(createMoney(p.annualPriceMinor, p.currency)),
      isActive: true,
      maxProducts:
        p.limits.maxProducts < 0 ? "Unlimited" : p.limits.maxProducts.toLocaleString(),
      maxStaff: p.limits.maxStaff < 0 ? "Unlimited" : p.limits.maxStaff.toLocaleString(),
      customDomains:
        p.limits.customDomains < 0 ? "Unlimited" : p.limits.customDomains.toLocaleString(),
      highlights,
    };
  });

  const financials: PortalFinancialsData = {
    grossFormatted: "₦4,950,000.00",
    refundedFormatted: "₦130,000.00",
    netFormatted: "₦4,820,000.00",
    merchantGmvFormatted: "₦18,640,500.00",
    succeededCount: 162,
    failedCount: 7,
    refundedCount: 2,
    byPlan: [
      { planName: "Starter", revenueFormatted: "₦890,000.00", count: 71 },
      { planName: "Growth", revenueFormatted: "₦2,140,000.00", count: 64 },
      { planName: "Business", revenueFormatted: "₦1,790,000.00", count: 27 },
    ],
    byPeriod: [
      { period: "Nov", revenueNumber: 620000, revenueFormatted: "₦620,000.00", count: 21 },
      { period: "Dec", revenueNumber: 745000, revenueFormatted: "₦745,000.00", count: 26 },
      { period: "Jan", revenueNumber: 880000, revenueFormatted: "₦880,000.00", count: 31 },
      { period: "Feb", revenueNumber: 960000, revenueFormatted: "₦960,000.00", count: 35 },
      { period: "Mar", revenueNumber: 1120000, revenueFormatted: "₦1,120,000.00", count: 40 },
      { period: "Apr", revenueNumber: 1245000, revenueFormatted: "₦1,245,000.00", count: 44 },
    ],
    payments: [
      {
        id: "sample-p1",
        reference: "BIZ-SUB-SAMPLE-001",
        tenantName: "Zuri Skincare (Sample)",
        planName: "Business",
        interval: "monthly",
        status: "succeeded",
        amountFormatted: "₦65,000.00",
        date: "Sample · Today",
      },
      {
        id: "sample-p2",
        reference: "BIZ-SUB-SAMPLE-002",
        tenantName: "Kola Studio (Sample)",
        planName: "Growth",
        interval: "annual",
        status: "succeeded",
        amountFormatted: "₦250,000.00",
        date: "Sample · Yesterday",
      },
      {
        id: "sample-p3",
        reference: "BIZ-SUB-SAMPLE-003",
        tenantName: "Metro Apparel (Sample)",
        planName: "Starter",
        interval: "monthly",
        status: "failed",
        amountFormatted: "₦12,500.00",
        date: "Sample · 3d ago",
      },
    ],
  };

  const settings: PortalSettingsData = {
    defaultCurrency: "NGN",
    graceDays: 7,
    reservationDays: 30,
    reservedSubdomains: [
      { label: "admin", reason: "Platform console" },
      { label: "app", reason: "Merchant workspace" },
      { label: "api", reason: "Platform API" },
      { label: "www", reason: "Primary marketing site" },
      { label: "support", reason: "Customer support" },
      { label: "billing", reason: "Billing portal" },
    ],
    platformAdmins: [
      { label: "owner@example.com (Sample)", role: "super_admin", mfaRequired: true, isActive: true },
      { label: "ops@example.com (Sample)", role: "support_admin", mfaRequired: true, isActive: true },
    ],
  };

  return { overview, merchants, plans, financials, settings };
}

export default async function SuperAdminPortalPage() {
  const context = await getAuthenticatedContext();
  const isVerifiedAdmin = Boolean(
    context?.platformAdmin?.isActive &&
      (!context.platformAdmin.mfaRequired || context.aal === "aal2"),
  );
  const canQueryAdminDb = isVerifiedAdmin && Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);

  if (canQueryAdminDb && context) {
    const [ov, merchRes, plansList, fin, set] = await Promise.all([
      getSuperAdminOverview(),
      listSuperAdminMerchants(),
      listSuperAdminPlans(),
      getSuperAdminFinancials(),
      getSuperAdminSettingsData(),
    ]);

    const overview: PortalOverviewData = {
      totalMerchants: ov.totalMerchants,
      totalStores: ov.totalStores,
      activeStores: ov.activeStores,
      suspendedStores: ov.suspendedStores,
      activeSubscriptions: ov.activeSubscriptions,
      expiredSubscriptions: ov.expiredSubscriptions,
      mrrFormatted: fmtMinor(ov.mrrMinor, ov.currency),
      arrFormatted: fmtMinor(ov.arrMinor, ov.currency),
      netRevenueFormatted: fmtMinor(ov.totalSubscriptionRevenueMinor, ov.currency),
      merchantGmvFormatted: fmtMinor(ov.merchantOrderGmvMinor, ov.currency),
      successfulPaymentsCount: ov.successfulPaymentsCount,
      failedPaymentsCount: ov.failedPaymentsCount,
      newRegistrations30d: ov.newRegistrations30d,
      recentActivities: ov.recentActivities.map((a) => ({
        id: a.id,
        action: a.action,
        actorType: a.actor_type,
        resourceType: a.resource_type,
        createdAt: new Date(a.created_at).toLocaleString("en-NG", {
          dateStyle: "medium",
          timeStyle: "short",
        }),
      })),
    };

    const merchants: PortalMerchantRow[] = merchRes.rows.map((m) => ({
      id: m.tenant_id,
      businessName: m.business_name,
      subdomain: m.store_subdomain ?? m.slug,
      status: m.lifecycle_status,
      planName: m.plan_name ?? "Free",
      storeLive: m.store_is_live,
      productsCount: m.products_count,
      staffCount: m.staff_count,
      countryCode: m.country_code,
      createdAt: new Date(m.created_at).toLocaleDateString("en-NG", {
        month: "short",
        year: "numeric",
      }),
    }));

    const plans: PortalPlanCard[] = plansList.map((p) => {
      const highlights: string[] = [];
      if (p.entitlements.features.customDomain) highlights.push("Custom domain");
      if (p.entitlements.features.advancedAnalytics) highlights.push("Advanced analytics");
      if (p.entitlements.features.marketingTools) highlights.push("Marketing tools");
      if (p.entitlements.features.prioritySupport) highlights.push("Priority support");

      return {
        id: p.id,
        code: p.code,
        name: p.name,
        description: p.description ?? "Bizstorerify subscription plan",
        monthlyFormatted: fmtMinor(p.monthly_price_minor, p.currency),
        annualFormatted: fmtMinor(p.annual_price_minor, p.currency),
        isActive: p.is_active,
        maxProducts:
          p.entitlements.limits.maxProducts < 0
            ? "Unlimited"
            : p.entitlements.limits.maxProducts.toLocaleString(),
        maxStaff:
          p.entitlements.limits.maxStaff < 0
            ? "Unlimited"
            : p.entitlements.limits.maxStaff.toLocaleString(),
        customDomains:
          p.entitlements.limits.customDomains < 0
            ? "Unlimited"
            : p.entitlements.limits.customDomains.toLocaleString(),
        highlights,
      };
    });

    const financials: PortalFinancialsData = {
      grossFormatted: fmtMinor(fin.grossMinor, fin.currency),
      refundedFormatted: fmtMinor(fin.refundedMinor, fin.currency),
      netFormatted: fmtMinor(fin.netMinor, fin.currency),
      merchantGmvFormatted: fmtMinor(fin.merchantOrderGmvMinor, fin.currency),
      succeededCount: fin.succeededCount,
      failedCount: fin.failedCount,
      refundedCount: fin.refundedCount,
      byPlan: fin.byPlan.map((b) => ({
        planName: b.planName,
        revenueFormatted: fmtMinor(b.revenueMinor, fin.currency),
        count: b.count,
      })),
      byPeriod: fin.byPeriod.map((b) => ({
        period: b.period,
        revenueNumber: Number(BigInt(b.revenueMinor || "0") / 100n),
        revenueFormatted: fmtMinor(b.revenueMinor, fin.currency),
        count: b.count,
      })),
      payments: fin.payments.slice(0, 25).map((p) => ({
        id: p.id,
        reference: p.provider_reference,
        tenantName: p.tenant_name ?? "Merchant",
        planName: p.plan_name ?? "Plan",
        interval: p.billing_interval,
        status: p.status,
        amountFormatted: fmtMinor(p.amount_minor, p.currency),
        date: new Date(p.created_at).toLocaleDateString("en-NG", { dateStyle: "medium" }),
      })),
    };

    const settings: PortalSettingsData = {
      defaultCurrency:
        typeof set.settings.default_currency === "string"
          ? set.settings.default_currency.toUpperCase()
          : "NGN",
      graceDays: Number(set.settings.grace_period_days ?? 7),
      reservationDays: Number(set.settings.subdomain_reservation_days ?? 30),
      reservedSubdomains: set.reservedSubdomains.map((s) => ({
        label: s.label,
        reason: s.reason,
      })),
      platformAdmins: set.platformAdmins.map((a) => ({
        label: `${a.user_id.slice(0, 8)}...`,
        role: a.role,
        mfaRequired: a.mfa_required,
        isActive: a.is_active,
      })),
    };

    return (
      <SuperAdminPortalClient
        mode="live"
        viewerEmail={context.email}
        viewerRole={context.platformAdmin?.role ?? null}
        viewerAal={context.aal}
        overview={overview}
        merchants={merchants}
        plans={plans}
        financials={financials}
        settings={settings}
      />
    );
  }

  const preview = buildPreviewData();
  return (
    <SuperAdminPortalClient
      mode="preview"
      viewerEmail={context?.email ?? null}
      viewerRole={null}
      viewerAal={null}
      overview={preview.overview}
      merchants={preview.merchants}
      plans={preview.plans}
      financials={preview.financials}
      settings={preview.settings}
    />
  );
}
