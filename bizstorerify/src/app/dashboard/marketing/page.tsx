import { EntitlementGateCard } from "@/components/dashboard/entitlement-gate-card";
import { MarketingSubnav } from "@/components/dashboard/marketing-subnav";
import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { canUseFeature } from "@/lib/billing/entitlements";
import { roleHasPermission } from "@/lib/security/rbac";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { getTenantEntitlements } from "@/modules/analytics/service";
import {
  getTenantExtendedCoupons,
  getTenantMarketingCampaigns,
  getTenantMarketingSettings,
} from "@/modules/marketing/service";
import { MarketingClient } from "./marketing-client";

export default async function MarketingPage() {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Marketing
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const { planName, entitlements } = await getTenantEntitlements(tenant.id);
  const canUseMarketing = canUseFeature(entitlements, "marketingTools");

  if (!canUseMarketing) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Marketing
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Campaigns, coupons, abandoned-cart recovery, and integrations for {tenant.business_name}.
          </p>
        </div>
        <EntitlementGateCard
          title="Upgrade to unlock Marketing Tools"
          description="Your current subscription plan does not include marketing campaigns, abandoned-cart recovery, email broadcasts, or official WhatsApp Business integration."
          planName={planName}
        />
      </div>
    );
  }

  const [settingsRes, campaignsRes, couponsRes] = await Promise.all([
    getTenantMarketingSettings(tenant.id),
    getTenantMarketingCampaigns(tenant.id),
    getTenantExtendedCoupons(tenant.id),
  ]);

  const canManageIntegrations = tenant.role === "owner" || tenant.role === "admin";
  const canManageCampaigns =
    tenant.role === "owner" || tenant.role === "admin" || tenant.role === "manager";
  const canExport = roleHasPermission(tenant.role, "customers.export");

  const storeBaseUrl = tenant.primary_hostname
    ? `https://${tenant.primary_hostname}`
    : `${process.env.NEXT_PUBLIC_BIZSTORERIFY_URL?.replace(/\/$/, "") || "https://bizstorerify.vercel.app"}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Marketing
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage consented email and WhatsApp Business campaigns, social links, and audience rules for{" "}
          {tenant.business_name}.
        </p>
      </div>

      <MarketingSubnav />

      <MarketingClient
        tenantId={tenant.id}
        businessName={tenant.business_name}
        baseCurrency={tenant.base_currency}
        storeBaseUrl={storeBaseUrl}
        settings={settingsRes.data}
        campaigns={campaignsRes.data}
        coupons={couponsRes.data}
        canManageCampaigns={canManageCampaigns}
        canManageIntegrations={canManageIntegrations}
        canExport={canExport}
      />
    </div>
  );
}
