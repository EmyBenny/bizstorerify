import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  CreditCard,
  Globe,
  HelpCircle,
  Home,
  LayoutDashboard,
  LifeBuoy,
  Menu,
  Monitor,
  Package,
  Palette,
  Rocket,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  Tag,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  FONT_OPTIONS,
  THEME_PRESETS,
  type FontKey,
  type ThemeKey,
} from './previewData';
import {
  PREMADE_STOREFRONT_THEMES,
  PREMADE_THEME_COUNT,
  STOREFRONT_INDUSTRIES,
  type PremadeThemePreset,
} from '../bizstorerify/src/config/storefront-theme-catalog';
import { ThemeThumbnail } from '../bizstorerify/src/components/storefront/theme-thumbnail';
import { StorefrontPreview, type PreviewConfig } from './StorefrontPreview';

type HubTab = 'home' | 'dashboard' | 'store' | 'account' | 'storefront' | 'superadmin';
type AdminSubTab = 'overview' | 'users' | 'merchants' | 'plans' | 'financials' | 'settings';

function BizstorerifyBrand({ tone = 'dark' }: { tone?: 'dark' | 'light' }) {
  const isDark = tone === 'dark';
  const cartColor = isDark ? '#FFFFFF' : '#07181E';
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0">
      <svg width="38" height="28" viewBox="0 0 64 48" fill="none" aria-hidden="true">
        <path d="M7 16.5H19.5" stroke={isDark ? '#8EE62E' : '#3FA526'} strokeWidth="2.8" strokeLinecap="round" />
        <path d="M2.5 22.5H17.5" stroke={isDark ? '#B8F22C' : '#5BBD2F'} strokeWidth="2.8" strokeLinecap="round" />
        <path d="M8.5 28.5H20.5" stroke={isDark ? '#6DD832' : '#319421'} strokeWidth="2.8" strokeLinecap="round" />
        <path
          d="M18.5 8.5H24.5C25.9 8.5 27.1 9.4 27.5 10.7L33 29.2C33.4 30.5 34.6 31.4 36 31.4H51.6C52.9 31.4 54.1 30.6 54.6 29.3L59.4 17.5C60 16 58.9 14.3 57.3 14.3H28.8"
          stroke={cartColor}
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M31.6 22.4H56.6" stroke={cartColor} strokeWidth="3.1" strokeLinecap="round" />
        <circle cx="37.2" cy="40" r="3.6" stroke={cartColor} strokeWidth="3.1" />
        <circle cx="50.8" cy="40" r="3.6" stroke={cartColor} strokeWidth="3.1" />
      </svg>
      <span className="flex flex-col leading-none">
        <span className="text-[16px] font-extrabold tracking-[-0.025em]">
          <span className={isDark ? 'text-white' : 'text-[#07181E]'}>Bizstore</span>
          <span className={isDark ? 'text-[#7BE036]' : 'text-[#2E8B22]'}>rify</span>
        </span>
        <span className={`mt-[2px] text-[8.5px] font-medium tracking-[0.02em] ${isDark ? 'text-[#CBE0D1]' : 'text-[#1D352A]'}`}>
          Shop. Manage. Grow.
        </span>
      </span>
    </span>
  );
}

const SAMPLE_REGISTERED_USERS = [
  {
    name: 'Adaeze Okonkwo (Sample)',
    email: 'adaeze@example.com',
    verified: true,
    storeName: 'Kola Studio',
    storeUrl: 'kola-studio.bizstorerify.com',
    plan: 'Growth',
    status: 'active',
    joined: 'Mar 12, 2026',
  },
  {
    name: 'Chidi Mensah (Sample)',
    email: 'chidi@example.com',
    verified: true,
    storeName: 'Zuri Skincare',
    storeUrl: 'zuri-skincare.bizstorerify.com',
    plan: 'Business',
    status: 'active',
    joined: 'Feb 24, 2026',
  },
  {
    name: 'Tunde Bello (Sample)',
    email: 'tunde@example.com',
    verified: true,
    storeName: null,
    storeUrl: null,
    plan: null,
    status: 'no store',
    joined: 'Apr 01, 2026',
  },
  {
    name: 'Fatima Hassan (Sample)',
    email: 'fatima@example.com',
    verified: false,
    storeName: null,
    storeUrl: null,
    plan: null,
    status: 'unverified',
    joined: 'Apr 07, 2026',
  },
];

const SAMPLE_PLANS = [
  { code: 'free', name: 'Free', monthly: '₦0', products: '25', staff: '1', domains: '0', desc: 'Launch your first store free' },
  { code: 'starter', name: 'Starter', monthly: '₦12,500', products: '250', staff: '3', domains: '1', desc: 'Growing online brands' },
  { code: 'growth', name: 'Growth', monthly: '₦25,000', products: '2,500', staff: '10', domains: '3', desc: 'Scaling multi-channel sellers' },
  { code: 'business', name: 'Business', monthly: '₦65,000', products: 'Unlimited', staff: 'Unlimited', domains: '10', desc: 'High-volume commerce teams' },
];

const FAQ_LIST = [
  {
    q: 'How do merchants preview their draft store?',
    a: 'Signed-in store owners and team members can preview their storefront link directly even before publishing the store live.',
  },
  {
    q: 'How do I edit my account profile and business settings?',
    a: 'Use Account Profile for your name, phone, and locale, and Business Settings for store name, order prefix (BZ), currency, and timezone.',
  },
  {
    q: 'Can Super Admin see every registered user and store link?',
    a: 'Yes. The Registered Users tab lists every signed-up account with name, email, verification state, store name, link, and plan.',
  },
];

function slugify(val: string): string {
  return val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}

export default function App() {
  const [tab, setTab] = useState<HubTab>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Store & onboarding preview state
  const [storeName, setStoreName] = useState('Kola Studio');
  const [subdomain, setSubdomain] = useState('kola-studio');
  const [storeLive, setStoreLive] = useState(true);
  const [copied, setCopied] = useState(false);
  const [currency, setCurrency] = useState('NGN');
  const [timezone, setTimezone] = useState('Africa/Lagos');
  const [orderPrefix, setOrderPrefix] = useState('BZ');
  const [ownerName, setOwnerName] = useState('Adaeze Okonkwo');
  const [ownerPhone, setOwnerPhone] = useState('+234 800 000 0101');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Support preview state
  const [openFaq, setOpenFaq] = useState<string | null>(FAQ_LIST[0].q);
  const [ticketMsg, setTicketMsg] = useState('');
  const [ticketRef, setTicketRef] = useState<string | null>(null);

  // Super Admin preview state
  const [adminTab, setAdminTab] = useState<AdminSubTab>('users');
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'has_store' | 'no_store'>('all');

  // Storefront theme customizer state
  const [themeKey, setThemeKey] = useState<ThemeKey>('modern-minimal');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    PREMADE_STOREFRONT_THEMES[0]?.id ?? 'sand-espresso-atelier',
  );
  const [themeSearch, setThemeSearch] = useState('');
  const [themeIndustry, setThemeIndustry] = useState<string>('Featured');
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const initialPreset = THEME_PRESETS['modern-minimal'];
  const [config, setConfig] = useState<PreviewConfig>({
    storeName: 'Kola Studio',
    primary: '#062B16',
    secondary: '#237B14',
    background: '#F6F8F5',
    accent: '#B8F22C',
    surface: '#FFFFFF',
    text: '#0A2214',
    archetype: 'service-booking',
    bottomNavStyle: 'floating-pill',
    font: initialPreset.defaultFont,
    eyebrow: initialPreset.defaultHero.eyebrow,
    heading: initialPreset.defaultHero.heading,
    subheading: initialPreset.defaultHero.subheading,
    ctaLabel: initialPreset.defaultHero.ctaLabel,
    promoText: 'Bizstorerify storefront theme — live preview before pushing to GitHub',
    aboutHeading: 'About Your Brand',
    aboutBody:
      'Share your story, shipping terms, and brand promise directly from your Bizstorerify merchant workspace.',
    showPromo: true,
    showHero: true,
    showProducts: true,
    showAbout: true,
  });

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return SAMPLE_REGISTERED_USERS.filter((u) => {
      if (userFilter === 'has_store' && !u.storeName) return false;
      if (userFilter === 'no_store' && u.storeName) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.storeName ?? '').toLowerCase().includes(q) ||
        (u.storeUrl ?? '').toLowerCase().includes(q)
      );
    });
  }, [userSearch, userFilter]);

  const filteredGalleryThemes = useMemo(() => {
    const q = themeSearch.trim().toLowerCase();
    return PREMADE_STOREFRONT_THEMES.filter((preset) => {
      if (themeIndustry === 'Featured' && !q) return Boolean(preset.featured);
      if (themeIndustry !== 'All' && themeIndustry !== 'Featured' && preset.industry !== themeIndustry) {
        return false;
      }
      if (!q) return true;
      return (
        preset.name.toLowerCase().includes(q) ||
        preset.industry.toLowerCase().includes(q) ||
        preset.tagline.toLowerCase().includes(q)
      );
    });
  }, [themeIndustry, themeSearch]);

  function applyPremadeTheme(preset: PremadeThemePreset) {
    setSelectedPresetId(preset.id);
    setThemeKey(preset.baseThemeKey);
    setConfig((prev) => ({
      ...prev,
      primary: preset.colors.primary,
      secondary: preset.colors.secondary,
      background: preset.colors.background,
      accent: preset.colors.accent,
      surface: preset.colors.surface,
      text: preset.colors.text,
      archetype: preset.archetype,
      bottomNavStyle: preset.bottomNavStyle,
      font: preset.font,
      eyebrow: preset.defaultHero.eyebrow,
      heading: preset.defaultHero.heading,
      subheading: preset.defaultHero.subheading,
      ctaLabel: preset.defaultHero.ctaLabel,
      promoText: preset.defaultPromoText,
    }));
  }

  function showSaved(msg: string) {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(null), 2400);
  }

  async function copyStoreUrl() {
    try {
      await navigator.clipboard.writeText(`https://${subdomain || 'my-store'}.bizstorerify.com`);
    } catch {
      // Clipboard may be restricted in preview iframe.
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const NAV: Array<{ id: HubTab; label: string; icon: typeof Home }> = [
    { id: 'home', label: 'Homepage', icon: Home },
    { id: 'dashboard', label: 'Merchant Dashboard', icon: LayoutDashboard },
    { id: 'store', label: 'Onboarding & My Store', icon: Store },
    { id: 'account', label: 'Settings, Profile & Support', icon: Settings },
    { id: 'storefront', label: 'Storefront Themes', icon: Palette },
    { id: 'superadmin', label: 'Super Admin Portal', icon: ShieldCheck },
  ];

  return (
    <div className="min-h-screen bg-[#F6F8F5] text-[#072415] lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col bg-[#031B0E] text-white">
        <div className="flex h-16 items-center border-b border-white/10 px-5">
          <BizstorerifyBrand tone="dark" />
        </div>

        <nav className="mt-3 flex-1 space-y-1 overflow-y-auto px-3 py-2" aria-label="Bizstorerify preview navigation">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#B8F22C] font-bold text-[#031B0E]'
                    : 'text-[#D5E4DA] hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="rounded-xl bg-[#062B16] border border-[#B8F22C]/25 px-3 py-2.5 text-[11px] leading-relaxed text-[#C6D9CD]">
            <p className="font-bold text-[#B8F22C]">AI Studio Preview</p>
            <p className="mt-0.5">
              Synced with latest Bizstorerify screens. Sample data only — safe before pushing to GitHub.
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 flex w-72 max-w-[82vw] flex-col bg-[#031B0E] p-4 text-white">
            <div className="mb-4 flex items-center justify-between">
              <BizstorerifyBrand tone="dark" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-1">
              {NAV.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${
                      active ? 'bg-[#B8F22C] font-bold text-[#031B0E]' : 'text-[#D5E4DA] hover:bg-white/10'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      ) : null}

      {/* Main Panel */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <div className="border-b border-[#D2E6CE] bg-[#ECF5EB] px-4 py-2 text-xs text-[#174A1C] sm:px-6">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#237B14]" />
              <strong>Shared Preview Hub:</strong> Preview every latest Bizstorerify screen before pushing to GitHub.
            </span>
            <button
              type="button"
              onClick={() => setTab(tab === 'superadmin' ? 'dashboard' : 'superadmin')}
              className="font-bold underline underline-offset-2 hover:text-[#062B16]"
            >
              {tab === 'superadmin' ? 'Back to Merchant Dashboard' : 'Jump to Super Admin Portal'}
            </button>
          </div>
        </div>

        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[#DCE6DA] bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#DCE6DA] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="truncate text-lg font-extrabold tracking-tight text-[#072415]">
              {NAV.find((n) => n.id === tab)?.label}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden rounded-full bg-[#EFF8ED] px-3 py-1 text-xs font-semibold text-[#17611F] sm:inline-flex">
              Sample Preview Data
            </span>
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#062B16] text-xs font-extrabold text-[#B8F22C]">
              BZ
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 pb-24 sm:p-6 lg:p-8 lg:pb-12">
          {/* HOMEPAGE */}
          {tab === 'home' ? (
            <div className="space-y-6">
              <section className="overflow-hidden rounded-3xl bg-[#031B0E] p-8 text-white sm:p-12">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#B8F22C]">
                  The commerce operating system
                </p>
                <h2 className="mt-3 max-w-2xl text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
                  Your business, <span className="text-[#B8F22C]">beautifully</span> managed.
                </h2>
                <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#C9DACF] sm:text-base">
                  Launch an independent online store, manage products and orders, verify custom domains, and track real revenue — all in one platform by Benny Digital Access.
                </p>
                <div className="mt-7 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setTab('dashboard')}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-[#B8F22C] px-6 text-sm font-bold text-[#031B0E] hover:bg-[#A7E31B]"
                  >
                    Preview Merchant App <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('superadmin')}
                    className="inline-flex h-11 items-center gap-2 rounded-full border border-white/25 bg-white/5 px-6 text-sm font-semibold text-white hover:border-[#B8F22C] hover:text-[#B8F22C]"
                  >
                    Open Super Admin Portal
                  </button>
                </div>
              </section>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {[
                  { icon: Store, title: 'Sell', desc: 'Independent online stores for physical or digital products with direct payouts.' },
                  { icon: Package, title: 'Manage', desc: 'Inventory, orders, staff permissions, custom domains, and account settings.' },
                  { icon: TrendingUp, title: 'Grow', desc: 'Real analytics, customer management, coupons, and marketing tools.' },
                ].map((c) => {
                  const Icon = c.icon;
                  return (
                    <div key={c.title} className="rounded-2xl border border-[#DCE6DA] bg-white p-6">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#062B16] text-[#B8F22C]">
                        <Icon className="h-5 w-5" />
                      </span>
                      <h3 className="mt-4 text-lg font-extrabold text-[#072415]">{c.title}</h3>
                      <p className="mt-1.5 text-sm text-[#4D695A]">{c.desc}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* MERCHANT DASHBOARD */}
          {tab === 'dashboard' ? (
            <div className="space-y-6">
              <div className="rounded-3xl bg-[#031B0E] p-6 text-white sm:p-8">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#B8F22C]/15 px-3 py-1 text-xs font-semibold text-[#B8F22C]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Launch Banner · Sample Workspace
                </span>
                <h2 className="mt-3 text-2xl font-extrabold sm:text-3xl">Welcome back, {ownerName.split(' ')[0]}</h2>
                <p className="mt-1.5 text-sm text-[#C6D9CD]">
                  Active store: <strong className="text-white">{storeName}</strong> ·{' '}
                  <span className="font-mono text-[#B8F22C]">{subdomain}.bizstorerify.com</span>
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: 'Sample Sales (30d)', value: '₦485,000', icon: TrendingUp },
                  { label: 'Products', value: '24 active', icon: Package },
                  { label: 'Orders', value: '18 open', icon: ShoppingBag },
                  { label: 'Status', value: storeLive ? 'Live' : 'Draft', icon: Globe },
                ].map((s) => {
                  const Icon = s.icon;
                  return (
                    <div key={s.label} className="rounded-2xl border border-[#DCE6DA] bg-white p-5">
                      <div className="flex items-center justify-between text-xs font-medium text-[#4D695A]">
                        <span>{s.label}</span>
                        <Icon className="h-4 w-4 text-[#237B14]" />
                      </div>
                      <p className="mt-3 text-2xl font-extrabold text-[#072415]">{s.value}</p>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: 'My Store & Link', icon: Store, next: 'store' as HubTab },
                  { label: 'Storefront Themes', icon: Palette, next: 'storefront' as HubTab },
                  { label: 'Settings & Profile', icon: Settings, next: 'account' as HubTab },
                  { label: 'Help & Support', icon: LifeBuoy, next: 'account' as HubTab },
                  { label: 'Orders & Invoices', icon: ShoppingBag, next: 'dashboard' as HubTab },
                  { label: 'Categories', icon: Tag, next: 'dashboard' as HubTab },
                  { label: 'Analytics', icon: BarChart3, next: 'dashboard' as HubTab },
                  { label: 'Billing & Plan', icon: CreditCard, next: 'superadmin' as HubTab },
                ].map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      key={tool.label}
                      type="button"
                      onClick={() => setTab(tool.next)}
                      className="flex items-center gap-3 rounded-2xl border border-[#DCE6DA] bg-white p-4 text-left hover:border-[#237B14]"
                    >
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#062B16] text-[#B8F22C]">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="text-sm font-bold text-[#072415]">{tool.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* ONBOARDING & MY STORE */}
          {tab === 'store' ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section className="rounded-3xl border border-[#DCE6DA] bg-white p-6">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#237B14]">
                  <Rocket className="h-4 w-4" /> Store Setup &amp; Subdomain
                </div>
                <div className="mt-4 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#183826]">Store name</label>
                    <input
                      value={storeName}
                      onChange={(e) => {
                        setStoreName(e.target.value);
                        setConfig((p) => ({ ...p, storeName: e.target.value }));
                      }}
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#CFDCCF] bg-[#FAFDF9] px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#183826]">Free subdomain</label>
                    <div className="mt-1.5 flex overflow-hidden rounded-xl border border-[#CFDCCF] bg-[#FAFDF9]">
                      <input
                        value={subdomain}
                        onChange={(e) => setSubdomain(slugify(e.target.value))}
                        className="h-11 flex-1 bg-transparent px-3.5 font-mono text-sm focus:outline-none"
                      />
                      <span className="flex items-center border-l border-[#DCE6DA] bg-[#EFF4EE] px-3 font-mono text-xs text-[#4D695A]">
                        .bizstorerify.com
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              <section className="rounded-3xl border border-[#DCE6DA] bg-white p-6">
                <div className="flex items-center justify-between gap-2">
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${storeLive ? 'bg-[#EFF8ED] text-[#17611F]' : 'bg-amber-50 text-amber-800'}`}>
                    {storeLive ? 'Live Storefront' : 'Draft (Owner Preview)'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setStoreLive((p) => !p)}
                    className="rounded-full border border-[#DCE6DA] px-3.5 py-1.5 text-xs font-semibold text-[#062B16] hover:border-[#062B16]"
                  >
                    {storeLive ? 'Set to Draft' : 'Publish Live'}
                  </button>
                </div>
                <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-[#4D695A]">Frontstore Link</p>
                <p className="mt-1 break-all font-mono text-sm font-bold text-[#062B16]">
                  https://{subdomain || 'my-store'}.bizstorerify.com
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={copyStoreUrl}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#CFDCCF] px-4 text-xs font-semibold"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-[#237B14]" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied!' : 'Copy Store Link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('storefront')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#062B16] px-4 text-xs font-bold text-[#B8F22C]"
                  >
                    Preview Storefront
                  </button>
                </div>
              </section>
            </div>
          ) : null}

          {/* SETTINGS, PROFILE & SUPPORT */}
          {tab === 'account' ? (
            <div className="space-y-6">
              {savedNotice ? (
                <div className="rounded-xl border border-[#BFE0BB] bg-[#EFF8ED] px-4 py-3 text-xs font-bold text-[#17611F]">
                  {savedNotice}
                </div>
              ) : null}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <section className="rounded-3xl border border-[#DCE6DA] bg-white p-6">
                  <h2 className="text-lg font-extrabold text-[#072415]">Business Settings</h2>
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="text-xs font-semibold text-[#183826]">Currency</label>
                      <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#CFDCCF] px-2.5 text-sm">
                        <option>NGN</option><option>GHS</option><option>KES</option><option>USD</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-[#183826]">Timezone</label>
                      <select value={timezone} onChange={(e) => setTimezone(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#CFDCCF] px-2.5 text-sm">
                        <option>Africa/Lagos</option><option>Africa/Accra</option><option>Europe/London</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-[#183826]">Order Prefix</label>
                      <input value={orderPrefix} maxLength={6} onChange={(e) => setOrderPrefix(e.target.value.toUpperCase())} className="mt-1 h-10 w-full rounded-xl border border-[#CFDCCF] px-3 font-mono text-sm uppercase" />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => showSaved('Business settings saved in preview!')}
                    className="mt-4 inline-flex h-10 items-center rounded-full bg-[#B8F22C] px-5 text-xs font-bold text-[#031B0E]"
                  >
                    Save Business Settings
                  </button>
                </section>

                <section className="rounded-3xl border border-[#DCE6DA] bg-white p-6">
                  <h2 className="text-lg font-extrabold text-[#072415]">Account Profile</h2>
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="text-xs font-semibold text-[#183826]">Full name</label>
                      <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#CFDCCF] px-3 text-sm" />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-[#183826]">Phone</label>
                      <input value={ownerPhone} onChange={(e) => setOwnerPhone(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#CFDCCF] px-3 text-sm" />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => showSaved('Account profile saved in preview!')}
                    className="mt-4 inline-flex h-10 items-center rounded-full bg-[#062B16] px-5 text-xs font-bold text-[#B8F22C]"
                  >
                    Save Profile
                  </button>
                </section>
              </div>

              <section className="rounded-3xl border border-[#DCE6DA] bg-white p-6">
                <div className="flex items-center gap-2">
                  <HelpCircle className="h-5 w-5 text-[#237B14]" />
                  <h2 className="text-lg font-extrabold text-[#072415]">Help &amp; Support Center</h2>
                </div>
                <div className="mt-4 space-y-2">
                  {FAQ_LIST.map((f) => {
                    const open = openFaq === f.q;
                    return (
                      <div key={f.q} className="overflow-hidden rounded-xl border border-[#E6EEE5]">
                        <button
                          type="button"
                          onClick={() => setOpenFaq(open ? null : f.q)}
                          className="flex w-full items-center justify-between bg-[#FAFDF9] px-4 py-3 text-left text-sm font-semibold"
                        >
                          <span>{f.q}</span>
                          <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
                        </button>
                        {open ? <p className="border-t border-[#E6EEE5] px-4 py-3 text-xs text-[#4D695A]">{f.a}</p> : null}
                      </div>
                    );
                  })}
                </div>
                <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                  <input
                    value={ticketMsg}
                    onChange={(e) => setTicketMsg(e.target.value)}
                    placeholder="Test sending a support question..."
                    className="h-10 flex-1 rounded-xl border border-[#CFDCCF] px-3 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!ticketMsg.trim()) return;
                      setTicketRef(`BZ-${Math.floor(100000 + Math.random() * 900000)}`);
                      setTicketMsg('');
                    }}
                    className="inline-flex h-10 items-center justify-center rounded-full bg-[#062B16] px-5 text-xs font-bold text-[#B8F22C]"
                  >
                    Submit Ticket
                  </button>
                </div>
                {ticketRef ? (
                  <p className="mt-2 text-xs font-semibold text-[#17611F]">Ticket created in preview: {ticketRef}</p>
                ) : null}
              </section>
            </div>
          ) : null}

          {/* STOREFRONT THEMES */}
          {tab === 'storefront' ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                <aside className="space-y-4 rounded-2xl border border-[#DCE6DA] bg-white p-5 xl:col-span-4">
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[#4D695A]">
                      Customize Theme ({PREMADE_THEME_COUNT} available)
                    </h2>
                    <p className="mt-1 text-sm font-bold text-[#072415]">
                      {PREMADE_STOREFRONT_THEMES.find((p) => p.id === selectedPresetId)?.name ??
                        THEME_PRESETS[themeKey].name}
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    {(
                      [
                        ['primary', 'Primary'],
                        ['secondary', 'Secondary'],
                        ['accent', 'Accent'],
                        ['background', 'Canvas'],
                        ['surface', 'Card'],
                        ['text', 'Text'],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="block text-[11px] font-semibold text-[#183826]">
                        {label}
                        <input
                          type="color"
                          value={config[key] ?? (key === 'surface' ? '#FFFFFF' : key === 'text' ? '#111827' : config.secondary)}
                          onChange={(e) => setConfig((p) => ({ ...p, [key]: e.target.value }))}
                          className="mt-1 h-8 w-full cursor-pointer rounded border border-[#CFDCCF] p-0.5"
                        />
                      </label>
                    ))}
                  </div>
                  <label className="block text-xs font-semibold text-[#183826]">
                    Typography
                    <select
                      value={config.font}
                      onChange={(e) => setConfig((p) => ({ ...p, font: e.target.value as FontKey }))}
                      className="mt-1 h-10 w-full rounded-xl border border-[#CFDCCF] px-3 text-sm"
                    >
                      {FONT_OPTIONS.map((f) => (
                        <option key={f.value} value={f.value}>{f.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-semibold text-[#183826]">
                    Hero Headline
                    <input
                      value={config.heading}
                      onChange={(e) => setConfig((p) => ({ ...p, heading: e.target.value }))}
                      className="mt-1 h-10 w-full rounded-xl border border-[#CFDCCF] px-3 text-sm"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#183826]">
                    Promo Banner
                    <input
                      value={config.promoText}
                      onChange={(e) => setConfig((p) => ({ ...p, promoText: e.target.value }))}
                      className="mt-1 h-10 w-full rounded-xl border border-[#CFDCCF] px-3 text-sm"
                    />
                  </label>
                </aside>
                <section className="overflow-hidden rounded-2xl border border-[#DCE6DA] bg-[#E8EFE7] xl:col-span-8">
                  <div className="flex items-center justify-between border-b border-[#DCE6DA] bg-white px-4 py-2.5">
                    <span className="text-xs font-medium text-[#4D695A]">
                      {PREMADE_STOREFRONT_THEMES.find((p) => p.id === selectedPresetId)?.name ??
                        THEME_PRESETS[themeKey].name}
                    </span>
                    <div className="flex gap-1 rounded-full border border-[#DCE6DA] p-0.5">
                      <button type="button" onClick={() => setViewport('desktop')} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${viewport === 'desktop' ? 'bg-[#062B16] text-[#B8F22C]' : ''}`}>
                        <Monitor className="h-3.5 w-3.5" /> Desktop
                      </button>
                      <button type="button" onClick={() => setViewport('mobile')} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${viewport === 'mobile' ? 'bg-[#062B16] text-[#B8F22C]' : ''}`}>
                        <Smartphone className="h-3.5 w-3.5" /> Mobile
                      </button>
                    </div>
                  </div>
                  <div className="flex justify-center p-4 sm:p-6">
                    <div className={`w-full overflow-hidden bg-white shadow-md ${viewport === 'mobile' ? 'max-w-[380px] rounded-[28px] border-[6px] border-[#031B0E]' : 'rounded-2xl border border-[#CBD8CA]'}`}>
                      <StorefrontPreview themeKey={themeKey} config={config} isMobileViewport={viewport === 'mobile'} />
                    </div>
                  </div>
                </section>
              </div>

              <section className="rounded-2xl border border-[#DCE6DA] bg-white p-5 sm:p-6">
                <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6EEE5] pb-4">
                  <div>
                    <h3 className="text-lg font-extrabold text-[#072415]">
                      {PREMADE_THEME_COUNT} Premade Storefront Themes
                    </h3>
                    <p className="mt-0.5 text-xs text-[#4D695A]">
                      Browse designs across {STOREFRONT_INDUSTRIES.length} business types. Click any theme to preview and customize instantly.
                    </p>
                  </div>
                  <div className="flex w-full max-w-xs items-center gap-2 rounded-xl border border-[#CFDCCF] bg-[#FAFDF9] px-3 py-2">
                    <Search className="h-4 w-4 shrink-0 text-[#6F897A]" />
                    <input
                      type="search"
                      value={themeSearch}
                      onChange={(e) => {
                        setThemeSearch(e.target.value);
                        if (e.target.value.trim() && themeIndustry === 'Featured') {
                          setThemeIndustry('All');
                        }
                      }}
                      placeholder="Search themes or business type..."
                      className="w-full bg-transparent text-xs focus:outline-none"
                    />
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {['Featured', 'All', ...STOREFRONT_INDUSTRIES].map((ind) => {
                    const active = themeIndustry === ind;
                    return (
                      <button
                        key={ind}
                        type="button"
                        onClick={() => setThemeIndustry(ind)}
                        className={`whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                          active ? 'bg-[#062B16] text-[#B8F22C]' : 'bg-[#F2F6F1] text-[#355342] hover:bg-[#E4ECE2]'
                        }`}
                      >
                        {ind === 'All' ? `All (${PREMADE_THEME_COUNT})` : ind}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {filteredGalleryThemes.map((preset) => {
                    const active = preset.id === selectedPresetId;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPremadeTheme(preset)}
                        className={`flex flex-col overflow-hidden rounded-xl border text-left transition-colors ${
                          active ? 'border-[#062B16] ring-1 ring-[#062B16]' : 'border-[#DCE6DA] hover:border-[#7B9E87]'
                        }`}
                      >
                        <ThemeThumbnail preset={preset} />
                        <div className="p-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-sm font-bold text-[#072415]">{preset.name}</p>
                            <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/10" style={{ backgroundColor: preset.colors.primary }} />
                          </div>
                          <p className="text-[11px] text-[#5A7566]">{preset.industry}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          ) : null}

          {/* SUPER ADMIN PORTAL */}
          {tab === 'superadmin' ? (
            <div className="space-y-6">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['overview', 'Overview'],
                    ['users', 'Registered Users'],
                    ['merchants', 'Merchants'],
                    ['plans', 'Plans & Subs'],
                    ['financials', 'Financials'],
                    ['settings', 'Settings'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setAdminTab(id)}
                    className={`rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                      adminTab === id
                        ? 'bg-[#062B16] text-[#B8F22C]'
                        : 'border border-[#DCE6DA] bg-white text-[#4D695A] hover:border-[#062B16]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {adminTab === 'users' ? (
                <section className="rounded-3xl border border-[#DCE6DA] bg-white p-6">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#072415]">
                        <UserCheck className="h-5 w-5 text-[#237B14]" /> Registered Users (Sample)
                      </h2>
                      <p className="text-xs text-[#4D695A]">Every registered account including email, verification, store link, and plan.</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6F897A]" />
                        <input
                          value={userSearch}
                          onChange={(e) => setUserSearch(e.target.value)}
                          placeholder="Search name, email, store..."
                          className="h-9 rounded-full border border-[#CFDCCF] bg-[#FAFDF9] pl-8 pr-3 text-xs"
                        />
                      </div>
                      <select
                        value={userFilter}
                        onChange={(e) => setUserFilter(e.target.value as 'all' | 'has_store' | 'no_store')}
                        className="h-9 rounded-full border border-[#CFDCCF] bg-white px-3 text-xs font-semibold"
                      >
                        <option value="all">All users</option>
                        <option value="has_store">Has store</option>
                        <option value="no_store">No store yet</option>
                      </select>
                    </div>
                  </div>
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#E6EEE5] text-[11px] uppercase tracking-wider text-[#5A7566]">
                        <tr>
                          <th className="py-2.5 pr-4">User</th>
                          <th className="py-2.5 pr-4">Email</th>
                          <th className="py-2.5 pr-4">Store &amp; Link</th>
                          <th className="py-2.5 pr-4">Plan</th>
                          <th className="py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF3ED]">
                        {filteredUsers.map((u) => (
                          <tr key={u.email}>
                            <td className="py-3 pr-4 font-bold text-[#072415]">{u.name}</td>
                            <td className="py-3 pr-4 text-[#4D695A]">{u.email}</td>
                            <td className="py-3 pr-4">
                              {u.storeUrl ? (
                                <div>
                                  <p className="font-semibold text-[#072415]">{u.storeName}</p>
                                  <p className="font-mono text-[11px] text-[#237B14]">{u.storeUrl}</p>
                                </div>
                              ) : (
                                <span className="text-[#7D9687]">No store created yet</span>
                              )}
                            </td>
                            <td className="py-3 pr-4 font-medium">{u.plan ?? '—'}</td>
                            <td className="py-3">
                              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${u.verified ? 'bg-[#EFF8ED] text-[#17611F]' : 'bg-amber-50 text-amber-800'}`}>
                                {u.verified ? 'Verified' : 'Unverified'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              ) : adminTab === 'plans' ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {SAMPLE_PLANS.map((p) => (
                    <div key={p.code} className="rounded-2xl border border-[#DCE6DA] bg-white p-5">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#237B14]">{p.name}</p>
                      <p className="mt-2 text-2xl font-extrabold text-[#072415]">{p.monthly}<span className="text-xs font-medium text-[#5A7566]">/mo</span></p>
                      <p className="mt-1 text-xs text-[#4D695A]">{p.desc}</p>
                      <ul className="mt-4 space-y-1 text-xs text-[#072415]">
                        <li>Products: <strong>{p.products}</strong></li>
                        <li>Staff: <strong>{p.staff}</strong></li>
                        <li>Custom domains: <strong>{p.domains}</strong></li>
                      </ul>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    { label: 'Registered Users', value: '61', icon: Users },
                    { label: 'Total Merchants', value: '48', icon: Store },
                    { label: 'Monthly Recurring Rev', value: '₦1,245,000', icon: TrendingUp },
                    { label: 'Active Subscriptions', value: '41', icon: ShieldCheck },
                  ].map((k) => {
                    const Icon = k.icon;
                    return (
                      <div key={k.label} className="rounded-2xl border border-[#DCE6DA] bg-white p-5">
                        <div className="flex items-center justify-between text-xs text-[#4D695A]">
                          <span>{k.label}</span>
                          <Icon className="h-4 w-4 text-[#237B14]" />
                        </div>
                        <p className="mt-3 text-2xl font-extrabold text-[#072415]">{k.value}</p>
                        <p className="mt-1 text-[11px] text-[#5A7566]">Sample preview metric</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}
        </main>
      </div>

      {/* Mobile Footer Nav */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-white/10 bg-[#031B0E] px-1 py-2 text-white lg:hidden"
      >
        {[
          { label: 'Home', icon: Home, id: 'home' as HubTab },
          { label: 'Dash', icon: LayoutDashboard, id: 'dashboard' as HubTab },
          { label: 'Store', icon: Store, id: 'store' as HubTab },
          { label: 'Admin', icon: ShieldCheck, id: 'superadmin' as HubTab },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-semibold ${
                active ? 'bg-[#B8F22C] text-[#031B0E]' : 'text-[#C6D9CD]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-semibold text-[#C6D9CD]"
        >
          <Menu className="h-4 w-4" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
