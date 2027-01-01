import { describe, expect, it } from "vitest";
import {
  STOREFRONT_THEME_KEYS,
  STOREFRONT_THEME_LIST,
  isStorefrontThemeKey,
} from "@/config/storefront-themes";
import { mergeStorefrontDocument, storefrontDraftSchema } from "@/modules/storefront/schemas";

describe("storefront themes & draft schema", () => {
  it("defines 6 distinct storefront themes with unique layout styles and palettes", () => {
    expect(STOREFRONT_THEME_KEYS).toHaveLength(6);
    expect(STOREFRONT_THEME_LIST).toHaveLength(6);

    const layoutStyles = new Set(STOREFRONT_THEME_LIST.map((t) => t.layoutStyle));
    expect(layoutStyles.size).toBe(6);

    expect(isStorefrontThemeKey("fashion-boutique")).toBe(true);
    expect(isStorefrontThemeKey("unknown-theme")).toBe(false);
  });

  it("merges partial draft documents with theme defaults safely", () => {
    const merged = mergeStorefrontDocument(
      "electronics-store",
      { hero: { eyebrow: "", heading: "Flagship Audio", subheading: "", ctaLabel: "Shop", ctaHref: "/shop", imagePath: null } },
      "Volt Hub",
    );
    expect(merged.colors.primary).toBe("#1D4ED8");
    expect(merged.hero.heading).toBe("Flagship Audio");
    expect(merged.about.heading).toBe("About Volt Hub");
    expect(merged.sections.showFeaturedProducts).toBe(true);
  });

  it("rejects unsafe social URLs and external/protocol-relative CTA links", () => {
    const base = {
      tenantId: "11111111-1111-1111-1111-111111111111",
      storeId: "22222222-2222-2222-2222-222222222222",
      themeKey: "modern-minimal",
      seoTitle: "",
      seoDescription: "",
      primaryColor: "#111827",
      secondaryColor: "#4B5563",
      backgroundColor: "#FFFFFF",
      font: "sans-clean",
      showHero: true,
      showPromoBanner: true,
      showCategories: true,
      showFeaturedProducts: true,
      showAbout: true,
      heroEyebrow: "",
      heroHeading: "Welcome",
      heroSubheading: "",
      heroCtaLabel: "Shop",
      heroCtaHref: "/shop",
      promoText: "",
      promoSubtext: "",
      aboutHeading: "",
      aboutBody: "",
      instagram: "",
      facebook: "",
      x: "",
      tiktok: "",
      whatsapp: "",
      footerTagline: "",
      footerCopyright: "",
      policyPrivacy: "",
      policyTerms: "",
      policyShippingReturns: "",
    };

    expect(storefrontDraftSchema.safeParse(base).success).toBe(true);
    expect(storefrontDraftSchema.safeParse({ ...base, heroCtaHref: "//evil.com" }).success).toBe(false);
    expect(storefrontDraftSchema.safeParse({ ...base, instagram: "javascript:alert(1)" }).success).toBe(false);
    expect(storefrontDraftSchema.safeParse({ ...base, primaryColor: "red" }).success).toBe(false);
  });

  it("provides 108 unique premade themes mapped to valid DB base theme keys", async () => {
    const {
      PREMADE_STOREFRONT_THEMES,
      PREMADE_THEME_COUNT,
      STOREFRONT_INDUSTRIES,
      STOREFRONT_LAYOUT_ARCHETYPES,
    } = await import("@/config/storefront-theme-catalog");

    expect(PREMADE_THEME_COUNT).toBeGreaterThanOrEqual(100);
    expect(PREMADE_STOREFRONT_THEMES).toHaveLength(PREMADE_THEME_COUNT);

    const ids = new Set(PREMADE_STOREFRONT_THEMES.map((t) => t.id));
    expect(ids.size).toBe(PREMADE_THEME_COUNT);

    const industries = new Set(PREMADE_STOREFRONT_THEMES.map((t) => t.industry));
    expect(industries.size).toBe(STOREFRONT_INDUSTRIES.length);

    const archetypes = new Set(PREMADE_STOREFRONT_THEMES.map((t) => t.archetype));
    expect(archetypes.size).toBe(STOREFRONT_LAYOUT_ARCHETYPES.length);

    const hexRegex = /^#[0-9a-fA-F]{6}$/;
    for (const preset of PREMADE_STOREFRONT_THEMES) {
      expect(isStorefrontThemeKey(preset.baseThemeKey)).toBe(true);
      expect(preset.colors.primary).toMatch(hexRegex);
      expect(preset.colors.secondary).toMatch(hexRegex);
      expect(preset.colors.accent).toMatch(hexRegex);
      expect(preset.colors.background).toMatch(hexRegex);
      expect(preset.colors.surface).toMatch(hexRegex);
      expect(preset.colors.text).toMatch(hexRegex);
    }

    const merged = mergeStorefrontDocument(
      "fashion-boutique",
      { presetId: "creova-violet-studio" },
      "Creator Hub",
    );
    expect(merged.archetype).toBe("creator-violet");
    expect(merged.colors.primary).toBe("#5B3FF6");
  });
});
