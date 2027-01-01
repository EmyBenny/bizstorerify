import {
  ArrowRight,
  Bookmark,
  Grid2x2,
  Home,
  Info,
  Mail,
  Menu,
  Package,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Store,
} from 'lucide-react';
import { FONT_OPTIONS, THEME_PRESETS, type FontKey, type ThemeKey } from './previewData';

export interface PreviewConfig {
  storeName: string;
  primary: string;
  secondary: string;
  background: string;
  accent?: string;
  surface?: string;
  text?: string;
  archetype?: string;
  bottomNavStyle?: 'solid-bar' | 'floating-pill' | 'circular-dark';
  font: FontKey;
  eyebrow: string;
  heading: string;
  subheading: string;
  ctaLabel: string;
  promoText: string;
  aboutHeading: string;
  aboutBody: string;
  showPromo: boolean;
  showHero: boolean;
  showProducts: boolean;
  showAbout: boolean;
}

const SAMPLE_CATEGORIES = ['All', 'Featured', 'New Arrivals', 'Essentials', 'Accessories'];

export function StorefrontPreview({
  themeKey,
  config,
  isMobileViewport = false,
}: {
  themeKey: ThemeKey;
  config: PreviewConfig;
  isMobileViewport?: boolean;
}) {
  const preset = THEME_PRESETS[themeKey];
  const fontFamily =
    FONT_OPTIONS.find((f) => f.value === config.font)?.cssFamily ?? FONT_OPTIONS[0].cssFamily;
  const isTech = themeKey === 'electronics-store' && config.archetype !== 'split-sneakers';
  const navBarColor = isTech ? '#0F172A' : config.primary;
  const accentColor = config.accent ?? config.secondary;
  const surfaceColor = config.surface ?? '#FFFFFF';
  const textColor = config.text ?? preset.defaultColors.text;
  const isGradientHero =
    config.archetype === 'creator-violet' || config.archetype === 'fintech-clean';
  const isSoftHero =
    config.archetype === 'service-booking' || config.archetype === 'cleaning-pastel';
  const isDarkHero =
    isGradientHero ||
    themeKey === 'electronics-store' ||
    themeKey === 'grocery-food' ||
    config.archetype === 'cafe-menu' ||
    config.archetype === 'food-delivery' ||
    config.archetype === 'clinical-teal' ||
    config.archetype === 'property-grid' ||
    config.archetype === 'events-tickets' ||
    config.archetype === 'split-sneakers';

  const emptyProductsGrid = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {SAMPLE_CATEGORIES.map((cat, idx) => (
          <span
            key={cat}
            className={`rounded-full px-3 py-1 text-[11px] font-medium ${
              idx === 0
                ? 'text-white'
                : 'border border-black/10 text-slate-700'
            }`}
            style={
              idx === 0
                ? { backgroundColor: navBarColor }
                : { backgroundColor: surfaceColor }
            }
          >
            {cat}
          </span>
        ))}
      </div>

      {/* Honest empty-state cards styled with the exact reference aesthetic */}
      <div className={`grid gap-3 ${isMobileViewport ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'}`}>
        {['Product slot 1', 'Product slot 2', 'Product slot 3'].map((slot, i) => (
          <div
            key={slot}
            className={`overflow-hidden rounded-xl border border-black/10 ${
              isMobileViewport && i === 2 ? 'hidden' : ''
            }`}
            style={{ backgroundColor: surfaceColor }}
          >
            <div className="relative aspect-square bg-black/[0.04]">
              <span
                className={`absolute left-2 top-2 rounded-md px-2 py-0.5 text-[10px] font-medium ${
                  i === 1
                    ? 'bg-[#F6ECE4] text-[#B45309]'
                    : 'bg-[#E3EFE8] text-[#13382C]'
                }`}
              >
                {i === 1 ? 'Low stock slot' : 'In stock slot'}
              </span>
              <div className="flex h-full items-center justify-center opacity-45">
                <Package className="h-7 w-7" />
              </div>
            </div>
            <div className="p-3">
              <p className="text-xs font-semibold">{slot}</p>
              <p className="mt-0.5 text-[11px] opacity-60">From your catalog</p>
              <p className="mt-1.5 font-mono text-xs font-semibold tabular-nums">
                —
              </p>
              <div className="mt-2.5 flex items-center gap-1.5">
                <span
                  className="flex-1 rounded-full py-1.5 text-center text-[11px] font-medium text-white"
                  style={{ backgroundColor: navBarColor }}
                >
                  View item
                </span>
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-black/10 opacity-70">
                  <Bookmark className="h-3.5 w-3.5" />
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
      <p className="text-center text-[11px] opacity-60">
        Layout placeholders only — real merchant products, prices, and stock appear automatically once connected to Supabase.
      </p>
    </div>
  );

  return (
    <div
      className="relative flex min-h-[600px] flex-col"
      style={{
        backgroundColor: config.background,
        color: textColor,
        fontFamily,
      }}
    >
      {config.showPromo && config.promoText.trim() ? (
        <div
          className="px-4 py-1.5 text-center text-[11px] font-medium text-white"
          style={{ backgroundColor: navBarColor }}
        >
          {config.promoText}
        </div>
      ) : null}

      {/* Top Header matching reference */}
      <header
        className={`sticky top-0 z-10 border-b ${
          isTech
            ? 'border-slate-800 bg-slate-950 text-white'
            : 'border-black/10 bg-white text-slate-900'
        }`}
      >
        <div className="flex h-14 items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-2">
            {isMobileViewport ? (
              <Menu className="h-4 w-4 opacity-70" />
            ) : (
              <span
                className="flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold text-white"
                style={{ backgroundColor: navBarColor }}
              >
                {config.storeName.slice(0, 1).toUpperCase() || 'S'}
              </span>
            )}
            <span className="truncate text-sm font-semibold tracking-tight">
              {isMobileViewport ? 'Find products' : config.storeName}
            </span>
          </div>

          {!isMobileViewport ? (
            <div className="flex max-w-xs flex-1 items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500">
              <Search className="h-3.5 w-3.5" />
              <span>Search products</span>
            </div>
          ) : null}

          <div className="flex items-center gap-2">
            {!isMobileViewport ? (
              <nav className={`hidden gap-4 text-xs font-medium sm:flex ${isTech ? 'text-slate-300' : 'text-slate-600'}`}>
                <span>Shop</span>
                <span>Categories</span>
                <span>About</span>
                <span>Contact</span>
              </nav>
            ) : (
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-600">
                <ShoppingBag className="h-4 w-4" />
              </span>
            )}
          </div>
        </div>

        {isMobileViewport ? (
          <div className="px-4 pb-3">
            <div className="flex items-center justify-between gap-2 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-500">
              <span className="flex items-center gap-2">
                <Search className="h-3.5 w-3.5" />
                Search products
              </span>
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </div>
          </div>
        ) : null}
      </header>

      <div className={`flex-1 ${isMobileViewport ? 'pb-16' : 'pb-6'}`}>
        {config.showHero ? (
          <section className="px-4 pt-5">
            <div
              className={`rounded-2xl p-6 ${
                config.archetype === 'luxury-jewelry' ? 'text-center' : ''
              } ${isDarkHero ? 'text-white' : 'border border-black/10'}`}
              style={{
                background: isGradientHero
                  ? `linear-gradient(135deg, ${config.primary} 0%, ${config.secondary} 100%)`
                  : isDarkHero
                    ? navBarColor
                    : isSoftHero
                      ? `${accentColor}40`
                      : surfaceColor,
              }}
            >
              {config.eyebrow ? (
                <p
                  className="text-[11px] font-semibold"
                  style={{
                    color: isDarkHero ? accentColor : config.secondary,
                  }}
                >
                  {config.eyebrow}
                </p>
              ) : null}
              <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                {config.heading}
              </h2>
              <p className={`mt-2 max-w-lg text-xs leading-relaxed opacity-80 sm:text-sm ${config.archetype === 'luxury-jewelry' ? 'mx-auto' : ''}`}>
                {config.subheading}
              </p>
              <span
                className="mt-4 inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold"
                style={{
                  backgroundColor: isGradientHero
                    ? '#FFFFFF'
                    : isDarkHero
                      ? accentColor
                      : navBarColor,
                  color: isGradientHero
                    ? config.primary
                    : isDarkHero
                      ? '#111111'
                      : '#FFFFFF',
                }}
              >
                {config.ctaLabel} <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </section>
        ) : null}

        {config.showProducts ? (
          <section className="px-4 pt-6">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold tracking-tight">All products</h3>
              <span className="text-[11px] opacity-60">Catalog preview</span>
            </div>
            {emptyProductsGrid}
          </section>
        ) : null}

        {config.showAbout ? (
          <section
            className="mx-4 mt-6 rounded-xl border border-black/10 p-5"
            style={{ backgroundColor: surfaceColor }}
          >
            <h3 className="text-sm font-semibold">{config.aboutHeading}</h3>
            <p className="mt-1.5 text-xs leading-relaxed opacity-75">{config.aboutBody}</p>
          </section>
        ) : null}
      </div>

      {/* Storefront Mobile Web-App Bottom Footer Bar */}
      {isMobileViewport ? (
        <div className={config.bottomNavStyle === 'floating-pill' || config.bottomNavStyle === 'circular-dark' ? 'sticky bottom-2 z-20 px-3' : 'sticky bottom-0 z-20'}>
          <nav
            aria-label="Storefront mobile footer navigation"
            className={`grid grid-cols-5 px-1.5 py-2 text-white ${
              config.bottomNavStyle === 'floating-pill' || config.bottomNavStyle === 'circular-dark'
                ? 'rounded-full border border-white/15 shadow-lg'
                : 'border-t border-white/10'
            }`}
            style={{ backgroundColor: navBarColor }}
          >
            {[
              { label: 'Store', icon: Home, active: true },
              { label: 'Categories', icon: Grid2x2, active: false },
              { label: 'Shop', icon: Store, active: false },
              { label: 'About', icon: Info, active: false },
              { label: 'Contact', icon: Mail, active: false },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className={`flex flex-col items-center gap-0.5 py-1 text-[10px] font-medium ${
                    config.bottomNavStyle === 'circular-dark' ? 'rounded-full' : 'rounded-lg'
                  }`}
                  style={
                    item.active
                      ? {
                          backgroundColor:
                            config.bottomNavStyle === 'circular-dark'
                              ? accentColor
                              : 'rgba(255,255,255,0.18)',
                          color: config.bottomNavStyle === 'circular-dark' ? '#111111' : '#FFFFFF',
                        }
                      : { color: 'rgba(255,255,255,0.75)' }
                  }
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </div>
              );
            })}
          </nav>
        </div>
      ) : (
        <footer
          className={`border-t px-4 py-4 text-center text-[11px] ${
            isTech ? 'border-slate-800 bg-slate-950 text-slate-400' : 'border-black/10 bg-white text-slate-500'
          }`}
        >
          © {new Date().getFullYear()} {config.storeName} · Powered by Bizstorerify
        </footer>
      )}
    </div>
  );
}
