"use client";

import Link from "next/link";
import { ArrowRight, Calendar, MapPin, ShieldCheck, Star, Truck } from "lucide-react";
import { getPublicLogoUrl } from "@/config/business";
import { type StorefrontThemeKey } from "@/config/storefront-themes";
import {
  getButtonRadiusClass,
  getCardRadiusClass,
} from "@/config/storefront-theme-catalog";
import {
  buildStorefrontHref,
  StorefrontShell,
} from "@/components/storefront/storefront-shell";
import { StorefrontProductGrid } from "@/components/storefront/storefront-product-grid";
import type { BusinessAddress } from "@/types/database";
import type {
  PublicStorefrontCategory,
  PublicStorefrontProduct,
  StorefrontDocument,
} from "@/types/storefront";

export interface ThemeRendererProps {
  basePath: string;
  previewToken?: string | null;
  storeName: string;
  businessName: string;
  logoPath?: string | null;
  supportEmail?: string | null;
  contactPhone?: string | null;
  address?: BusinessAddress | null;
  themeKey: StorefrontThemeKey;
  doc: StorefrontDocument;
  categories: PublicStorefrontCategory[];
  products: PublicStorefrontProduct[];
  isPreview?: boolean;
  isBuilderPreview?: boolean;
}

export function ThemeRenderer(props: ThemeRendererProps) {
  const { basePath, previewToken, themeKey, doc, categories, products, isBuilderPreview } = props;
  const heroImageUrl = doc.hero.imagePath ? getPublicLogoUrl(doc.hero.imagePath) : null;
  const ctaHref = buildStorefrontHref(basePath, doc.hero.ctaHref || "/shop", previewToken);
  const shopHref = buildStorefrontHref(basePath, "/shop", previewToken);
  const featured = products.filter((p) => p.is_featured);
  const showcaseProducts = featured.length > 0 ? featured : products.slice(0, 8);

  const primary = doc.colors.primary;
  const secondary = doc.colors.secondary;
  const accent = doc.colors.accent ?? secondary;
  const surface = doc.colors.surface ?? "#FFFFFF";
  const cardRadiusClass = getCardRadiusClass(doc.cardRadius);
  const buttonRadiusClass = getButtonRadiusClass(doc.buttonStyle);

  const archetype =
    doc.archetype ??
    (themeKey === "fashion-boutique"
      ? "editorial-fashion"
      : themeKey === "electronics-store"
        ? "split-sneakers"
        : themeKey === "beauty-cosmetics"
          ? "luxury-jewelry"
          : themeKey === "grocery-food"
            ? "grocery-market"
            : themeKey === "general-retail"
              ? "department-retail"
              : "plant-catalog");

  const preventInBuilder = (e: React.MouseEvent) => {
    if (isBuilderPreview) e.preventDefault();
  };

  const sharedGridProps = {
    basePath,
    previewToken,
    products: showcaseProducts,
    primaryColor: primary,
    accentColor: accent,
    surfaceColor: surface,
    cardRadiusClass,
    buttonRadiusClass,
    isBuilderPreview,
  };

  const renderCategoryStrip = (limit = 8, style: "button" | "circle" | "underline" = "button") => {
    if (!doc.sections.showCategories || categories.length === 0) return null;
    if (style === "circle") {
      return (
        <section className="mx-auto max-w-6xl px-5 py-8 sm:px-6">
          <div className="flex flex-wrap justify-center gap-6 sm:justify-start">
            {categories.slice(0, limit).map((cat) => {
              const img = cat.image_path ? getPublicLogoUrl(cat.image_path) : null;
              return (
                <Link
                  key={cat.slug}
                  href={buildStorefrontHref(basePath, `/categories/${cat.slug}`, previewToken)}
                  onClick={preventInBuilder}
                  className="group flex flex-col items-center gap-2 text-center"
                >
                  <div
                    className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-black/10 text-sm font-semibold transition-transform group-hover:-translate-y-0.5"
                    style={{ backgroundColor: surface }}
                  >
                    {img ? (
                      <img src={img} alt={cat.name} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                    ) : (
                      <span style={{ color: primary }}>{cat.name.slice(0, 1).toUpperCase()}</span>
                    )}
                  </div>
                  <span className="text-xs font-medium">{cat.name}</span>
                </Link>
              );
            })}
          </div>
        </section>
      );
    }

    if (style === "underline") {
      return (
        <section className="mx-auto max-w-6xl border-t border-black/10 px-5 py-8 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-sm font-medium opacity-75">Collections</h2>
            <div className="flex flex-wrap gap-6 text-xs font-medium">
              {categories.slice(0, limit).map((cat) => (
                <Link
                  key={cat.slug}
                  href={buildStorefrontHref(basePath, `/categories/${cat.slug}`, previewToken)}
                  onClick={preventInBuilder}
                  className="border-b border-transparent pb-0.5 transition-colors hover:border-current"
                >
                  {cat.name}
                </Link>
              ))}
            </div>
          </div>
        </section>
      );
    }

    return (
      <section className="mx-auto max-w-6xl px-5 pt-8 sm:px-6">
        <div className="flex flex-wrap gap-2">
          {categories.slice(0, limit).map((cat) => (
            <Link
              key={cat.slug}
              href={buildStorefrontHref(basePath, `/categories/${cat.slug}`, previewToken)}
              onClick={preventInBuilder}
              className={`border border-black/10 px-3.5 py-2 text-xs font-medium transition-colors hover:border-black/30 ${buttonRadiusClass}`}
              style={{ backgroundColor: surface }}
            >
              {cat.name}
            </Link>
          ))}
        </div>
      </section>
    );
  };

  const renderAboutBlock = (centered = false) => {
    if (!doc.sections.showAbout) return null;
    return (
      <section className="mx-auto max-w-6xl px-5 py-12 sm:px-6">
        <div
          className={`border border-black/10 p-8 sm:p-10 ${cardRadiusClass} ${centered ? "text-center" : ""}`}
          style={{ backgroundColor: surface }}
        >
          <h2 className="text-xl font-semibold tracking-tight">{doc.about.heading}</h2>
          <p className={`mt-3 text-sm leading-relaxed opacity-75 ${centered ? "mx-auto max-w-2xl" : "max-w-3xl"}`}>
            {doc.about.body}
          </p>
        </div>
      </section>
    );
  };

  const renderHeroMedia = (aspectClass: string, placeholderText: string, extraClass = "") => (
    <div className={`${aspectClass} w-full overflow-hidden ${extraClass}`} style={{ backgroundColor: `${secondary}1A` }}>
      {heroImageUrl ? (
        <img
          src={heroImageUrl}
          alt={doc.hero.heading}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-end p-6">
          <p className="text-xs opacity-60">{placeholderText}</p>
        </div>
      )}
    </div>
  );

  /* ── 1. SERVICE BOOKING / CLEANING PASTEL (Smart Home Lime & Tidy references) ── */
  if (archetype === "service-booking" || archetype === "cleaning-pastel") {
    return (
      <StorefrontShell {...props}>
        {doc.sections.showHero ? (
          <section className="mx-auto max-w-6xl px-5 pt-8 sm:px-6">
            <div
              className={`grid grid-cols-1 items-center gap-8 overflow-hidden p-8 sm:p-12 lg:grid-cols-12 ${cardRadiusClass}`}
              style={{
                backgroundColor:
                  archetype === "cleaning-pastel" ? `${accent}55` : `${accent}35`,
              }}
            >
              <div className="lg:col-span-7">
                {doc.hero.eyebrow ? (
                  <p className="text-xs font-medium opacity-75">{doc.hero.eyebrow}</p>
                ) : null}
                <h1 className="mt-2 max-w-xl text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
                  {doc.hero.heading}
                </h1>
                <p className="mt-3 max-w-lg text-sm leading-relaxed opacity-80 sm:text-base">
                  {doc.hero.subheading}
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Link
                    href={ctaHref}
                    onClick={preventInBuilder}
                    className={`inline-flex items-center gap-3 px-6 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90 ${buttonRadiusClass}`}
                    style={{ backgroundColor: primary }}
                  >
                    {doc.hero.ctaLabel || "Book now"}
                    <span
                      className="flex h-6 w-6 items-center justify-center rounded-full"
                      style={{ backgroundColor: accent, color: primary }}
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </Link>
                </div>
              </div>
              <div className="lg:col-span-5">
                {renderHeroMedia("aspect-[4/3]", "Add a hero service banner photo", cardRadiusClass)}
              </div>
            </div>
          </section>
        ) : null}

        {renderCategoryStrip(8, "button")}

        {doc.sections.showFeaturedProducts ? (
          <section className="mx-auto max-w-6xl px-5 py-12 sm:px-6">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-semibold tracking-tight">Popular Offerings</h2>
              <Link href={shopHref} onClick={preventInBuilder} className="text-xs font-medium underline underline-offset-4">
                See all
              </Link>
            </div>
            <StorefrontProductGrid {...sharedGridProps} variant="minimal" />
          </section>
        ) : null}

        {renderAboutBlock(false)}
      </StorefrontShell>
    );
  }

  /* ── 2. FINTECH / CREATOR VIOLET ("My Bank" & "CREOVA" gradient card references) ── */
  if (archetype === "fintech-clean" || archetype === "creator-violet") {
    return (
      <StorefrontShell {...props}>
        {doc.sections.showHero ? (
          <section className="mx-auto max-w-6xl px-5 pt-8 sm:px-6">
            <div
              className={`grid grid-cols-1 items-center gap-8 p-8 text-white sm:p-12 lg:grid-cols-12 ${cardRadiusClass}`}
              style={{
                background: `linear-gradient(135deg, ${primary} 0%, ${secondary} 100%)`,
              }}
            >
              <div className="lg:col-span-7">
                {doc.hero.eyebrow ? (
                  <p className="text-xs font-medium text-white/80">{doc.hero.eyebrow}</p>
                ) : null}
                <h1 className="mt-2 max-w-xl text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
                  {doc.hero.heading}
                </h1>
                <p className="mt-4 max-w-lg text-sm leading-relaxed text-white/85 sm:text-base">
                  {doc.hero.subheading}
                </p>
                <Link
                  href={ctaHref}
                  onClick={preventInBuilder}
                  className={`mt-7 inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold transition-opacity hover:opacity-90 ${buttonRadiusClass}`}
                  style={{ backgroundColor: "#FFFFFF", color: primary }}
                >
                  {doc.hero.ctaLabel || "Explore catalog"}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
              <div className="lg:col-span-5">
                {heroImageUrl ? (
                  <div className={`aspect-[4/3] overflow-hidden border border-white/15 ${cardRadiusClass}`}>
                    <img src={heroImageUrl} alt={doc.hero.heading} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                  </div>
                ) : (
                  <div className={`grid grid-cols-2 gap-3 ${cardRadiusClass}`}>
                    {[
                      { label: "Fast Delivery", value: "Instant" },
                      { label: "Verified Catalog", value: "100%" },
                      { label: "Secure Checkout", value: "Protected" },
                      { label: "Direct Support", value: "24/7" },
                    ].map((stat) => (
                      <div key={stat.label} className={`border border-white/15 bg-white/10 p-4 ${cardRadiusClass}`}>
                        <p className="text-lg font-semibold tabular-nums">{stat.value}</p>
                        <p className="mt-0.5 text-xs text-white/75">{stat.label}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        ) : null}

        {renderCategoryStrip(8, "button")}

        {doc.sections.showFeaturedProducts ? (
          <section className="mx-auto max-w-6xl px-5 py-12 sm:px-6">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-semibold tracking-tight">Featured Releases</h2>
              <Link href={shopHref} onClick={preventInBuilder} className="text-xs font-medium underline underline-offset-4">
                View all
              </Link>
            </div>
            <StorefrontProductGrid {...sharedGridProps} variant="tech" />
          </section>
        ) : null}

        {renderAboutBlock(false)}
      </StorefrontShell>
    );
  }

  /* ── 3. EDITORIAL FASHION (Warm Sand/Espresso arched lookbook reference) ── */
  if (archetype === "editorial-fashion") {
    return (
      <StorefrontShell {...props}>
        {doc.sections.showHero ? (
          <section className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-5 py-12 sm:px-6 lg:grid-cols-12 lg:py-16">
            <div className="lg:col-span-6">
              {doc.hero.eyebrow ? (
                <p className="text-xs font-medium" style={{ color: secondary }}>
                  {doc.hero.eyebrow}
                </p>
              ) : null}
              <h1 className="mt-3 max-w-lg text-4xl font-normal leading-tight tracking-tight sm:text-5xl">
                {doc.hero.heading}
              </h1>
              <p className="mt-4 max-w-md text-base leading-relaxed opacity-75">
                {doc.hero.subheading}
              </p>
              <Link
                href={ctaHref}
                onClick={preventInBuilder}
                className={`mt-7 inline-flex items-center gap-2 px-7 py-3 text-sm font-medium text-white transition-opacity hover:opacity-90 ${buttonRadiusClass}`}
                style={{ backgroundColor: primary }}
              >
                {doc.hero.ctaLabel || "Explore the edit"}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="lg:col-span-6">
              <div className="mx-auto max-w-md">
                {renderHeroMedia("aspect-[4/5]", "Upload an editorial lookbook image", "rounded-t-full")}
              </div>
            </div>
          </section>
        ) : null}

        {renderCategoryStrip(6, "circle")}

        {doc.sections.showFeaturedProducts ? (
          <section className="mx-auto max-w-6xl px-5 py-10 sm:px-6">
            <div className="mb-8 flex items-end justify-between">
              <h2 className="text-2xl font-normal tracking-tight">Selected Pieces</h2>
              <Link href={shopHref} onClick={preventInBuilder} className="text-xs font-medium underline underline-offset-4">
                View all
              </Link>
            </div>
            <StorefrontProductGrid {...sharedGridProps} variant="portrait" />
          </section>
        ) : null}

        {renderAboutBlock(true)}
      </StorefrontShell>
    );
  }

  /* ── 4. LUXURY JEWELRY (Alabaster / Matte Black / Gold gallery reference) ── */
  if (archetype === "luxury-jewelry") {
    return (
      <StorefrontShell {...props}>
        {doc.sections.showHero ? (
          <section className="mx-auto max-w-5xl px-5 py-14 text-center sm:px-6 lg:py-20">
            {doc.hero.eyebrow ? (
              <p className="text-xs font-medium" style={{ color: accent }}>
                {doc.hero.eyebrow}
              </p>
            ) : null}
            <h1 className="mx-auto mt-3 max-w-2xl text-4xl font-normal leading-tight tracking-tight sm:text-5xl">
              {doc.hero.heading}
            </h1>
            <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed opacity-70 sm:text-base">
              {doc.hero.subheading}
            </p>
            <Link
              href={ctaHref}
              onClick={preventInBuilder}
              className={`mt-7 inline-flex items-center gap-2 px-7 py-3 text-sm font-medium text-white transition-opacity hover:opacity-90 ${buttonRadiusClass}`}
              style={{ backgroundColor: primary }}
            >
              {doc.hero.ctaLabel || "View collection"}
            </Link>
            {heroImageUrl ? (
              <div className={`mt-10 aspect-[16/9] w-full overflow-hidden ${cardRadiusClass}`}>
                <img src={heroImageUrl} alt={doc.hero.heading} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
              </div>
            ) : null}
          </section>
        ) : null}

        {renderCategoryStrip(6, "underline")}

        {doc.sections.showFeaturedProducts ? (
          <section className="mx-auto max-w-6xl px-5 py-10 sm:px-6">
            <div className="mb-8 flex items-end justify-between">
              <h2 className="text-2xl font-normal tracking-tight">Signature Editions</h2>
              <Link href={shopHref} onClick={preventInBuilder} className="text-xs font-medium underline underline-offset-4">
                Shop all
              </Link>
            </div>
            <StorefrontProductGrid {...sharedGridProps} variant="soft" />
          </section>
        ) : null}

        {renderAboutBlock(true)}
      </StorefrontShell>
    );
  }

  /* ── 5. CAFE MENU / FOOD DELIVERY / BOLD PRODUCT (Latte, FoodieGo, Burger references) ── */
  if (
    archetype === "cafe-menu" ||
    archetype === "food-delivery" ||
    archetype === "product-detail-bold"
  ) {
    return (
      <StorefrontShell {...props}>
        {doc.sections.showHero ? (
          <section className="mx-auto max-w-6xl px-5 pt-6 sm:px-6">
            <div
              className={`grid grid-cols-1 items-center overflow-hidden text-white md:grid-cols-12 ${cardRadiusClass}`}
              style={{ backgroundColor: primary }}
            >
              <div className="p-8 md:col-span-7 md:p-12">
                {doc.hero.eyebrow ? (
                  <p className="text-xs font-medium" style={{ color: accent }}>
                    {doc.hero.eyebrow}
                  </p>
                ) : null}
                <h1 className="mt-2 max-w-lg text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
                  {doc.hero.heading}
                </h1>
                <p className="mt-3 max-w-md text-sm text-white/85 sm:text-base">
                  {doc.hero.subheading}
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Link
                    href={ctaHref}
                    onClick={preventInBuilder}
                    className={`inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold transition-opacity hover:opacity-90 ${buttonRadiusClass}`}
                    style={{ backgroundColor: accent, color: primary }}
                  >
                    {doc.hero.ctaLabel || "Order now"}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <span className="inline-flex items-center gap-1.5 text-xs text-white/85">
                    <Star className="h-3.5 w-3.5 fill-current" style={{ color: accent }} />
                    Freshly prepared to order
                  </span>
                </div>
              </div>
              <div className="h-full min-h-[220px] md:col-span-5">
                {renderHeroMedia("h-full min-h-[220px]", "Add a menu or dish hero photo")}
              </div>
            </div>
          </section>
        ) : null}

        {renderCategoryStrip(8, "button")}

        {doc.sections.showFeaturedProducts ? (
          <section className="mx-auto max-w-6xl px-5 py-10 sm:px-6">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-semibold tracking-tight">Popular On The Menu</h2>
              <Link href={shopHref} onClick={preventInBuilder} className="text-xs font-medium underline underline-offset-4">
                Full menu
              </Link>
            </div>
            <StorefrontProductGrid {...sharedGridProps} variant="minimal" />
          </section>
        ) : null}

        {renderAboutBlock(false)}
      </StorefrontShell>
    );
  }

  /* ── 6. CLINICAL TEAL / REAL ESTATE / EVENTS (Trust & Photo-Card references) ── */
  if (
    archetype === "clinical-teal" ||
    archetype === "property-grid" ||
    archetype === "events-tickets"
  ) {
    const icon =
      archetype === "events-tickets" ? (
        <Calendar className="h-3.5 w-3.5" style={{ color: accent }} />
      ) : archetype === "property-grid" ? (
        <MapPin className="h-3.5 w-3.5" style={{ color: accent }} />
      ) : (
        <ShieldCheck className="h-3.5 w-3.5" style={{ color: accent }} />
      );
    const metaLabel =
      archetype === "events-tickets"
        ? "Verified hosts · Instant confirmation"
        : archetype === "property-grid"
          ? "Direct inspections · Verified listings"
          : "Quality verified · Discreet delivery";

    return (
      <StorefrontShell {...props}>
        {doc.sections.showHero ? (
          <section className="mx-auto max-w-6xl px-5 pt-8 sm:px-6">
            <div
              className={`grid grid-cols-1 items-center overflow-hidden text-white lg:grid-cols-12 ${cardRadiusClass}`}
              style={{ backgroundColor: primary }}
            >
              <div className="p-8 sm:p-12 lg:col-span-6">
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-white/85">
                  {icon}
                  {metaLabel}
                </p>
                <h1 className="mt-3 max-w-lg text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
                  {doc.hero.heading}
                </h1>
                <p className="mt-4 max-w-md text-sm text-white/85 sm:text-base">
                  {doc.hero.subheading}
                </p>
                <Link
                  href={ctaHref}
                  onClick={preventInBuilder}
                  className={`mt-7 inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold transition-opacity hover:opacity-90 ${buttonRadiusClass}`}
                  style={{ backgroundColor: accent, color: "#111111" }}
                >
                  {doc.hero.ctaLabel || "Explore listings"}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
              <div className="h-full min-h-[260px] lg:col-span-6">
                {renderHeroMedia("h-full min-h-[260px]", "Add a campaign feature image")}
              </div>
            </div>
          </section>
        ) : null}

        {renderCategoryStrip(8, "button")}

        {doc.sections.showFeaturedProducts ? (
          <section className="mx-auto max-w-6xl px-5 py-12 sm:px-6">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-semibold tracking-tight">
                {archetype === "events-tickets"
                  ? "Upcoming Experiences"
                  : archetype === "property-grid"
                    ? "Featured Listings"
                    : "Care Essentials"}
              </h2>
              <Link href={shopHref} onClick={preventInBuilder} className="text-xs font-medium underline underline-offset-4">
                View all
              </Link>
            </div>
            <StorefrontProductGrid {...sharedGridProps} variant="retail" />
          </section>
        ) : null}

        {renderAboutBlock(false)}
      </StorefrontShell>
    );
  }

  /* ── 7. SPLIT SNEAKERS / PLANT CATALOG / GROCERY / DEPARTMENT RETAIL ── */
  return (
    <StorefrontShell {...props}>
      {doc.sections.showHero ? (
        <section
          className={archetype === "split-sneakers" ? "text-white" : ""}
          style={archetype === "split-sneakers" ? { backgroundColor: primary } : undefined}
        >
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 px-5 py-12 sm:px-6 lg:grid-cols-12 lg:py-16">
            <div className="lg:col-span-6">
              {doc.hero.eyebrow ? (
                <p
                  className="text-xs font-medium"
                  style={{ color: archetype === "split-sneakers" ? accent : secondary }}
                >
                  {doc.hero.eyebrow}
                </p>
              ) : null}
              <h1 className="mt-2 max-w-xl text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
                {doc.hero.heading}
              </h1>
              <p className={`mt-4 max-w-lg text-sm leading-relaxed sm:text-base ${archetype === "split-sneakers" ? "text-white/85" : "opacity-75"}`}>
                {doc.hero.subheading}
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-4">
                <Link
                  href={ctaHref}
                  onClick={preventInBuilder}
                  className={`inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold transition-opacity hover:opacity-90 ${buttonRadiusClass}`}
                  style={{
                    backgroundColor: archetype === "split-sneakers" ? accent : primary,
                    color: archetype === "split-sneakers" ? "#0F172A" : "#FFFFFF",
                  }}
                >
                  {doc.hero.ctaLabel || "Shop now"}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <span className={`inline-flex items-center gap-1.5 text-xs ${archetype === "split-sneakers" ? "text-white/80" : "opacity-70"}`}>
                  <Truck className="h-3.5 w-3.5" />
                  Fast dispatch available
                </span>
              </div>
            </div>
            <div className="lg:col-span-6">
              {renderHeroMedia("aspect-[4/3]", "Add a hero banner image", cardRadiusClass)}
            </div>
          </div>
        </section>
      ) : null}

      {renderCategoryStrip(8, archetype === "department-retail" ? "circle" : "button")}

      {doc.sections.showFeaturedProducts ? (
        <section className="mx-auto max-w-6xl px-5 py-10 sm:px-6">
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-xl font-semibold tracking-tight">Featured Catalog</h2>
            <Link href={shopHref} onClick={preventInBuilder} className="text-xs font-medium underline underline-offset-4">
              Shop all
            </Link>
          </div>
          <StorefrontProductGrid
            {...sharedGridProps}
            variant={archetype === "grocery-market" ? "compact" : archetype === "split-sneakers" ? "tech" : "minimal"}
          />
        </section>
      ) : null}

      {renderAboutBlock(false)}
    </StorefrontShell>
  );
}
