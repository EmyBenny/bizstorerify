"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ExternalLink,
  Eye,
  Globe,
  Link2,
  Monitor,
  Palette,
  PauseCircle,
  Save,
  Search,
  Smartphone,
  Upload,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ThemeRenderer } from "@/components/storefront/theme-renderer";
import { ThemeThumbnail } from "@/components/storefront/theme-thumbnail";
import {
  STOREFRONT_FONT_OPTIONS,
  type StorefrontFontKey,
  type StorefrontThemeKey,
} from "@/config/storefront-themes";
import {
  PREMADE_STOREFRONT_THEMES,
  PREMADE_THEME_COUNT,
  STOREFRONT_BOTTOM_NAV_OPTIONS,
  STOREFRONT_BUTTON_STYLE_OPTIONS,
  STOREFRONT_CARD_RADIUS_OPTIONS,
  STOREFRONT_INDUSTRIES,
  type PremadeThemePreset,
  type StorefrontBottomNavStyle,
  type StorefrontButtonStyle,
  type StorefrontCardRadius,
} from "@/config/storefront-theme-catalog";
import {
  createPreviewLinkAction,
  publishStorefrontAction,
  saveStorefrontDraftAction,
  unpublishStorefrontAction,
  uploadStorefrontAssetAction,
} from "@/modules/storefront/actions";
import type { ActionResult } from "@/types/auth";
import type { BusinessAddress } from "@/types/database";
import type {
  PublicStorefrontCategory,
  PublicStorefrontProduct,
  StorefrontDocument,
  StorefrontPublicationStatus,
} from "@/types/storefront";

interface StorefrontBuilderClientProps {
  tenantId: string;
  storeId: string;
  storeName: string;
  businessName: string;
  subdomain: string;
  logoPath: string | null;
  supportEmail: string | null;
  contactPhone: string | null;
  address: BusinessAddress | null;
  canEdit: boolean;
  canPublish: boolean;
  publicationStatus: StorefrontPublicationStatus;
  publishedVersion: number;
  initialThemeKey: StorefrontThemeKey;
  initialDoc: StorefrontDocument;
  initialSeoTitle: string;
  initialSeoDescription: string;
  initialFaviconPath: string | null;
  previewCategories: PublicStorefrontCategory[];
  previewProducts: PublicStorefrontProduct[];
}

export function StorefrontBuilderClient({
  tenantId,
  storeId,
  storeName,
  businessName,
  subdomain,
  logoPath,
  supportEmail,
  contactPhone,
  address,
  canEdit,
  canPublish,
  publicationStatus,
  publishedVersion,
  initialThemeKey,
  initialDoc,
  initialSeoTitle,
  initialSeoDescription,
  initialFaviconPath,
  previewCategories,
  previewProducts,
}: StorefrontBuilderClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">("desktop");
  const [activeTab, setActiveTab] = useState<"theme" | "content" | "footer" | "policies" | "seo">("theme");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [themeKey, setThemeKey] = useState<StorefrontThemeKey>(initialThemeKey);
  const [doc, setDoc] = useState<StorefrontDocument>(initialDoc);
  const [seoTitle, setSeoTitle] = useState(initialSeoTitle);
  const [seoDescription, setSeoDescription] = useState(initialSeoDescription);
  const [faviconPath, setFaviconPath] = useState<string | null>(initialFaviconPath);
  const [themeSearch, setThemeSearch] = useState("");
  const [selectedIndustry, setSelectedIndustry] = useState<string>("Featured");
  const [showAllGallery, setShowAllGallery] = useState(true);

  const filteredThemes = useMemo(() => {
    const q = themeSearch.trim().toLowerCase();
    return PREMADE_STOREFRONT_THEMES.filter((preset) => {
      if (selectedIndustry === "Featured" && !q) {
        return Boolean(preset.featured);
      }
      if (
        selectedIndustry !== "All" &&
        selectedIndustry !== "Featured" &&
        preset.industry !== selectedIndustry
      ) {
        return false;
      }
      if (!q) return true;
      return (
        preset.name.toLowerCase().includes(q) ||
        preset.industry.toLowerCase().includes(q) ||
        preset.tagline.toLowerCase().includes(q)
      );
    });
  }, [selectedIndustry, themeSearch]);

  function applyPremadeTheme(preset: PremadeThemePreset, applyStarterCopy = false) {
    setThemeKey(preset.baseThemeKey);
    setDoc((prev) => ({
      ...prev,
      presetId: preset.id,
      archetype: preset.archetype,
      cardRadius: preset.cardRadius,
      buttonStyle: preset.buttonStyle,
      bottomNavStyle: preset.bottomNavStyle,
      colors: {
        primary: preset.colors.primary,
        secondary: preset.colors.secondary,
        background: preset.colors.background,
        accent: preset.colors.accent,
        surface: preset.colors.surface,
        text: preset.colors.text,
      },
      font: preset.font,
      ...(applyStarterCopy
        ? {
            hero: {
              ...prev.hero,
              eyebrow: preset.defaultHero.eyebrow,
              heading: preset.defaultHero.heading,
              subheading: preset.defaultHero.subheading,
              ctaLabel: preset.defaultHero.ctaLabel,
            },
            promoBanner: {
              ...prev.promoBanner,
              text: preset.defaultPromoText,
            },
          }
        : {}),
    }));
  }

  function buildDraftFormData(): FormData {
    const fd = new FormData();
    fd.set("tenantId", tenantId);
    fd.set("storeId", storeId);
    fd.set("themeKey", themeKey);
    if (doc.presetId) fd.set("presetId", doc.presetId);
    if (doc.archetype) fd.set("archetype", doc.archetype);
    if (doc.cardRadius) fd.set("cardRadius", doc.cardRadius);
    if (doc.buttonStyle) fd.set("buttonStyle", doc.buttonStyle);
    if (doc.bottomNavStyle) fd.set("bottomNavStyle", doc.bottomNavStyle);
    fd.set("seoTitle", seoTitle);
    fd.set("seoDescription", seoDescription);
    fd.set("primaryColor", doc.colors.primary);
    fd.set("secondaryColor", doc.colors.secondary);
    fd.set("backgroundColor", doc.colors.background);
    fd.set("accentColor", doc.colors.accent ?? "");
    fd.set("surfaceColor", doc.colors.surface ?? "");
    fd.set("textColor", doc.colors.text ?? "");
    fd.set("font", doc.font);
    if (doc.sections.showHero) fd.set("showHero", "on");
    if (doc.sections.showPromoBanner) fd.set("showPromoBanner", "on");
    if (doc.sections.showCategories) fd.set("showCategories", "on");
    if (doc.sections.showFeaturedProducts) fd.set("showFeaturedProducts", "on");
    if (doc.sections.showAbout) fd.set("showAbout", "on");
    fd.set("heroEyebrow", doc.hero.eyebrow);
    fd.set("heroHeading", doc.hero.heading);
    fd.set("heroSubheading", doc.hero.subheading);
    fd.set("heroCtaLabel", doc.hero.ctaLabel);
    fd.set("heroCtaHref", doc.hero.ctaHref);
    fd.set("promoText", doc.promoBanner.text);
    fd.set("promoSubtext", doc.promoBanner.subtext);
    fd.set("aboutHeading", doc.about.heading);
    fd.set("aboutBody", doc.about.body);
    fd.set("instagram", doc.socialLinks.instagram);
    fd.set("facebook", doc.socialLinks.facebook);
    fd.set("x", doc.socialLinks.x);
    fd.set("tiktok", doc.socialLinks.tiktok);
    fd.set("whatsapp", doc.socialLinks.whatsapp);
    fd.set("footerTagline", doc.footer.tagline);
    fd.set("footerCopyright", doc.footer.copyright);
    fd.set("policyPrivacy", doc.policies.privacy);
    fd.set("policyTerms", doc.policies.terms);
    fd.set("policyShippingReturns", doc.policies.shippingReturns);
    return fd;
  }

  function formatServerActionError(err: unknown): ActionResult {
    const raw = err instanceof Error ? err.message : "";
    const isNetworkOrStale =
      /failed to fetch|networkerror|load failed|unexpected response|server action/i.test(raw);
    return {
      ok: false,
      message: isNetworkOrStale
        ? "Could not reach the server to save your changes. Please refresh the page and try again."
        : "Something went wrong while updating your storefront. Please try again.",
    };
  }

  function handleSaveDraft() {
    setFeedback(null);
    startTransition(async () => {
      try {
        const res = await saveStorefrontDraftAction(null, buildDraftFormData());
        setFeedback(res);
        if (res.ok) router.refresh();
      } catch (err) {
        setFeedback(formatServerActionError(err));
      }
    });
  }

  function handlePublish() {
    setFeedback(null);
    startTransition(async () => {
      try {
        const draftRes = await saveStorefrontDraftAction(null, buildDraftFormData());
        if (!draftRes.ok) {
          setFeedback(draftRes);
          return;
        }
        const fd = new FormData();
        fd.set("storeId", storeId);
        const res = await publishStorefrontAction(fd);
        setFeedback(res);
        if (res.ok) router.refresh();
      } catch (err) {
        setFeedback(formatServerActionError(err));
      }
    });
  }

  function handleUnpublish(targetStatus: "paused" | "draft") {
    setFeedback(null);
    const fd = new FormData();
    fd.set("storeId", storeId);
    fd.set("targetStatus", targetStatus);
    startTransition(async () => {
      try {
        const res = await unpublishStorefrontAction(fd);
        setFeedback(res);
        if (res.ok) router.refresh();
      } catch (err) {
        setFeedback(formatServerActionError(err));
      }
    });
  }

  function handleCreatePreviewLink() {
    setFeedback(null);
    const fd = new FormData();
    fd.set("storeId", storeId);
    fd.set("subdomain", subdomain);
    startTransition(async () => {
      try {
        const res = await createPreviewLinkAction(fd);
        setFeedback({ ok: res.ok, message: res.message });
        if (res.ok && res.data?.previewPath) {
          setPreviewUrl(res.data.previewPath);
        }
      } catch (err) {
        setFeedback(formatServerActionError(err));
      }
    });
  }

  function handleAssetUpload(kind: "hero" | "favicon", file: File | null) {
    if (!file) return;
    setFeedback(null);
    const fd = new FormData();
    fd.set("tenantId", tenantId);
    fd.set("storeId", storeId);
    fd.set("kind", kind);
    fd.set("file", file);
    startTransition(async () => {
      try {
        const res = await uploadStorefrontAssetAction(fd);
        setFeedback({ ok: res.ok, message: res.message });
        if (res.ok && res.data?.path) {
          if (kind === "hero") {
            setDoc((prev) => ({ ...prev, hero: { ...prev.hero, imagePath: res.data!.path } }));
          } else {
            setFaviconPath(res.data.path);
          }
          router.refresh();
        }
      } catch (err) {
        setFeedback(formatServerActionError(err));
      }
    });
  }

  const inputClass =
    "mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 disabled:bg-slate-50";
  const labelClass = "block text-xs font-medium text-slate-700";

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2.5">
            <span className="text-sm font-semibold text-slate-900">{storeName}</span>
            <span
              className={`rounded px-2 py-0.5 text-[11px] font-medium capitalize ${
                publicationStatus === "published"
                  ? "bg-emerald-50 text-emerald-700"
                  : publicationStatus === "paused"
                    ? "bg-amber-50 text-amber-700"
                    : "bg-slate-100 text-slate-700"
              }`}
            >
              {publicationStatus}
            </span>
            {publishedVersion > 0 ? (
              <span className="font-mono text-[11px] text-slate-500">v{publishedVersion}</span>
            ) : null}
          </div>
          <p className="font-mono text-xs text-slate-500">/sites/{subdomain}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit ? (
            <Button type="button" variant="secondary" size="sm" disabled={isPending} onClick={handleCreatePreviewLink}>
              <Link2 className="mr-1.5 h-3.5 w-3.5" />
              24h preview link
            </Button>
          ) : null}
          {canEdit ? (
            <Button type="button" variant="secondary" size="sm" disabled={isPending} onClick={handleSaveDraft}>
              <Save className="mr-1.5 h-3.5 w-3.5" />
              Save draft
            </Button>
          ) : null}
          {canPublish && publicationStatus === "published" ? (
            <Button type="button" variant="secondary" size="sm" disabled={isPending} onClick={() => handleUnpublish("paused")}>
              <PauseCircle className="mr-1.5 h-3.5 w-3.5" />
              Pause
            </Button>
          ) : null}
          {canPublish ? (
            <Button type="button" size="sm" disabled={isPending} onClick={handlePublish}>
              <Globe className="mr-1.5 h-3.5 w-3.5" />
              {publicationStatus === "published" ? "Publish updates" : "Publish live"}
            </Button>
          ) : null}
          {publicationStatus === "published" ? (
            <a
              href={`/sites/${encodeURIComponent(subdomain)}`}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open live
            </a>
          ) : null}
        </div>
      </div>

      {feedback?.message ? (
        <Alert tone={feedback.ok ? "success" : "error"}>{feedback.message}</Alert>
      ) : null}

      {previewUrl ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <div className="min-w-0 truncate">
            <span className="font-semibold">Private preview ready: </span>
            <code className="font-mono">{previewUrl}</code>
          </div>
          <a
            href={previewUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex shrink-0 items-center gap-1 font-semibold underline underline-offset-4"
          >
            <Eye className="h-3.5 w-3.5" /> Open preview
          </a>
        </div>
      ) : null}

      {/* Split Builder + Live Visual Preview */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Editor Panel */}
        <aside className="rounded-xl border border-slate-200 bg-white xl:col-span-4">
          <div className="flex flex-wrap border-b border-slate-200 px-2 pt-2">
            {(
              [
                ["theme", "Theme"],
                ["content", "Content"],
                ["footer", "Social"],
                ["policies", "Policies"],
                ["seo", "SEO"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`border-b-2 px-3 py-2.5 text-xs font-medium transition-colors ${
                  activeTab === key
                    ? "border-slate-900 text-slate-900"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="max-h-[720px] space-y-5 overflow-y-auto p-5">
            {activeTab === "theme" ? (
              <>
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <Palette className="h-3.5 w-3.5" /> {PREMADE_THEME_COUNT} Premade Themes
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAllGallery((v) => !v)}
                    className="text-xs font-medium text-slate-700 underline underline-offset-4 hover:text-slate-950"
                  >
                    {showAllGallery ? "Hide gallery" : "Browse gallery"}
                  </button>
                </div>

                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Brand Colors
                  </h4>
                  <div className="grid grid-cols-3 gap-3">
                    {(
                      [
                        ["primary", "Primary"],
                        ["secondary", "Secondary"],
                        ["accent", "Accent"],
                        ["background", "Canvas"],
                        ["surface", "Card"],
                        ["text", "Text"],
                      ] as const
                    ).map(([colorKey, label]) => (
                      <div key={colorKey}>
                        <label className={labelClass}>{label}</label>
                        <input
                          type="color"
                          disabled={!canEdit}
                          value={
                            doc.colors[colorKey] ??
                            (colorKey === "surface"
                              ? "#FFFFFF"
                              : colorKey === "text"
                                ? "#111827"
                                : doc.colors.secondary)
                          }
                          onChange={(e) =>
                            setDoc((p) => ({
                              ...p,
                              colors: { ...p.colors, [colorKey]: e.target.value },
                            }))
                          }
                          className="mt-1.5 h-9 w-full cursor-pointer rounded border border-slate-200 p-0.5"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
                  <div>
                    <label className={labelClass}>Typography</label>
                    <select
                      disabled={!canEdit}
                      value={doc.font}
                      onChange={(e) =>
                        setDoc((p) => ({ ...p, font: e.target.value as StorefrontFontKey }))
                      }
                      className={inputClass}
                    >
                      {STOREFRONT_FONT_OPTIONS.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>Card corners</label>
                    <select
                      disabled={!canEdit}
                      value={doc.cardRadius ?? "rounded"}
                      onChange={(e) =>
                        setDoc((p) => ({ ...p, cardRadius: e.target.value as StorefrontCardRadius }))
                      }
                      className={inputClass}
                    >
                      {STOREFRONT_CARD_RADIUS_OPTIONS.map((r) => (
                        <option key={r} value={r}>
                          {r.charAt(0).toUpperCase() + r.slice(1)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>Button style</label>
                    <select
                      disabled={!canEdit}
                      value={doc.buttonStyle ?? "pill"}
                      onChange={(e) =>
                        setDoc((p) => ({ ...p, buttonStyle: e.target.value as StorefrontButtonStyle }))
                      }
                      className={inputClass}
                    >
                      {STOREFRONT_BUTTON_STYLE_OPTIONS.map((b) => (
                        <option key={b} value={b}>
                          {b.charAt(0).toUpperCase() + b.slice(1)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>Mobile bottom bar</label>
                    <select
                      disabled={!canEdit}
                      value={doc.bottomNavStyle ?? "solid-bar"}
                      onChange={(e) =>
                        setDoc((p) => ({
                          ...p,
                          bottomNavStyle: e.target.value as StorefrontBottomNavStyle,
                        }))
                      }
                      className={inputClass}
                    >
                      {STOREFRONT_BOTTOM_NAV_OPTIONS.map((n) => (
                        <option key={n} value={n}>
                          {n === "floating-pill"
                            ? "Floating pill"
                            : n === "circular-dark"
                              ? "Circular active"
                              : "Solid bar"}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-2.5 border-t border-slate-100 pt-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Visible Sections
                  </h3>
                  {(
                    [
                      ["showPromoBanner", "Promo announcement bar"],
                      ["showHero", "Hero section"],
                      ["showCategories", "Categories strip"],
                      ["showFeaturedProducts", "Featured products grid"],
                      ["showAbout", "About brand section"],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2.5 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={doc.sections[key]}
                        onChange={(e) =>
                          setDoc((p) => ({
                            ...p,
                            sections: { ...p.sections, [key]: e.target.checked },
                          }))
                        }
                        className="h-4 w-4 rounded border-slate-300 text-slate-900"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </>
            ) : null}

            {activeTab === "content" ? (
              <div className="space-y-4">
                <div>
                  <label className={labelClass}>Hero eyebrow</label>
                  <input
                    disabled={!canEdit}
                    value={doc.hero.eyebrow}
                    onChange={(e) => setDoc((p) => ({ ...p, hero: { ...p.hero, eyebrow: e.target.value } }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Hero heading</label>
                  <input
                    disabled={!canEdit}
                    value={doc.hero.heading}
                    onChange={(e) => setDoc((p) => ({ ...p, hero: { ...p.hero, heading: e.target.value } }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Hero subheading</label>
                  <textarea
                    rows={2}
                    disabled={!canEdit}
                    value={doc.hero.subheading}
                    onChange={(e) =>
                      setDoc((p) => ({ ...p, hero: { ...p.hero, subheading: e.target.value } }))
                    }
                    className={inputClass}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>CTA label</label>
                    <input
                      disabled={!canEdit}
                      value={doc.hero.ctaLabel}
                      onChange={(e) =>
                        setDoc((p) => ({ ...p, hero: { ...p.hero, ctaLabel: e.target.value } }))
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>CTA link</label>
                    <input
                      disabled={!canEdit}
                      value={doc.hero.ctaHref}
                      onChange={(e) =>
                        setDoc((p) => ({ ...p, hero: { ...p.hero, ctaHref: e.target.value } }))
                      }
                      placeholder="/shop"
                      className={`${inputClass} font-mono text-xs`}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelClass}>Hero banner image</label>
                  <label className="mt-1.5 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
                    <Upload className="h-3.5 w-3.5" />
                    {doc.hero.imagePath ? "Replace hero image" : "Upload hero image"}
                    <input
                      type="file"
                      className="hidden"
                      disabled={!canEdit || isPending}
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      onChange={(e) => handleAssetUpload("hero", e.target.files?.[0] ?? null)}
                    />
                  </label>
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <label className={labelClass}>Promo banner text</label>
                  <input
                    disabled={!canEdit}
                    value={doc.promoBanner.text}
                    onChange={(e) =>
                      setDoc((p) => ({
                        ...p,
                        promoBanner: { ...p.promoBanner, text: e.target.value },
                      }))
                    }
                    placeholder="Optional announcement"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Promo subtext</label>
                  <input
                    disabled={!canEdit}
                    value={doc.promoBanner.subtext}
                    onChange={(e) =>
                      setDoc((p) => ({
                        ...p,
                        promoBanner: { ...p.promoBanner, subtext: e.target.value },
                      }))
                    }
                    className={inputClass}
                  />
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <label className={labelClass}>About heading</label>
                  <input
                    disabled={!canEdit}
                    value={doc.about.heading}
                    onChange={(e) =>
                      setDoc((p) => ({ ...p, about: { ...p.about, heading: e.target.value } }))
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>About story</label>
                  <textarea
                    rows={4}
                    disabled={!canEdit}
                    value={doc.about.body}
                    onChange={(e) =>
                      setDoc((p) => ({ ...p, about: { ...p.about, body: e.target.value } }))
                    }
                    className={inputClass}
                  />
                </div>
              </div>
            ) : null}

            {activeTab === "footer" ? (
              <div className="space-y-4">
                <div>
                  <label className={labelClass}>Footer tagline</label>
                  <input
                    disabled={!canEdit}
                    value={doc.footer.tagline}
                    onChange={(e) =>
                      setDoc((p) => ({ ...p, footer: { ...p.footer, tagline: e.target.value } }))
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Copyright line</label>
                  <input
                    disabled={!canEdit}
                    value={doc.footer.copyright}
                    onChange={(e) =>
                      setDoc((p) => ({ ...p, footer: { ...p.footer, copyright: e.target.value } }))
                    }
                    className={inputClass}
                  />
                </div>
                {(
                  [
                    ["instagram", "Instagram URL"],
                    ["facebook", "Facebook URL"],
                    ["x", "X / Twitter URL"],
                    ["tiktok", "TikTok URL"],
                    ["whatsapp", "WhatsApp phone number"],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key}>
                    <label className={labelClass}>{label}</label>
                    <input
                      disabled={!canEdit}
                      value={doc.socialLinks[key]}
                      onChange={(e) =>
                        setDoc((p) => ({
                          ...p,
                          socialLinks: { ...p.socialLinks, [key]: e.target.value },
                        }))
                      }
                      placeholder={key === "whatsapp" ? "+2348000000000" : "https://..."}
                      className={inputClass}
                    />
                  </div>
                ))}
              </div>
            ) : null}

            {activeTab === "policies" ? (
              <div className="space-y-4">
                <div>
                  <label className={labelClass}>Privacy Policy</label>
                  <textarea
                    rows={5}
                    disabled={!canEdit}
                    value={doc.policies.privacy}
                    onChange={(e) =>
                      setDoc((p) => ({ ...p, policies: { ...p.policies, privacy: e.target.value } }))
                    }
                    placeholder="Explain how your business collects and protects customer data."
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Terms of Service</label>
                  <textarea
                    rows={5}
                    disabled={!canEdit}
                    value={doc.policies.terms}
                    onChange={(e) =>
                      setDoc((p) => ({ ...p, policies: { ...p.policies, terms: e.target.value } }))
                    }
                    placeholder="Terms governing purchases and storefront use."
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Shipping &amp; Returns Policy</label>
                  <textarea
                    rows={5}
                    disabled={!canEdit}
                    value={doc.policies.shippingReturns}
                    onChange={(e) =>
                      setDoc((p) => ({
                        ...p,
                        policies: { ...p.policies, shippingReturns: e.target.value },
                      }))
                    }
                    placeholder="Delivery timelines, pickup options, and return rules."
                    className={inputClass}
                  />
                </div>
              </div>
            ) : null}

            {activeTab === "seo" ? (
              <div className="space-y-4">
                <div>
                  <label className={labelClass}>SEO title</label>
                  <input
                    disabled={!canEdit}
                    maxLength={120}
                    value={seoTitle}
                    onChange={(e) => setSeoTitle(e.target.value)}
                    placeholder={storeName}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>SEO meta description</label>
                  <textarea
                    rows={3}
                    disabled={!canEdit}
                    maxLength={320}
                    value={seoDescription}
                    onChange={(e) => setSeoDescription(e.target.value)}
                    placeholder="Shown on Google results and social link previews."
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Store favicon</label>
                  <label className="mt-1.5 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
                    <Upload className="h-3.5 w-3.5" />
                    {faviconPath ? "Replace favicon" : "Upload favicon (PNG/WebP)"}
                    <input
                      type="file"
                      className="hidden"
                      disabled={!canEdit || isPending}
                      accept="image/png,image/webp,image/jpeg"
                      onChange={(e) => handleAssetUpload("favicon", e.target.files?.[0] ?? null)}
                    />
                  </label>
                </div>
              </div>
            ) : null}
          </div>
        </aside>

        {/* Right Live Visual Preview */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 xl:col-span-8">
          <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2.5">
            <span className="text-xs font-medium text-slate-600">
              Live preview — updates as you edit
            </span>
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setPreviewViewport("desktop")}
                className={`rounded p-1.5 ${
                  previewViewport === "desktop" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
                }`}
                title="Desktop preview"
              >
                <Monitor className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPreviewViewport("mobile")}
                className={`rounded p-1.5 ${
                  previewViewport === "mobile" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
                }`}
                title="Mobile preview"
              >
                <Smartphone className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="flex justify-center overflow-auto p-4">
            <div
              className={`max-h-[700px] w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-sm transition-all ${
                previewViewport === "mobile" ? "max-w-[390px]" : "max-w-full"
              }`}
            >
              <ThemeRenderer
                basePath={`/sites/${subdomain}`}
                storeName={storeName}
                businessName={businessName}
                logoPath={logoPath}
                supportEmail={supportEmail}
                contactPhone={contactPhone}
                address={address}
                themeKey={themeKey}
                doc={doc}
                categories={previewCategories}
                products={previewProducts}
                isBuilderPreview
              />
            </div>
          </div>
        </section>
      </div>

      {/* Full Searchable 108-Theme Gallery */}
      {showAllGallery ? (
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Storefront Theme Library
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Choose from {PREMADE_THEME_COUNT} premade designs across {STOREFRONT_INDUSTRIES.length} business types, then customize colors, fonts, and copy above.
              </p>
            </div>
            <div className="flex w-full max-w-xs items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <Search className="h-4 w-4 shrink-0 text-slate-400" />
              <input
                type="search"
                value={themeSearch}
                onChange={(e) => {
                  setThemeSearch(e.target.value);
                  if (e.target.value.trim() && selectedIndustry === "Featured") {
                    setSelectedIndustry("All");
                  }
                }}
                placeholder="Search themes or business type..."
                className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5">
            {["Featured", "All", ...STOREFRONT_INDUSTRIES].map((ind) => {
              const active = selectedIndustry === ind;
              return (
                <button
                  key={ind}
                  type="button"
                  onClick={() => setSelectedIndustry(ind)}
                  className={`whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {ind === "All" ? `All (${PREMADE_THEME_COUNT})` : ind}
                </button>
              );
            })}
          </div>

          {filteredThemes.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">
              No themes matched your search. Try another keyword or choose All.
            </p>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredThemes.map((preset) => {
                const isActive = doc.presetId === preset.id;
                return (
                  <div
                    key={preset.id}
                    className={`flex flex-col overflow-hidden rounded-xl border transition-colors ${
                      isActive
                        ? "border-slate-900 ring-1 ring-slate-900"
                        : "border-slate-200 hover:border-slate-400"
                    }`}
                  >
                    <ThemeThumbnail preset={preset} />
                    <div className="flex flex-1 flex-col p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {preset.name}
                          </p>
                          <p className="text-xs text-slate-500">{preset.industry}</p>
                        </div>
                        <div className="flex shrink-0 items-center -space-x-1">
                          <span
                            className="h-4 w-4 rounded-full border border-white"
                            style={{ backgroundColor: preset.colors.primary }}
                          />
                          <span
                            className="h-4 w-4 rounded-full border border-white"
                            style={{ backgroundColor: preset.colors.accent }}
                          />
                        </div>
                      </div>
                      <p className="mt-2 line-clamp-2 text-xs text-slate-600">{preset.tagline}</p>
                      <div className="mt-auto flex items-center gap-2 pt-3">
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => applyPremadeTheme(preset, false)}
                          className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                            isActive
                              ? "bg-slate-900 text-white"
                              : "border border-slate-200 bg-white text-slate-900 hover:bg-slate-50"
                          }`}
                        >
                          {isActive ? <Check className="h-3.5 w-3.5" /> : null}
                          {isActive ? "Active" : "Apply style"}
                        </button>
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => applyPremadeTheme(preset, true)}
                          className="whitespace-nowrap shrink-0 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                          title="Apply theme colors, layout, and starter headline"
                        >
                          + Copy
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
