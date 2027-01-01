import Link from "next/link";
import { BookOpen, ShieldCheck, Store } from "lucide-react";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { SupportCenterClient } from "@/app/dashboard/support/support-center-client";

export default async function SupportPage() {
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#072415]">
          Help &amp; Support
        </h1>
        <p className="mt-1 text-sm text-[#4D695A]">
          Search setup guides, jump straight to merchant tools, or send a support request to our
          team.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <section className="rounded-xl border border-[#DCE6DA] bg-white p-5">
          <Store className="h-5 w-5 text-[#237B14]" />
          <h2 className="mt-3 font-display text-sm font-semibold text-[#072415]">
            Store setup &amp; preview
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#5A7566]">
            Launch additional stores from one account or copy your live storefront preview link.
          </p>
          <div className="mt-3 flex flex-wrap gap-3 text-xs font-semibold text-[#237B14]">
            <Link href="/dashboard/store" className="hover:underline">
              My Store
            </Link>
            <Link href="/onboarding" className="hover:underline">
              Create business
            </Link>
          </div>
        </section>

        <section className="rounded-xl border border-[#DCE6DA] bg-white p-5">
          <ShieldCheck className="h-5 w-5 text-[#237B14]" />
          <h2 className="mt-3 font-display text-sm font-semibold text-[#072415]">
            Team access &amp; security
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#5A7566]">
            Invite admins, managers, and staff with role-scoped access and single-use invite links.
          </p>
          <Link
            href="/dashboard/team"
            className="mt-3 inline-flex text-xs font-semibold text-[#237B14] hover:underline"
          >
            Open Team &amp; Staff
          </Link>
        </section>

        <section className="rounded-xl border border-[#DCE6DA] bg-white p-5">
          <BookOpen className="h-5 w-5 text-[#237B14]" />
          <h2 className="mt-3 font-display text-sm font-semibold text-[#072415]">
            Profile &amp; business details
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#5A7566]">
            Keep your personal login profile, business logo, address, and currency up to date.
          </p>
          <div className="mt-3 flex flex-wrap gap-3 text-xs font-semibold text-[#237B14]">
            <Link href="/dashboard/settings/profile" className="hover:underline">
              Account Profile
            </Link>
            <Link href="/dashboard/settings" className="hover:underline">
              Business Settings
            </Link>
          </div>
        </section>
      </div>

      <SupportCenterClient
        tenantId={tenant?.id ?? null}
        storeName={tenant?.store_name ?? tenant?.business_name ?? null}
        email={context.email}
      />
    </div>
  );
}
