import Link from "next/link";
import { ExternalLink, Globe, Plus } from "lucide-react";
import { CopyStoreLinkButton } from "@/components/dashboard/copy-store-link-button";
import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { StoreSettingsForm } from "@/app/dashboard/store/store-settings-form";
import { requireAuthenticatedUser } from "@/modules/auth/service";

export default async function MyStorePage() {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  if (!tenant) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#072415]">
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
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#072415]">
            My Store
          </h1>
          <p className="mt-1 text-sm text-[#4D695A]">
            Preview your storefront link, toggle availability, and manage public contact details.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {previewPath ? (
            <>
              <CopyStoreLinkButton
                path={previewPath}
                hostname={tenant.primary_hostname}
                label="Copy store link"
              />
              <Link
                href={previewPath}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#B8F22C] px-4 text-xs font-bold text-[#031B0E] transition-colors hover:bg-[#A7E31B]"
              >
                Preview storefront
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </>
          ) : (
            <Link
              href="/onboarding"
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#B8F22C] px-4 text-xs font-bold text-[#031B0E] transition-colors hover:bg-[#A7E31B]"
            >
              <Plus className="h-3.5 w-3.5" />
              Create store
            </Link>
          )}
        </div>
      </div>

      <section className="rounded-xl border border-[#DCE6DA] bg-white p-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <p className="text-xs font-medium text-[#5A7566]">Primary store address</p>
            <p className="mt-1 break-all font-mono text-sm font-semibold text-[#072415]">
              {tenant.primary_hostname ?? (tenant.subdomain ? `${tenant.subdomain}.bizstorerify.com` : "—")}
            </p>
            {previewPath ? (
              <Link
                href={previewPath}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#237B14] hover:underline"
              >
                Open preview ({previewPath})
                <ExternalLink className="h-3 w-3" />
              </Link>
            ) : null}
          </div>
          <div>
            <p className="text-xs font-medium text-[#5A7566]">Availability status</p>
            <p className="mt-1 text-sm font-semibold text-[#072415]">
              {tenant.store_is_live ? "Live" : "Paused"}
            </p>
            <p className="mt-0.5 text-xs text-[#5A7566]">
              {tenant.store_is_live
                ? "Publish your theme in Storefront Builder to make updates public."
                : "Visitors see a paused message until you turn this back on."}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-[#5A7566]">Default currency</p>
            <p className="mt-1 font-mono text-sm font-semibold text-[#072415]">
              {tenant.base_currency}
            </p>
            <Link
              href="/dashboard/settings"
              className="mt-0.5 inline-flex text-xs font-medium text-[#237B14] hover:underline"
            >
              Change in Business Settings
            </Link>
          </div>
        </div>
        <p className="mt-4 border-t border-[#EDF3EC] pt-3 text-xs text-[#5A7566]">
          Your free Bizstorerify subdomain stays active permanently. Connect and manage custom
          domains under{" "}
          <Link
            href="/dashboard/settings/domains"
            className="font-semibold text-[#237B14] hover:underline"
          >
            Domains &amp; Email
          </Link>
          .
        </p>
      </section>

      <section className="rounded-xl border border-[#DCE6DA] bg-white p-6">
        <h2 className="font-display text-base font-semibold text-[#072415]">
          Store configuration
        </h2>
        <p className="mt-1 text-xs text-[#5A7566]">
          Updates save directly to your isolated store record.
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
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/dashboard/products/new"
            className="inline-flex h-9 items-center justify-center whitespace-nowrap rounded-full border border-[#DCE6DA] bg-white px-4 text-xs font-semibold text-[#072415] transition-colors hover:bg-[#F5F9F4]"
          >
            Add product
          </Link>
          <Link
            href="/dashboard/storefront"
            className="inline-flex h-9 items-center justify-center whitespace-nowrap rounded-full bg-[#B8F22C] px-5 text-xs font-bold text-[#031B0E] transition-colors hover:bg-[#A7E31B]"
          >
            Open Storefront Builder
          </Link>
        </div>
      </section>
    </div>
  );
}
