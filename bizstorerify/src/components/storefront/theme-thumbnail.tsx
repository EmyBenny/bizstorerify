"use client";

import type { PremadeThemePreset } from "../../config/storefront-theme-catalog";

interface ThemeThumbnailProps {
  preset: PremadeThemePreset;
}

/**
 * Pure CSS miniature storefront preview card reflecting each theme's real
 * palette, hero silhouette, and layout archetype (zero external images).
 */
export function ThemeThumbnail({ preset }: ThemeThumbnailProps) {
  const { primary, secondary, accent, background, surface, text } = preset.colors;
  const radius =
    preset.cardRadius === "sharp"
      ? "rounded-none"
      : preset.cardRadius === "soft"
        ? "rounded-md"
        : preset.cardRadius === "pill"
          ? "rounded-2xl"
          : "rounded-lg";
  const btnRadius = preset.buttonStyle === "pill" ? "rounded-full" : preset.buttonStyle === "outline" ? "rounded-sm" : "rounded";

  const isDarkHero =
    preset.archetype === "creator-violet" ||
    preset.archetype === "fintech-clean" ||
    preset.archetype === "clinical-teal" ||
    preset.archetype === "grocery-market" ||
    preset.archetype === "food-delivery" ||
    preset.archetype === "department-retail" ||
    preset.archetype === "split-sneakers";

  const heroBg =
    preset.archetype === "creator-violet" || preset.archetype === "fintech-clean"
      ? `linear-gradient(135deg, ${primary} 0%, ${secondary} 100%)`
      : isDarkHero
        ? primary
        : `${accent}33`;

  return (
    <div
      className="relative flex h-32 w-full flex-col justify-between overflow-hidden border border-black/10 p-2"
      style={{ backgroundColor: background, color: text }}
      aria-hidden="true"
    >
      {/* Mini Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: primary }} />
          <span className="h-1.5 w-10 rounded-full opacity-75" style={{ backgroundColor: text }} />
        </div>
        <div className="flex items-center gap-1">
          <span className="h-1.5 w-4 rounded-full opacity-35" style={{ backgroundColor: text }} />
          <span className="h-1.5 w-4 rounded-full opacity-35" style={{ backgroundColor: text }} />
        </div>
      </div>

      {/* Archetype Hero Wireframe */}
      {preset.archetype === "editorial-fashion" ? (
        <div className="grid flex-1 grid-cols-12 items-center gap-1.5 py-1.5">
          <div className="col-span-7 space-y-1">
            <span className="block h-2 w-12 rounded-full" style={{ backgroundColor: primary }} />
            <span className="block h-1.5 w-16 rounded-full opacity-45" style={{ backgroundColor: text }} />
            <span className={`mt-1 inline-block h-2.5 w-9 ${btnRadius}`} style={{ backgroundColor: primary }} />
          </div>
          <div
            className="col-span-5 h-full rounded-t-full"
            style={{ background: `linear-gradient(180deg, ${secondary}66 0%, ${accent}55 100%)` }}
          />
        </div>
      ) : preset.archetype === "luxury-jewelry" ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-1 py-1">
          <span className="h-1 w-8 rounded-full" style={{ backgroundColor: accent }} />
          <span className="h-2 w-20 rounded-full" style={{ backgroundColor: primary }} />
          <div className="mt-1 grid w-full grid-cols-3 gap-1">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className={`h-8 ${radius} border border-black/5`}
                style={{ backgroundColor: surface }}
              />
            ))}
          </div>
        </div>
      ) : preset.archetype === "service-booking" || preset.archetype === "cleaning-pastel" ? (
        <div className="flex flex-1 flex-col justify-center gap-1.5 py-1">
          <div
            className={`flex items-center justify-between px-2 py-2 ${radius}`}
            style={{ backgroundColor: `${accent}66` }}
          >
            <div className="space-y-1">
              <span className="block h-1.5 w-12 rounded-full" style={{ backgroundColor: primary }} />
              <span className="block h-1 w-8 rounded-full opacity-55" style={{ backgroundColor: text }} />
            </div>
            <span className="h-4 w-4 rounded-full" style={{ backgroundColor: primary }} />
          </div>
          <div className="grid grid-cols-2 gap-1">
            {[0, 1].map((i) => (
              <div
                key={i}
                className={`flex items-center justify-between px-1.5 py-1.5 ${radius} border border-black/5`}
                style={{ backgroundColor: surface }}
              >
                <span className="h-1.5 w-7 rounded-full opacity-60" style={{ backgroundColor: text }} />
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: primary }} />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col justify-center gap-1.5 py-1">
          <div
            className={`flex items-center justify-between px-2 py-2 ${radius}`}
            style={{ background: heroBg }}
          >
            <div className="space-y-1">
              <span
                className="block h-1.5 w-14 rounded-full"
                style={{ backgroundColor: isDarkHero ? "#FFFFFF" : primary }}
              />
              <span
                className="block h-1 w-10 rounded-full opacity-70"
                style={{ backgroundColor: isDarkHero ? "#FFFFFF" : text }}
              />
            </div>
            <span
              className={`h-3 w-7 ${btnRadius}`}
              style={{ backgroundColor: isDarkHero ? accent : primary }}
            />
          </div>
          <div className="grid grid-cols-3 gap-1">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className={`h-6 ${radius} border border-black/5 p-1`}
                style={{ backgroundColor: surface }}
              >
                <span
                  className="block h-1.5 w-full rounded-sm opacity-20"
                  style={{ backgroundColor: secondary }}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mini Bottom Nav */}
      <div
        className={`flex items-center justify-around py-1 ${
          preset.bottomNavStyle === "floating-pill"
            ? "mx-3 rounded-full"
            : preset.bottomNavStyle === "circular-dark"
              ? "mx-4 rounded-full"
              : "rounded-sm"
        }`}
        style={{ backgroundColor: primary }}
      >
        {[0, 1, 2, 3].map((dot) => (
          <span
            key={dot}
            className="h-1 w-1 rounded-full"
            style={{ backgroundColor: dot === 0 ? accent : "rgba(255,255,255,0.45)" }}
          />
        ))}
      </div>
    </div>
  );
}
