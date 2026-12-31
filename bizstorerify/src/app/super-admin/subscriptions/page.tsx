import { SuperAdminShell } from "@/components/layouts/super-admin-shell";
import { SubscriptionsAdminClient } from "@/app/super-admin/subscriptions/subscriptions-client";
import { requirePlatformAdmin } from "@/modules/auth/service";
import { listSuperAdminMerchants, listSuperAdminPlans } from "@/modules/super-admin/service";

export const dynamic = "force-dynamic";

export default async function SuperAdminSubscriptionsPage() {
  const context = await requirePlatformAdmin(["super_admin", "finance", "ops"]);
  const [plans, merchantsRes] = await Promise.all([
    listSuperAdminPlans(),
    listSuperAdminMerchants(),
  ]);

  const canEdit =
    context.platformAdmin?.role === "super_admin" ||
    context.platformAdmin?.role === "finance";

  return (
    <SuperAdminShell context={context} activePath="/super-admin/subscriptions">
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
            Plans &amp; Subscriptions
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Create and edit subscription plans, pricing (integer minor units), limits, and feature
            entitlements without modifying application code. Manual assignments are audited.
          </p>
        </div>

        <SubscriptionsAdminClient
          plans={plans}
          merchants={merchantsRes.rows}
          canEdit={canEdit}
        />
      </div>
    </SuperAdminShell>
  );
}
