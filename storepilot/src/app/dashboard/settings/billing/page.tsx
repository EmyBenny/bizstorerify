import { Alert } from "@/components/ui/alert";
import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { BillingClient } from "@/app/dashboard/settings/billing/billing-client";
import { roleHasPermission } from "@/lib/security/rbac";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { getMerchantBillingOverview } from "@/modules/billing/service";

export const dynamic = "force-dynamic";

export default async function MerchantBillingSettingsPage() {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[#10241D]">
          Subscription &amp; Billing
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const canManage = roleHasPermission(tenant.role, "billing.manage");
  const overviewRes = canManage
    ? await getMerchantBillingOverview(tenant.id)
    : {
        data: {
          subscription: null,
          plans: [],
          usage: { productsCount: 0, staffCount: 0, customDomainsCount: 0, storageUsedMb: 0 },
          payments: [],
          invoices: [],
          paystackConfigured: false,
          emailProviderConfigured: false,
        },
        error: null,
      };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[#10241D]">
          Subscription &amp; Billing
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage your Bizstorerify plan, usage allowances, renewals, and invoices for{" "}
          <span className="font-medium text-[#10241D]">{tenant.business_name}</span>. Platform
          subscription billing is completely separate from your customer order payments.
        </p>
      </div>

      {!canManage ? (
        <Alert tone="info">
          Only business owners and admins can view subscription billing details or manage plan
          changes.
        </Alert>
      ) : (
        <BillingClient
          tenantId={tenant.id}
          businessName={tenant.business_name}
          overview={overviewRes.data}
          loadError={overviewRes.error}
        />
      )}
    </div>
  );
}
