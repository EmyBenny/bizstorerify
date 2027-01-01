import Link from "next/link";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { ProfileForm } from "@/app/dashboard/settings/profile/profile-form";

export default async function ProfileSettingsPage() {
  const context = await requireAuthenticatedUser();

  return (
    <div className="max-w-xl space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#072415]">
            Account profile
          </h1>
          <p className="mt-1 text-sm text-[#4D695A]">
            Update the personal profile associated with your Bizstorerify login.
          </p>
        </div>
        <Link
          href="/dashboard/settings"
          className="text-xs font-semibold text-[#237B14] hover:underline whitespace-nowrap"
        >
          Business Settings →
        </Link>
      </div>

      <div className="rounded-xl border border-[#DCE6DA] bg-white p-6">
        <ProfileForm
          email={context.email}
          initialFullName={context.profile?.full_name ?? ""}
          initialPhone={context.profile?.phone ?? ""}
          initialLocale={context.profile?.preferred_locale ?? "en-NG"}
        />
      </div>
    </div>
  );
}
