import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { EntitlementGateCard } from "@/components/dashboard/entitlement-gate-card";
import { resolveDateRange } from "@/lib/analytics/calculations";
import { canUseFeature } from "@/lib/billing/entitlements";
import { roleHasPermission } from "@/lib/security/rbac";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import {
  getTenantAdvancedAnalytics,
  getTenantEntitlements,
} from "@/modules/analytics/service";
import { AnalyticsDashboardClient } from "./analytics-client";

interface AnalyticsPageProps {
  searchParams: Promise<{
    range?: string;
    from?: string;
    to?: string;
    currency?: string;
    category?: string;
  }>;
}

export default async function AnalyticsPage({ searchParams }: AnalyticsPageProps) {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Analytics
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const sp = await searchParams;
  const { planName, entitlements } = await getTenantEntitlements(tenant.id);
  const canViewAdvanced = canUseFeature(entitlements, "advancedAnalytics");
  const canExport = roleHasPermission(tenant.role, "customers.export");

  if (!canViewAdvanced) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Business performance, product insights, and financial reporting for {tenant.business_name}.
          </p>
        </div>
        <EntitlementGateCard
          title="Upgrade to unlock Advanced Analytics"
          description="Your current plan does not include advanced financial breakdowns, product turnover analytics, date comparisons, or report exports. Upgrade your plan in Billing to access full insights from your real store data."
          planName={planName}
        />
      </div>
    );
  }

  const window = resolveDateRange(sp.range, sp.from, sp.to);
  const analytics = await getTenantAdvancedAnalytics({
    tenantId: tenant.id,
    baseCurrency: tenant.base_currency,
    window,
    selectedCurrency: sp.currency ?? null,
    categoryFilterId: sp.category ?? null,
  });

  return (
    <AnalyticsDashboardClient
      businessName={tenant.business_name}
      window={window}
      analytics={analytics}
      selectedCategoryId={sp.category ?? ""}
      canExport={canExport}
    />
  );
}
