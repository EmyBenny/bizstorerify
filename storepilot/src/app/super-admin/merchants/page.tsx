import { SuperAdminShell } from "@/components/layouts/super-admin-shell";
import { MerchantsClient } from "@/app/super-admin/merchants/merchants-client";
import { requirePlatformAdmin } from "@/modules/auth/service";
import { listSuperAdminMerchants } from "@/modules/super-admin/service";

export const dynamic = "force-dynamic";

export default async function SuperAdminMerchantsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const context = await requirePlatformAdmin();
  const params = await searchParams;
  const { rows, error } = await listSuperAdminMerchants({
    search: params.q,
    status: params.status,
  });

  return (
    <SuperAdminShell context={context} activePath="/super-admin/merchants">
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
            Merchant Management
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Search, filter, inspect usage, suspend, or reactivate merchant accounts. Every action
            is recorded in immutable audit logs.
          </p>
        </div>

        <MerchantsClient
          rows={rows}
          initialSearch={params.q ?? ""}
          initialStatus={params.status ?? "all"}
          loadError={error}
          canSuspend={
            context.platformAdmin?.role === "super_admin" ||
            context.platformAdmin?.role === "ops"
          }
        />
      </div>
    </SuperAdminShell>
  );
}
