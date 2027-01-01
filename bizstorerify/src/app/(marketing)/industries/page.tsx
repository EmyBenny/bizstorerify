import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Palette } from "lucide-react";
import { MarketingFooter } from "@/components/layouts/marketing-footer";
import { MarketingHeader } from "@/components/layouts/marketing-header";
import { IndustriesCarousel } from "@/components/marketing/home-interactive";
import {
  PREMADE_STOREFRONT_THEMES,
  PREMADE_THEME_COUNT,
  STOREFRONT_INDUSTRIES,
} from "@/config/storefront-theme-catalog";

export const metadata: Metadata = {
  title: "Industries — Bizstorerify",
  description: `Discover how Bizstorerify adapts to ${STOREFRONT_INDUSTRIES.length} business types with ${PREMADE_THEME_COUNT}+ premade storefront themes ready to customize.`,
};

export default function IndustriesPage() {
  const industryCounts = STOREFRONT_INDUSTRIES.map((industry) => {
    const themes = PREMADE_STOREFRONT_THEMES.filter((t) => t.industry === industry);
    return {
      name: industry,
      count: themes.length,
      sampleColors: themes.slice(0, 3).map((t) => t.colors.primary),
    };
  });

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
              Industries &amp; Storefront Themes
            </p>
            <h1 className="mt-4 max-w-2xl font-display text-[clamp(2.2rem,4.4vw,3.6rem)] font-extrabold leading-[1.05] tracking-[-0.03em] text-white">
              Built for every type of business
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#C9DACF] md:text-[17px]">
              Pick from {PREMADE_THEME_COUNT}+ premade storefront themes tailored
              to {STOREFRONT_INDUSTRIES.length} industries, then customize every
              color, font, banner, and layout to fit your brand.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                href="/register"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#B8F22C] px-7 text-sm font-bold text-[#031B0E] transition-colors hover:bg-[#A7E31B] whitespace-nowrap"
              >
                <span>Choose your theme</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/capabilities"
                className="inline-flex h-12 items-center justify-center rounded-full border border-white/25 bg-white/5 px-6 text-sm font-semibold text-white transition-colors hover:border-[#B8F22C] hover:text-[#B8F22C] whitespace-nowrap"
              >
                Explore capabilities
              </Link>
            </div>
          </div>
        </section>

        {/* Interactive Industries Carousel */}
        <IndustriesCarousel />

        {/* Full Industry Theme Directory */}
        <section className="border-t border-[#E2EAE1] bg-white py-20">
          <div className="mx-auto max-w-6xl px-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div className="max-w-xl">
                <h2 className="font-display text-[clamp(1.85rem,3vw,2.5rem)] font-bold tracking-[-0.025em] text-[#072415]">
                  {PREMADE_THEME_COUNT} premade storefront themes
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#486254] md:text-base">
                  Every business type includes multiple ready-to-launch designs.
                  Switch themes anytime without losing your products or orders.
                </p>
              </div>
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E6128] tabular-nums">
                <Palette className="h-4 w-4" />
                <span>{STOREFRONT_INDUSTRIES.length} business categories</span>
              </span>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {industryCounts.map((industry) => (
                <Link
                  key={industry.name}
                  href="/register"
                  className="group flex items-center justify-between gap-4 rounded-2xl border border-[#DFE8DF] bg-[#F9FBF8] px-5 py-4 transition-all duration-150 hover:border-[#237B14] hover:bg-white"
                >
                  <div>
                    <h3 className="font-display text-base font-bold text-[#072415] group-hover:text-[#0F4C1E]">
                      {industry.name}
                    </h3>
                    <p className="mt-0.5 text-xs tabular-nums text-[#516B5D]">
                      {industry.count} premade themes
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {industry.sampleColors.map((hex, idx) => (
                      <span
                        key={`${industry.name}-${idx}`}
                        aria-hidden="true"
                        className="h-5 w-5 rounded-full border border-black/10"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                    <ArrowRight className="ml-1.5 h-4 w-4 text-[#6B8576] transition-transform group-hover:translate-x-0.5 group-hover:text-[#072415]" />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
