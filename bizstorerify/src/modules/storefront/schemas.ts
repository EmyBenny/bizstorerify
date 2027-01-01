import { z } from "zod";
import {
  STOREFRONT_FONT_OPTIONS,
  STOREFRONT_THEMES,
  STOREFRONT_THEME_KEYS,
  type StorefrontThemeKey,
} from "@/config/storefront-themes";
import {
  STOREFRONT_BOTTOM_NAV_OPTIONS,
  STOREFRONT_BUTTON_STYLE_OPTIONS,
  STOREFRONT_CARD_RADIUS_OPTIONS,
  STOREFRONT_LAYOUT_ARCHETYPES,
  getPremadeThemeById,
} from "@/config/storefront-theme-catalog";
import type { StorefrontDocument } from "@/types/storefront";

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const FONT_KEYS = STOREFRONT_FONT_OPTIONS.map((f) => f.value) as [string, ...string[]];

function safeSocialUrl(label: string) {
  return z
    .string()
    .trim()
    .max(240, `${label} URL is too long.`)
    .refine(
      (val) => {
        if (val === "") return true;
        try {
          const parsed = new URL(val);
          return parsed.protocol === "https:" || parsed.protocol === "http:";
        } catch {
          return false;
        }
      },
      { message: `Enter a valid http(s) URL for ${label}.` },
    );
}

const optionalHexColor = z
  .string()
  .trim()
  .optional()
  .default("")
  .refine((v) => v === "" || HEX_COLOR_REGEX.test(v), {
    message: "Use a valid 6-digit hex colour.",
  });

export const storefrontDraftSchema = z.object({
  tenantId: z.string().uuid(),
  storeId: z.string().uuid(),
  themeKey: z.enum(STOREFRONT_THEME_KEYS),
  presetId: z
    .string()
    .trim()
    .max(64)
    .regex(/^[a-z0-9-]*$/)
    .optional()
    .default(""),
  archetype: z.enum(STOREFRONT_LAYOUT_ARCHETYPES).optional(),
  cardRadius: z.enum(STOREFRONT_CARD_RADIUS_OPTIONS).optional(),
  buttonStyle: z.enum(STOREFRONT_BUTTON_STYLE_OPTIONS).optional(),
  bottomNavStyle: z.enum(STOREFRONT_BOTTOM_NAV_OPTIONS).optional(),
  seoTitle: z.string().trim().max(120, "SEO title must be 120 characters or fewer.").optional().default(""),
  seoDescription: z
    .string()
    .trim()
    .max(320, "SEO description must be 320 characters or fewer.")
    .optional()
    .default(""),
  primaryColor: z.string().regex(HEX_COLOR_REGEX, "Use a valid 6-digit hex colour."),
  secondaryColor: z.string().regex(HEX_COLOR_REGEX, "Use a valid 6-digit hex colour."),
  backgroundColor: z.string().regex(HEX_COLOR_REGEX, "Use a valid 6-digit hex colour."),
  accentColor: optionalHexColor,
  surfaceColor: optionalHexColor,
  textColor: optionalHexColor,
  font: z.enum(FONT_KEYS),
  showHero: z.boolean(),
  showPromoBanner: z.boolean(),
  showCategories: z.boolean(),
  showFeaturedProducts: z.boolean(),
  showAbout: z.boolean(),
  heroEyebrow: z.string().trim().max(60),
  heroHeading: z.string().trim().min(2, "Enter a hero heading.").max(120),
  heroSubheading: z.string().trim().max(260),
  heroCtaLabel: z.string().trim().max(40),
  heroCtaHref: z
    .string()
    .trim()
    .refine((v) => v === "" || (v.startsWith("/") && !v.startsWith("//")), {
      message: "CTA link must be a relative storefront path like /shop.",
    })
    .default("/shop"),
  promoText: z.string().trim().max(120),
  promoSubtext: z.string().trim().max(160),
  aboutHeading: z.string().trim().max(100),
  aboutBody: z.string().trim().max(1600),
  instagram: safeSocialUrl("Instagram"),
  facebook: safeSocialUrl("Facebook"),
  x: safeSocialUrl("X"),
  tiktok: safeSocialUrl("TikTok"),
  whatsapp: z
    .string()
    .trim()
    .max(40)
    .refine((v) => v === "" || /^[+0-9()\s-]{7,25}$/.test(v), {
      message: "Enter a valid WhatsApp phone number.",
    }),
  footerTagline: z.string().trim().max(160),
  footerCopyright: z.string().trim().max(120),
  policyPrivacy: z.string().trim().max(6000),
  policyTerms: z.string().trim().max(6000),
  policyShippingReturns: z.string().trim().max(6000),
});

export function mergeStorefrontDocument(
  themeKey: StorefrontThemeKey,
  raw: Partial<StorefrontDocument> | null | undefined,
  storeName: string,
): StorefrontDocument {
  const preset = STOREFRONT_THEMES[themeKey] ?? STOREFRONT_THEMES["modern-minimal"];
  const catalogPreset = getPremadeThemeById(raw?.presetId);
  return {
    presetId: raw?.presetId ?? catalogPreset?.id,
    archetype: raw?.archetype ?? catalogPreset?.archetype,
    cardRadius: raw?.cardRadius ?? catalogPreset?.cardRadius ?? "rounded",
    buttonStyle: raw?.buttonStyle ?? catalogPreset?.buttonStyle ?? "pill",
    bottomNavStyle: raw?.bottomNavStyle ?? catalogPreset?.bottomNavStyle ?? "solid-bar",
    colors: {
      primary: raw?.colors?.primary ?? catalogPreset?.colors.primary ?? preset.defaultColors.primary,
      secondary: raw?.colors?.secondary ?? catalogPreset?.colors.secondary ?? preset.defaultColors.secondary,
      background: raw?.colors?.background ?? catalogPreset?.colors.background ?? preset.defaultColors.background,
      accent: raw?.colors?.accent ?? catalogPreset?.colors.accent ?? preset.defaultColors.secondary,
      surface: raw?.colors?.surface ?? catalogPreset?.colors.surface ?? preset.defaultColors.surface,
      text: raw?.colors?.text ?? catalogPreset?.colors.text ?? preset.defaultColors.text,
    },
    font: raw?.font ?? catalogPreset?.font ?? preset.defaultFont,
    sections: {
      showHero: raw?.sections?.showHero ?? true,
      showPromoBanner: raw?.sections?.showPromoBanner ?? true,
      showCategories: raw?.sections?.showCategories ?? true,
      showFeaturedProducts: raw?.sections?.showFeaturedProducts ?? true,
      showAbout: raw?.sections?.showAbout ?? true,
    },
    hero: {
      eyebrow: raw?.hero?.eyebrow ?? catalogPreset?.defaultHero.eyebrow ?? preset.defaultHero.eyebrow,
      heading: raw?.hero?.heading ?? catalogPreset?.defaultHero.heading ?? preset.defaultHero.heading,
      subheading: raw?.hero?.subheading ?? catalogPreset?.defaultHero.subheading ?? preset.defaultHero.subheading,
      ctaLabel: raw?.hero?.ctaLabel ?? catalogPreset?.defaultHero.ctaLabel ?? preset.defaultHero.ctaLabel,
      ctaHref: raw?.hero?.ctaHref ?? "/shop",
      imagePath: raw?.hero?.imagePath ?? null,
    },
    promoBanner: {
      text: raw?.promoBanner?.text ?? catalogPreset?.defaultPromoText ?? "",
      subtext: raw?.promoBanner?.subtext ?? "",
    },
    about: {
      heading: raw?.about?.heading ?? `About ${storeName}`,
      body:
        raw?.about?.body ??
        `Welcome to ${storeName}. We are committed to quality products and dependable customer service.`,
    },
    socialLinks: {
      instagram: raw?.socialLinks?.instagram ?? "",
      facebook: raw?.socialLinks?.facebook ?? "",
      x: raw?.socialLinks?.x ?? "",
      tiktok: raw?.socialLinks?.tiktok ?? "",
      whatsapp: raw?.socialLinks?.whatsapp ?? "",
    },
    footer: {
      tagline: raw?.footer?.tagline ?? `Quality goods from ${storeName}.`,
      copyright: raw?.footer?.copyright ?? `© ${new Date().getFullYear()} ${storeName}`,
    },
    policies: {
      privacy: raw?.policies?.privacy ?? "",
      terms: raw?.policies?.terms ?? "",
      shippingReturns: raw?.policies?.shippingReturns ?? "",
    },
  };
}
