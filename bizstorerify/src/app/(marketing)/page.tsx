import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Box,
  Globe,
  Play,
  Rocket,
  ShieldCheck,
  Store,
  TrendingUp,
  Zap,
} from "lucide-react";
import { BizstorerifyLogo } from "@/components/brand/bizstorerify-logo";
import { MarketingHeader } from "@/components/layouts/marketing-header";
import {
  HeroDeviceShowcase,
  IndustriesCarousel,
  InteractiveBusinessHub,
} from "@/components/marketing/home-interactive";
import { isSupabaseConfigured } from "@/config/env";
import { PLAN_CATALOG } from "@/config/plans";
import { formatMoney } from "@/lib/money";

const THREE_CAPABILITIES = [
  {
    icon: Store,
    title: "Sell",
    description:
      "Create a sharp online store for physical or digital products with direct merchant-owned Paystack checkout.",
  },
  {
    icon: Box,
    title: "Manage",
    description:
      "Control products, variants, inventory, orders, staff permissions, and custom domains in one workspace.",
  },
  {
    icon: TrendingUp,
    title: "Grow",
    description:
      "Track real sales trends, recover abandoned carts, run targeted campaigns, and retain repeat customers.",
  },
];

export default function MarketingHomePage() {
  const showPreviewLinks = !isSupabaseConfigured();

  return (
    <div className="min-h-screen bg-[#F6F8F5] text-[#072415]">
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
          {/* Layered diagonal emerald lighting matching reference mood */}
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
                <a
                  href="#capabilities"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-white/25 bg-white/5 px-6 text-sm font-semibold text-white transition-colors hover:border-[#B8F22C] hover:text-[#B8F22C] whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Explore the platform</span>
                </a>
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

        {/* CAPABILITIES — Crisp Light Band (Sell · Manage · Grow) */}
        <section id="capabilities" className="bg-[#F6F8F5] py-20">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-6 lg:grid-cols-[0.82fr_1.18fr] lg:gap-12">
            <div>
              <div className="mb-4 h-1 w-10 rounded-full bg-[#7CCF1B]" aria-hidden="true" />
              <h2 className="font-display text-[clamp(1.9rem,3.1vw,2.6rem)] font-bold leading-[1.08] tracking-[-0.025em] text-[#072415]">
                One platform. Three powerful capabilities.
              </h2>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#466152] md:text-base">
                Sell, manage, and grow your business with everything you need in
                one clean workspace.
              </p>
              <a
                href="#hub"
                className="mt-6 inline-flex h-10 items-center gap-2 rounded-full border border-[#BFCFC0] bg-white px-5 text-sm font-semibold text-[#072415] transition-colors hover:border-[#072415] whitespace-nowrap"
              >
                <span>Learn more</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              {THREE_CAPABILITIES.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="flex flex-col rounded-2xl border border-[#E0E9DF] bg-white p-6 transition-transform duration-200 hover:-translate-y-0.5"
                  >
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#B8F22C] text-[#031B0E]">
                      <Icon className="h-5 w-5" />
                    </span>
                    <h3 className="mt-5 font-display text-xl font-bold text-[#072415]">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#4A6556]">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* COMPLETE BUSINESS HUB — Interactive Dark Emerald Band */}
        <InteractiveBusinessHub />

        {/* INDUSTRIES — Scrollable Interactive Carousel */}
        <IndustriesCarousel />

        {/* PRICING — Clean Subscription Tiers using real PLAN_CATALOG */}
        <section id="plans" className="border-t border-[#E2EAE1] bg-white py-20">
          <div className="mx-auto max-w-6xl px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-[clamp(1.85rem,3vw,2.6rem)] font-bold tracking-[-0.025em] text-[#072415]">
                Simple, transparent pricing
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#486254] md:text-base">
                Start free with your Bizstorerify subdomain. Upgrade when you
                add team members, larger catalogs, or custom domains.
              </p>
            </div>

            <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
              {PLAN_CATALOG.map((plan) => {
                const isFeatured = plan.code === "growth";
                return (
                  <div
                    key={plan.code}
                    className={`flex flex-col rounded-2xl border p-6 transition-transform duration-150 hover:-translate-y-0.5 ${
                      isFeatured
                        ? "border-[#062B16] bg-[#042010] text-white"
                        : "border-[#DFE8DF] bg-[#F9FBF8] text-[#072415]"
                    }`}
                  >
                    <h3
                      className={`font-display text-base font-bold ${
                        isFeatured ? "text-[#B8F22C]" : "text-[#072415]"
                      }`}
                    >
                      {plan.name}
                    </h3>
                    <p
                      className={`mt-1.5 text-xs leading-relaxed ${
                        isFeatured ? "text-[#C5D8CB]" : "text-[#516B5D]"
                      }`}
                    >
                      {plan.audience}
                    </p>

                    <p className="mt-5 font-mono text-2xl font-bold tabular-nums">
                      {plan.monthlyPriceMinor === 0n
                        ? "Free"
                        : formatMoney({
                            amountMinor: plan.monthlyPriceMinor,
                            currency: plan.currency,
                          })}
                    </p>
                    <p
                      className={`mt-1 text-xs ${
                        isFeatured ? "text-[#9AB5A4]" : "text-[#5A7566]"
                      }`}
                    >
                      {plan.monthlyPriceMinor === 0n ? "No monthly fee" : "per month"}
                    </p>

                    <ul
                      className={`mt-6 flex-1 space-y-2 border-t pt-5 text-xs tabular-nums ${
                        isFeatured
                          ? "border-white/15 text-[#DCEAE0]"
                          : "border-[#E1EAE0] text-[#355242]"
                      }`}
                    >
                      <li>Up to {plan.limits.maxProducts.toLocaleString()} products</li>
                      <li>
                        {plan.limits.maxStaff}{" "}
                        {plan.limits.maxStaff === 1 ? "staff account" : "staff accounts"}
                      </li>
                      <li>
                        {plan.limits.customDomains === 0
                          ? "Bizstorerify subdomain only"
                          : `${plan.limits.customDomains} custom ${plan.limits.customDomains === 1 ? "domain" : "domains"}`}
                      </li>
                      <li>{plan.limits.storageMb.toLocaleString()} MB media storage</li>
                    </ul>

                    <Link
                      href="/register"
                      className={`mt-6 inline-flex h-10 items-center justify-center rounded-full px-4 text-sm font-bold transition-colors whitespace-nowrap ${
                        isFeatured
                          ? "bg-[#B8F22C] text-[#031B0E] hover:bg-[#A7E31B]"
                          : "border border-[#C9D8C8] bg-white text-[#072415] hover:border-[#072415]"
                      }`}
                    >
                      Get started
                    </Link>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* FINAL LAUNCH BANNER — Forest Emerald + Generated Rocket */}
        <section className="relative overflow-hidden bg-[#031B0E] text-white">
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

      {/* QUIET FOOTER */}
      <footer className="border-t border-white/10 bg-[#02140A] py-10 text-[#9FB8A8]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-6 text-sm sm:flex-row sm:items-center">
          <div className="flex flex-col gap-1.5">
            <BizstorerifyLogo tone="dark" size="sm" />
            <p className="text-xs text-[#7E9C89]">
              Operated by Benny Digital Access
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs font-medium">
            <Link href="/#capabilities" className="transition-colors hover:text-[#B8F22C]">
              Capabilities
            </Link>
            <Link href="/#plans" className="transition-colors hover:text-[#B8F22C]">
              Pricing
            </Link>
            <Link href="/login" className="transition-colors hover:text-[#B8F22C]">
              Sign in
            </Link>
            <Link href="/register" className="transition-colors hover:text-[#B8F22C]">
              Create account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
