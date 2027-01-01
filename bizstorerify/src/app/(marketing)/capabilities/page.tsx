import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Box,
  CreditCard,
  Globe,
  Palette,
  ShieldCheck,
  Store,
  TrendingUp,
  Users,
} from "lucide-react";
import { MarketingFooter } from "@/components/layouts/marketing-footer";
import { MarketingHeader } from "@/components/layouts/marketing-header";
import {
  PREMADE_THEME_COUNT,
  STOREFRONT_INDUSTRIES,
} from "@/config/storefront-theme-catalog";

export const metadata: Metadata = {
  title: "Capabilities — Bizstorerify",
  description:
    "Explore how Bizstorerify helps you sell online, manage inventory and orders, accept direct payments, and grow your business from one workspace.",
};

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

const DETAILED_CAPABILITIES = [
  {
    number: "01",
    icon: Palette,
    title: "Storefront Builder & Themes",
    description: `Choose from ${PREMADE_THEME_COUNT}+ premade storefront designs across ${STOREFRONT_INDUSTRIES.length} business types. Customize colors, typography, card corners, hero messaging, and announcements live before publishing.`,
  },
  {
    number: "02",
    icon: Box,
    title: "Catalog, Variants & Inventory",
    description:
      "List physical goods or private digital downloads with sizes, colors, SKUs, low-stock alerts, and automatic quantity updates when orders clear.",
  },
  {
    number: "03",
    icon: CreditCard,
    title: "Direct Checkout & Orders",
    description:
      "Connect your own Paystack account so customer payments settle directly to your business. Track fulfillment statuses, shipping fees, and receipts cleanly.",
  },
  {
    number: "04",
    icon: BarChart3,
    title: "Revenue & Customer Insights",
    description:
      "See daily sales, top-selling products, average order value, repeat buyers, and clear date-range comparisons without exporting spreadsheets.",
  },
  {
    number: "05",
    icon: Globe,
    title: "Custom Domains & Subdomains",
    description:
      "Launch immediately on your free Bizstorerify subdomain and attach your own custom domain with automatic verification whenever you are ready.",
  },
  {
    number: "06",
    icon: Users,
    title: "Team Roles & Store Isolation",
    description:
      "Invite staff accounts with scoped permissions so every teammate sees only what they need. Each merchant store stays strictly isolated from every other account.",
  },
];

export default function CapabilitiesPage() {
  return (
    <div className="min-h-screen bg-[#F6F8F5] text-[#072415]">
      <MarketingHeader />

      <main>
        {/* Page Hero */}
        <section className="relative overflow-hidden bg-[#031B0E] py-16 text-white md:py-22">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse 55% 60% at 85% 30%, rgba(84,199,32,0.28), transparent 68%), linear-gradient(125deg, #02140A 0%, #052814 55%, #041D0F 100%)",
            }}
          />
          <div className="relative mx-auto max-w-6xl px-6">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B8F22C]">
              Platform Capabilities
            </p>
            <h1 className="mt-4 max-w-2xl font-display text-[clamp(2.2rem,4.4vw,3.6rem)] font-extrabold leading-[1.05] tracking-[-0.03em] text-white">
              One platform. Three powerful capabilities.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#C9DACF] md:text-[17px]">
              Sell, manage, and grow your business with everything you need in
              one clean workspace — built for modern independent merchants.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                href="/register"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#B8F22C] px-7 text-sm font-bold text-[#031B0E] transition-colors hover:bg-[#A7E31B] whitespace-nowrap"
              >
                <span>Start your free store</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/pricing"
                className="inline-flex h-12 items-center justify-center rounded-full border border-white/25 bg-white/5 px-6 text-sm font-semibold text-white transition-colors hover:border-[#B8F22C] hover:text-[#B8F22C] whitespace-nowrap"
              >
                View pricing
              </Link>
            </div>
          </div>
        </section>

        {/* Three Core Pillars */}
        <section className="bg-[#F6F8F5] py-20">
          <div className="mx-auto grid max-w-6xl items-start gap-10 px-6 lg:grid-cols-[0.82fr_1.18fr] lg:gap-12">
            <div>
              <div className="mb-4 h-1 w-10 rounded-full bg-[#7CCF1B]" aria-hidden="true" />
              <h2 className="font-display text-[clamp(1.85rem,3vw,2.5rem)] font-bold leading-[1.08] tracking-[-0.025em] text-[#072415]">
                Built around how you actually run a store
              </h2>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#466152] md:text-base">
                Every workflow is connected — when an order lands, inventory,
                receipts, and revenue charts stay automatically in sync.
              </p>
              <Link
                href="/#hub"
                className="mt-6 inline-flex h-10 items-center gap-2 rounded-full border border-[#BFCFC0] bg-white px-5 text-sm font-semibold text-[#072415] transition-colors hover:border-[#072415] whitespace-nowrap"
              >
                <span>Preview the dashboard</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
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

        {/* Detailed Breakdown */}
        <section className="border-t border-[#E2EAE1] bg-white py-20">
          <div className="mx-auto max-w-6xl px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-[clamp(1.85rem,3vw,2.5rem)] font-bold tracking-[-0.025em] text-[#072415]">
                Everything included under one roof
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#486254] md:text-base">
                Skip stitching together separate plugins and apps. Each tool
                shares your single product catalog and customer directory.
              </p>
            </div>

            <div className="mt-12 grid gap-x-10 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
              {DETAILED_CAPABILITIES.map((cap) => {
                const Icon = cap.icon;
                return (
                  <div
                    key={cap.number}
                    className="border-t border-[#DCE6DA] pt-6"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF5EC] text-[#175B23]">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="font-mono text-xs font-semibold tabular-nums text-[#6B8576]">
                        {cap.number}
                      </span>
                    </div>
                    <h3 className="mt-4 font-display text-lg font-bold text-[#072415]">
                      {cap.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#4A6556]">
                      {cap.description}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="mt-16 flex flex-col items-start justify-between gap-6 rounded-3xl bg-[#042010] p-8 text-white sm:flex-row sm:items-center md:p-10">
              <div className="max-w-xl">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#B8F22C]">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Direct merchant ownership</span>
                </span>
                <h3 className="mt-3 font-display text-2xl font-bold tracking-[-0.02em] text-white">
                  Ready to launch with your own storefront?
                </h3>
                <p className="mt-2 text-sm text-[#C4D7CB]">
                  Set up your store in minutes on a free plan and upgrade only
                  when your catalog or team grows.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-3">
                <Link
                  href="/industries"
                  className="inline-flex h-11 items-center justify-center rounded-full border border-white/25 px-5 text-sm font-semibold text-white transition-colors hover:border-[#B8F22C] hover:text-[#B8F22C] whitespace-nowrap"
                >
                  Explore industries
                </Link>
                <Link
                  href="/register"
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#B8F22C] px-6 text-sm font-bold text-[#031B0E] transition-colors hover:bg-[#A7E31B] whitespace-nowrap"
                >
                  <span>Get started free</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
