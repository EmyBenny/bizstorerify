import { SuperAdminShell } from "@/components/layouts/super-admin-shell";
import { PlatformSettingsClient } from "@/app/super-admin/settings/settings-client";
import { requirePlatformAdmin } from "@/modules/auth/service";
import { getSuperAdminSettingsData } from "@/modules/super-admin/service";

export const dynamic = "force-dynamic";

export default async function SuperAdminSettingsPage() {
  const context = await requirePlatformAdmin(["super_admin", "ops"]);
  const data = await getSuperAdminSettingsData();

  return (
    <SuperAdminShell context={context} activePath="/super-admin/settings">
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
            Platform Settings
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Configure Bizstorerify branding, currency, subscription lifecycle windows, reserved
            subdomains, feature flags, notifications, and review platform activity logs.
          </p>
        </div>

        <PlatformSettingsClient
          settings={data.settings}
          reservedSubdomains={data.reservedSubdomains}
          platformAdmins={data.platformAdmins}
          auditLogs={data.auditLogs}
        />
      </div>
    </SuperAdminShell>
  );
}
