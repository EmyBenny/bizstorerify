import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Globe, ShieldCheck, Zap } from "lucide-react";
import { BizstorerifyLogo } from "@/components/brand/bizstorerify-logo";
import { Alert } from "@/components/ui/alert";
import { isSupabaseConfigured } from "@/config/env";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const configured = isSupabaseConfigured();

  return (
    <div className="grid min-h-screen bg-[#F6F8F5] text-[#072415] lg:grid-cols-[1.02fr_0.98fr]">
      {/* Desktop Left Panel — Deep Forest Emerald matching Home Hero */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#031B0E] p-10 text-white lg:flex xl:p-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 65% 55% at 85% 22%, rgba(84,199,32,0.30), transparent 65%), radial-gradient(ellipse 50% 45% at 15% 88%, rgba(28,118,48,0.28), transparent 70%), linear-gradient(145deg, #02140A 0%, #052814 55%, #031A0D 100%)",
          }}
        />

        <div className="relative z-10 flex items-center justify-between">
          <Link
            href="/"
            className="rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#B8F22C]"
          >
            <BizstorerifyLogo tone="dark" />
          </Link>
        </div>

        <div className="relative z-10 my-10 max-w-lg">
          <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#B8F22C]">
            <Zap className="h-3.5 w-3.5 shrink-0" />
            <span>The commerce operating system</span>
          </p>
          <h2 className="mt-4 font-display text-[clamp(2rem,3vw,2.75rem)] font-extrabold leading-[1.06] tracking-[-0.03em] text-white">
            Your business,{" "}
            <span className="text-[#B8F22C]">beautifully</span> managed.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-[#C6D9CD]">
            Launch an independent online store, manage products and orders, verify
            custom domains, and track real revenue in one isolated workspace.
          </p>

          {/* Editorial Storefront Preview Card */}
          <div className="relative mt-8 h-60 w-full overflow-hidden rounded-3xl border border-white/12 shadow-[0_28px_60px_-20px_rgba(0,0,0,0.75)]">
            <Image
              src="/images/storefront-hero.jpg"
              alt="Bizstorerify merchant storefront editorial visual"
              fill
              priority
              sizes="(min-width: 1024px) 480px, 100vw"
              className="object-cover object-top"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#031B0E]/90 via-[#031B0E]/35 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6">
              <p className="font-display text-lg font-bold text-white">
                One platform. Complete control.
              </p>
              <p className="mt-1 text-xs text-[#D1E3D7]">
                Sell physical &amp; digital products with direct merchant-owned payouts.
              </p>
            </div>
          </div>

          <div className="mt-7 grid grid-cols-3 gap-4 border-t border-white/12 pt-6 text-xs font-medium text-[#D5E4DA]">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#B8F22C]" />
              <span>RLS isolated</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <Zap className="h-4 w-4 shrink-0 text-[#B8F22C]" />
              <span>Direct payouts</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <Globe className="h-4 w-4 shrink-0 text-[#B8F22C]" />
              <span>Custom domains</span>
            </span>
          </div>
        </div>

        <p className="relative z-10 text-xs text-[#89A795]">
          Bizstorerify · Operated by Benny Digital Access
        </p>
      </aside>

      {/* Right Auth Column */}
      <div className="flex min-h-screen flex-col">
        {/* Top bar (dark emerald on mobile matching home header; subtle light on desktop) */}
        <header className="border-b border-white/10 bg-[#031B0E] lg:border-[#E1EAE0] lg:bg-[#F6F8F5]">
          <div className="mx-auto flex h-16 w-full max-w-xl items-center justify-between px-6 lg:max-w-none lg:px-10">
            <Link href="/" className="lg:hidden">
              <BizstorerifyLogo tone="dark" size="sm" />
            </Link>
            <div className="hidden lg:block" />
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/25 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:border-[#B8F22C] hover:text-[#B8F22C] whitespace-nowrap lg:border-[#CBD8CA] lg:bg-white lg:text-[#072415] lg:hover:border-[#072415] lg:hover:text-[#072415]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to home</span>
            </Link>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center px-6 py-10 sm:py-12">
          {!configured ? (
            <Alert tone="info" className="mb-5 rounded-2xl border-[#C5DEC4] bg-[#ECF5EB] text-[#174A1C]">
              <p>
                <strong className="font-semibold">AI Studio Preview Mode:</strong>{" "}
                Live login is paused here until Supabase public keys are configured, or you can preview every screen immediately with sample data:
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  href="/preview"
                  className="inline-flex h-8 items-center rounded-full bg-[#062B16] px-4 text-xs font-bold text-[#B8F22C] transition-colors hover:bg-[#0B3E21]"
                >
                  Open Merchant Preview
                </Link>
                <Link
                  href="/superadminportal"
                  className="inline-flex h-8 items-center rounded-full border border-[#237B14]/35 bg-white px-4 text-xs font-semibold text-[#062B16] transition-colors hover:border-[#062B16]"
                >
                  Super Admin Portal
                </Link>
              </div>
            </Alert>
          ) : null}

          <div className="rounded-3xl border border-[#DCE6DA] bg-white p-7 shadow-[0_18px_48px_-24px_rgba(6,43,22,0.16)] sm:p-9">
            {children}
          </div>

          <p className="mt-6 text-center text-xs text-[#5A7566] lg:hidden">
            Bizstorerify · Operated by Benny Digital Access
          </p>
        </main>
      </div>
    </div>
  );
}
