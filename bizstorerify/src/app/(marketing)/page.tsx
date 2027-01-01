import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Globe,
  Play,
  Rocket,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { MarketingFooter } from "@/components/layouts/marketing-footer";
import { MarketingHeader } from "@/components/layouts/marketing-header";
import {
  HeroDeviceShowcase,
  InteractiveBusinessHub,
} from "@/components/marketing/home-interactive";
import { isSupabaseConfigured } from "@/config/env";

export default function MarketingHomePage() {
  const showPreviewLinks = !isSupabaseConfigured();

  return (
    <div className="min-h-screen bg-[#031B0E] text-[#072415]">
      {showPreviewLinks ? (
        <div className="border-b border-[#B8F22C]/30 bg-[#062B16] px-4 py-2 text-xs text-[#E8F4EC]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
            <span>
              <strong className="font-semibold text-[#B8F22C]">AI Studio Preview:</strong>{" "}
              Inspect every screen right here before pushing to GitHub.
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/preview"
                className="inline-flex h-7 items-center rounded-full bg-[#B8F22C] px-3.5 text-[11px] font-bold text-[#031B0E] transition-colors hover:bg-[#A7E31B]"
              >
                Merchant Preview
              </Link>
              <Link
                href="/superadminportal"
                className="inline-flex h-7 items-center rounded-full border border-white/25 bg-white/10 px-3.5 text-[11px] font-semibold text-white transition-colors hover:border-[#B8F22C] hover:text-[#B8F22C]"
              >
                Super Admin Portal
              </Link>
            </div>
          </div>
        </div>
      ) : null}
      <MarketingHeader />

      <main>
        {/* HERO — Deep Forest Emerald + Electric Lime */}
        <section className="relative overflow-hidden bg-[#031B0E] text-white">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse 60% 55% at 76% 42%, rgba(84,199,32,0.34), transparent 68%), radial-gradient(ellipse 45% 40% at 15% 15%, rgba(28,118,48,0.28), transparent 70%), linear-gradient(125deg, #02140A 0%, #052814 48%, #041D0F 100%)",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 bottom-0 h-56 w-[60%] rounded-tl-[120px] bg-gradient-to-tr from-[#2E8C14]/35 via-[#8AD924]/25 to-transparent blur-2xl"
          />

          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-6 pb-16 pt-12 md:pb-20 md:pt-16 lg:grid-cols-[1.02fr_1.08fr] lg:gap-10">
            <div>
              <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#B8F22C]">
                <Zap className="h-3.5 w-3.5 shrink-0" />
                <span>The commerce operating system</span>
              </p>

              <h1 className="mt-4 max-w-xl font-display text-[clamp(2.5rem,5vw,4.1rem)] font-extrabold leading-[1.03] tracking-[-0.03em] text-white">
                Your business,{" "}
                <span className="text-[#B8F22C]">beautifully</span> managed.
              </h1>

              <p className="mt-5 max-w-lg text-base leading-relaxed text-[#C9DACF] md:text-[17px]">
                Create your online store, manage products and inventory, accept
                direct payments, understand your customers, and grow your brand
                — all in one platform by Benny Digital Access.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                <Link
                  href="/register"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#B8F22C] px-7 text-sm font-bold text-[#031B0E] transition-colors hover:bg-[#A7E31B] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8F22C]"
                >
                  <span>Start your free store</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/capabilities"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-white/25 bg-white/5 px-6 text-sm font-semibold text-white transition-colors hover:border-[#B8F22C] hover:text-[#B8F22C] whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Explore the platform</span>
                </Link>
              </div>

              <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-3 border-t border-white/12 pt-6 text-xs font-medium text-[#D5E4DA]">
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#B8F22C]" />
                  <span>Secure &amp; isolated</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <Zap className="h-4 w-4 text-[#B8F22C]" />
                  <span>Built for growth</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <Globe className="h-4 w-4 text-[#B8F22C]" />
                  <span>Custom domain ready</span>
                </span>
              </div>
            </div>

            <HeroDeviceShowcase />
          </div>
        </section>

        {/* COMPLETE BUSINESS HUB / DASHBOARD — Remains on Home */}
        <InteractiveBusinessHub />

        {/* FINAL LAUNCH BANNER — Forest Emerald + Generated Rocket */}
        <section className="relative overflow-hidden border-t border-white/10 bg-[#031B0E] text-white">
          <div className="relative mx-auto grid max-w-6xl items-center gap-8 px-6 py-16 md:py-20 lg:grid-cols-[1.05fr_0.95fr]">
            <div className="relative z-10">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#B8F22C]/15 text-[#B8F22C]">
                <Rocket className="h-5 w-5" />
              </span>
              <h2 className="mt-5 max-w-lg font-display text-[clamp(2rem,3.6vw,3.1rem)] font-extrabold leading-[1.06] tracking-[-0.025em] text-white">
                Your next chapter in business starts here.
              </h2>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-[#C6D9CD] md:text-base">
                Build your store, keep full control of your brand and revenue,
                and grow with Bizstorerify.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  href="/register"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#B8F22C] px-7 text-sm font-bold text-[#031B0E] transition-colors hover:bg-[#A7E31B] whitespace-nowrap"
                >
                  <span>Create your free store</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex h-12 items-center justify-center rounded-full border border-white/25 px-6 text-sm font-semibold text-white transition-colors hover:border-[#B8F22C] hover:text-[#B8F22C] whitespace-nowrap"
                >
                  Sign in
                </Link>
              </div>
            </div>

            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-3xl lg:aspect-[16/10]">
              <Image
                src="/images/launch-rocket.jpg"
                alt="Bizstorerify rocket launching upward"
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover object-right"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[#031B0E] to-transparent"
              />
            </div>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
