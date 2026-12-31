import { MarketingSubnav } from "@/components/dashboard/marketing-subnav";
import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { roleHasPermission } from "@/lib/security/rbac";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { getTenantExtendedCoupons } from "@/modules/marketing/service";
import { CouponsClient } from "./coupons-client";

export default async function CouponsPage() {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Coupons &amp; Discounts
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const supabase = await createSupabaseServerClient();
  const [couponsRes, productsRes, categoriesRes] = await Promise.all([
    getTenantExtendedCoupons(tenant.id),
    supabase
      .from("products")
      .select("id, name")
      .eq("tenant_id", tenant.id)
      .neq("status", "archived")
      .order("name", { ascending: true })
      .limit(200),
    supabase
      .from("categories")
      .select("id, name")
      .eq("tenant_id", tenant.id)
      .order("name", { ascending: true })
      .limit(100),
  ]);

  const canManage =
    tenant.role === "owner" || tenant.role === "admin" || tenant.role === "manager";
  const canExport = roleHasPermission(tenant.role, "customers.export");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Coupons &amp; Discounts
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Server-validated checkout discount codes with caps, per-customer limits, product/category rules, and performance metrics.
        </p>
      </div>

      <MarketingSubnav />

      <CouponsClient
        tenantId={tenant.id}
        baseCurrency={tenant.base_currency}
        coupons={couponsRes.data}
        products={(productsRes.data ?? []).map((p) => ({ id: String(p.id), name: String(p.name) }))}
        categories={(categoriesRes.data ?? []).map((c) => ({ id: String(c.id), name: String(c.name) }))}
        canManage={canManage}
        canExport={canExport}
      />
    </div>
  );
}
