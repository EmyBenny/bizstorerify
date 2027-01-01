import Link from "next/link";
import { ArrowLeft, LogOut, ShieldCheck, Store } from "lucide-react";
import { BizstorerifyLogo } from "@/components/brand/bizstorerify-logo";
import { Alert } from "@/components/ui/alert";
import { getRootDomain } from "@/config/env";
import { logoutAction } from "@/modules/auth/actions";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { OnboardingForm } from "@/app/onboarding/onboarding-form";
import { OnboardingResendBanner } from "@/app/onboarding/onboarding-resend-banner";

export const dynamic = "force-dynamic";

function resolveDisplayRootDomain(rawRoot: string): string {
  const clean = rawRoot.trim().toLowerCase().replace(/:\d+$/, "");
  if (!clean || clean === "localhost" || clean === "127.0.0.1" || clean.endsWith(".vercel.app")) {
    return "bizstorerify.com";
  }
  return clean;
}

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ verified?: string }>;
}) {
  const [context, params] = await Promise.all([requireAuthenticatedUser(), searchParams]);
  const justVerified = params.verified === "1";
  const displayRootDomain = resolveDisplayRootDomain(getRootDomain());
  const hasExistingStore = context.memberships.length > 0;

  return (
    <div className="min-h-screen bg-[#F6F8F5]">
      <header className="border-b border-[#DCE6DA] bg-white">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-4 px-5 sm:px-6">
          <div className="flex items-center gap-4 min-w-0">
            <Link href={hasExistingStore ? "/dashboard" : "/"} className="shrink-0">
              <BizstorerifyLogo tone="light" size="sm" />
            </Link>
            {hasExistingStore ? (
              <Link
                href="/dashboard"
                className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[#4D695A] hover:text-[#062B16]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to dashboard
              </Link>
            ) : null}
          </div>

          <div className="flex items-center gap-3 min-w-0">
            <span className="hidden truncate text-xs font-medium text-[#4D695A] sm:inline">
              Welcome, {context.displayName}
            </span>
            <form action={logoutAction}>
              <button
                type="submit"
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#DCE6DA] bg-white px-3 text-xs font-medium text-[#072415] transition-colors hover:bg-[#F5F9F4]"
              >
                <LogOut className="h-3.5 w-3.5 text-[#5A7566]" />
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-10 sm:px-6 sm:py-12">
        {justVerified ? (
          <Alert tone="success" className="mb-6 rounded-xl">
            Your email address is verified! Set up your business workspace below to launch your
            store.
          </Alert>
        ) : null}

        {!context.emailVerified ? <OnboardingResendBanner email={context.email} /> : null}

        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#237B14]">
              <Store className="h-3.5 w-3.5" />
              {hasExistingStore ? "Create another store" : "Merchant store setup"}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#072415] sm:text-3xl">
              Set up your business and store
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#4D695A]">
              Claim your free Bizstorerify subdomain, choose your store currency, and activate your
              Free plan. You can customize your theme, upload your logo, and add products right
              after.
            </p>
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-[#DCE6DA] bg-white p-6 shadow-xs sm:p-8">
          <OnboardingForm
            rootDomain={displayRootDomain}
            defaultEmail={context.email}
            emailVerified={context.emailVerified}
          />
        </div>

        <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-[#5A7566]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#237B14]" />
          Your store runs in an isolated workspace. Connect a custom domain anytime from Settings.
        </p>
      </main>
    </div>
  );
}
