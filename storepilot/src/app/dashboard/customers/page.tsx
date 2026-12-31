import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { roleHasPermission } from "@/lib/security/rbac";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { getTenantEnrichedCustomers } from "@/modules/analytics/service";
import type { CustomerSegment } from "@/types/phase10";
import { CustomersDirectoryClient } from "./customers-client";

interface CustomersPageProps {
  searchParams: Promise<{
    q?: string;
    segment?: string;
    tag?: string;
  }>;
}

const VALID_SEGMENTS = new Set([
  "all",
  "new",
  "returning",
  "high_value",
  "inactive",
  "frequent_buyer",
  "opted_in",
]);

export default async function CustomersPage({ searchParams }: CustomersPageProps) {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Customers
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const sp = await searchParams;
  const segment = (VALID_SEGMENTS.has(sp.segment ?? "") ? sp.segment : "all") as
    | CustomerSegment
    | "all"
    | "opted_in";
  const canExport = roleHasPermission(tenant.role, "customers.export");

  const { data: customers, allTags, error } = await getTenantEnrichedCustomers({
    tenantId: tenant.id,
    baseCurrency: tenant.base_currency,
    search: sp.q ?? "",
    segment,
    tag: sp.tag ?? "",
  });

  return (
    <CustomersDirectoryClient
      businessName={tenant.business_name}
      customers={customers}
      allTags={allTags}
      initialQuery={sp.q ?? ""}
      initialSegment={segment}
      initialTag={sp.tag ?? ""}
      canExport={canExport}
      error={error}
    />
  );
}
