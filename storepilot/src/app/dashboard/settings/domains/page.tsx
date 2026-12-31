import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { DomainsClient } from "@/app/dashboard/settings/domains/domains-client";
import { roleHasPermission } from "@/lib/security/rbac";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { getTenantDomainsOverview } from "@/modules/domains/service";

export default async function CustomDomainsPage() {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[#10241D]">
          Domains &amp; Email
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const canManage = roleHasPermission(tenant.role, "domains.manage");
  const { data: overview, error } = await getTenantDomainsOverview(
    tenant.id,
    tenant.store_id,
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[#10241D]">
          Domains &amp; Email
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Connect your existing root or <code className="font-mono text-xs">www</code> domain to{" "}
          {tenant.business_name} without disrupting your business email.
        </p>
      </div>

      <DomainsClient
        tenantId={tenant.id}
        storeName={tenant.store_name || tenant.business_name}
        subdomain={tenant.subdomain}
        canManage={canManage}
        overview={overview}
        loadError={error}
      />
    </div>
  );
}
