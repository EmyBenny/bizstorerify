import { EntitlementGateCard } from "@/components/dashboard/entitlement-gate-card";
import { MarketingSubnav } from "@/components/dashboard/marketing-subnav";
import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { canUseFeature } from "@/lib/billing/entitlements";
import { roleHasPermission } from "@/lib/security/rbac";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { getTenantEntitlements } from "@/modules/analytics/service";
import {
  getTenantAbandonedCarts,
  getTenantMarketingSettings,
} from "@/modules/marketing/service";
import { AbandonedCartsClient } from "./abandoned-carts-client";

export default async function AbandonedCartsPage() {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Abandoned Carts
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const { planName, entitlements } = await getTenantEntitlements(tenant.id);
  if (!canUseFeature(entitlements, "marketingTools")) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Abandoned Carts
        </h1>
        <MarketingSubnav />
        <EntitlementGateCard
          title="Upgrade to unlock Abandoned Cart Recovery"
          description="Detect inactive shopping carts, generate secure one-click recovery links, and attribute recovered orders on paid plans."
          planName={planName}
        />
      </div>
    );
  }

  const [cartsRes, settingsRes] = await Promise.all([
    getTenantAbandonedCarts(tenant.id, tenant.base_currency),
    getTenantMarketingSettings(tenant.id),
  ]);

  const canManage =
    tenant.role === "owner" || tenant.role === "admin" || tenant.role === "manager";
  const canExport = roleHasPermission(tenant.role, "customers.export");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Abandoned Carts
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Carts inactive for more than {cartsRes.thresholdMinutes} minutes with items inside. Recovery is attributed only when a paid order completes.
        </p>
      </div>

      <MarketingSubnav />

      <AbandonedCartsClient
        tenantId={tenant.id}
        carts={cartsRes.data}
        emailProviderConfigured={settingsRes.data.emailProviderConfigured}
        canManage={canManage}
        canExport={canExport}
      />
    </div>
  );
}
