import Link from "next/link";
import { ExternalLink, Globe } from "lucide-react";
import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { StoreSettingsForm } from "@/app/dashboard/store/store-settings-form";
import { requireAuthenticatedUser } from "@/modules/auth/service";

export default async function MyStorePage() {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          My Store
        </h1>
        <NoBusinessEmptyState />
      </div>
    );
  }

  const canEdit = tenant.role === "owner" || tenant.role === "admin";
  const previewPath = tenant.subdomain ? `/sites/${tenant.subdomain}` : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            My Store
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your storefront address, availability, and public contact information.
          </p>
        </div>

        {previewPath ? (
          <Link
            href={previewPath}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Open storefront preview
            <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
          </Link>
        ) : null}
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <p className="text-xs font-medium text-slate-500">Primary address</p>
            <p className="mt-1 font-mono text-sm text-slate-900 break-all">
              {tenant.primary_hostname ?? tenant.subdomain ?? "—"}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Status</p>
            <p className="mt-1 text-sm font-medium text-slate-900">
              {tenant.store_is_live ? "Live" : "Paused"}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Default currency</p>
            <p className="mt-1 font-mono text-sm text-slate-900">{tenant.base_currency}</p>
          </div>
        </div>
        <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
          Your free Bizstorerify subdomain stays active permanently. Connect and manage custom
          domains under{" "}
          <Link href="/dashboard/settings/domains" className="text-[#13382C] font-medium hover:underline">
            Domains &amp; Email
          </Link>
          .
        </p>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Store configuration
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Updates persist immediately to your isolated store record.
        </p>
        <div className="mt-5">
          <StoreSettingsForm tenant={tenant} canEdit={canEdit} />
        </div>
      </section>

      <section className="flex flex-col gap-4 rounded-xl border border-[#DCE6DA] bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F2EA] text-[#062B16]">
            <Globe className="h-5 w-5" />
          </span>
          <div>
            <h3 className="font-display text-sm font-semibold text-[#072415]">
              Storefront themes &amp; visual builder
            </h3>
            <p className="mt-0.5 text-xs text-[#4D695A]">
              Customize your storefront theme, hero sections, banners, colors, and policies, then
              publish live updates whenever you are ready.
            </p>
          </div>
        </div>
        <Link
          href="/dashboard/storefront"
          className="inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-[#B8F22C] px-5 text-xs font-bold text-[#031B0E] transition-colors hover:bg-[#A7E31B]"
        >
          Open Storefront Builder
        </Link>
      </section>
    </div>
  );
}
