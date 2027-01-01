"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  Globe,
  HelpCircle,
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
  User,
  Users,
  X,
} from "lucide-react";
import { BizstorerifyLogo } from "@/components/brand/bizstorerify-logo";
import { ThemeThumbnail } from "@/components/storefront/theme-thumbnail";
import {
  PREMADE_STOREFRONT_THEMES,
  PREMADE_THEME_COUNT,
  STOREFRONT_INDUSTRIES,
  type PremadeThemePreset,
} from "@/config/storefront-theme-catalog";

type PreviewTab =
  | "dashboard"
  | "onboarding"
  | "store"
  | "settings"
  | "profile"
  | "support"
  | "storefront";

const NAV_ITEMS: Array<{
  id: PreviewTab;
  label: string;
  description: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: "dashboard", label: "Dashboard", description: "Overview & checklist", icon: LayoutDashboard },
  { id: "onboarding", label: "Store Setup", description: "Create a new store", icon: Rocket },
  { id: "store", label: "My Store", description: "Link & live status", icon: Store },
  { id: "storefront", label: "Storefront Preview", description: "Desktop & mobile view", icon: Eye },
  { id: "settings", label: "Business Settings", description: "Currency, prefix & brand", icon: Settings },
  { id: "profile", label: "Account Profile", description: "Name, phone & email", icon: User },
  { id: "support", label: "Help & Support", description: "FAQs & support desk", icon: LifeBuoy },
];

const FAQ_ITEMS = [
  {
    q: "How do I publish my new store so customers can visit it?",
    a: "Open My Store, review your storefront preview link, and switch visibility from Draft to Live. Draft stores remain previewable by signed-in store owners.",
    category: "Store Setup",
  },
  {
    q: "Can I connect my own custom domain name?",
    a: "Yes. Every store starts with a free bizstorerify.com subdomain and can connect a verified custom domain inside Business Settings → Domains.",
    category: "Domains",
  },
  {
    q: "Where do customer payments go?",
    a: "Bizstorerify supports direct merchant-owned payouts. You configure your own gateway credentials inside Commerce Settings so funds settle directly to your business.",
    category: "Payments",
  },
  {
    q: "How do I update my account profile or business name?",
    a: "Use Account Profile to update your personal display name, phone number, and locale. Use Business Settings to edit your store name, order prefix (BZ), currency, and timezone.",
    category: "Account",
  },
  {
    q: "Can I invite staff members with limited permissions?",
    a: "Yes. From the Team & Staff module you can invite collaborators with role-based access to products, inventory, orders, or analytics.",
    category: "Team",
  },
];

const STORE_TOOLS = [
  { label: "Products", desc: "Physical & digital catalog", count: "24 items", icon: Package },
  { label: "Storefront Builder", desc: "Themes, hero & sections", count: "Live draft", icon: Palette },
  { label: "Orders", desc: "Fulfillment & receipts", count: "18 active", icon: ShoppingBag },
  { label: "Categories", desc: "Collections & tags", count: "6 groups", icon: Tag },
  { label: "Customers", desc: "Profiles & history", count: "142 total", icon: Users },
  { label: "Analytics", desc: "Revenue & conversion", count: "+18.4%", icon: BarChart3 },
  { label: "Domains", desc: "Subdomain & custom SSL", count: "Verified", icon: Globe },
  { label: "Billing & Plan", desc: "Growth plan active", count: "₦25,000/mo", icon: CreditCard },
];

function slugifySubdomain(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

export function PreviewHubClient({ supabaseConfigured }: { supabaseConfigured: boolean }) {
  const [activeTab, setActiveTab] = useState<PreviewTab>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Interactive sample state — strictly local, never touches database
  const [storeName, setStoreName] = useState("Kola Studio");
  const [subdomain, setSubdomain] = useState("kola-studio");
  const [storeTagline, setStoreTagline] = useState("Curated Nigerian fashion, leather goods, and home scents.");
  const [storeLive, setStoreLive] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);

  // Onboarding sample state
  const [onbBusiness, setOnbBusiness] = useState("");
  const [onbSubdomain, setOnbSubdomain] = useState("");
  const [onbSubEdited, setOnbSubEdited] = useState(false);
  const [onbCountry, setOnbCountry] = useState("NG");
  const [onbCurrency, setOnbCurrency] = useState("NGN");
  const [onbSaved, setOnbSaved] = useState(false);

  // Business settings sample state
  const [bizEmail, setBizEmail] = useState("hello@kola-studio.example.com");
  const [bizPhone, setBizPhone] = useState("+234 800 000 0101");
  const [bizCurrency, setBizCurrency] = useState("NGN");
  const [bizTimezone, setBizTimezone] = useState("Africa/Lagos");
  const [orderPrefix, setOrderPrefix] = useState("BZ");
  const [settingsSaved, setSettingsSaved] = useState(false);

  // Account profile sample state
  const [fullName, setFullName] = useState("Adaeze Okonkwo");
  const [profilePhone, setProfilePhone] = useState("+234 800 000 0101");
  const [locale, setLocale] = useState("en-NG");
  const [profileSaved, setProfileSaved] = useState(false);

  // Storefront preview state
  const [selectedThemeId, setSelectedThemeId] = useState(
    PREMADE_STOREFRONT_THEMES[0]?.id ?? "sand-espresso-atelier",
  );
  const [themeSearch, setThemeSearch] = useState("");
  const [themeIndustry, setThemeIndustry] = useState<string>("Featured");
  const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">("desktop");

  // Support sample state
  const [faqQuery, setFaqQuery] = useState("");
  const [openFaq, setOpenFaq] = useState<string | null>(FAQ_ITEMS[0]?.q ?? null);
  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketCategory, setTicketCategory] = useState("Store Setup");
  const [ticketMessage, setTicketMessage] = useState("");
  const [ticketRef, setTicketRef] = useState<string | null>(null);

  const selectedPreset: PremadeThemePreset =
    PREMADE_STOREFRONT_THEMES.find((t) => t.id === selectedThemeId) ??
    PREMADE_STOREFRONT_THEMES[0]!;

  const filteredPreviewThemes = useMemo(() => {
    const q = themeSearch.trim().toLowerCase();
    return PREMADE_STOREFRONT_THEMES.filter((preset) => {
      if (themeIndustry === "Featured" && !q) return Boolean(preset.featured);
      if (themeIndustry !== "All" && themeIndustry !== "Featured" && preset.industry !== themeIndustry) {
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

  const selectedTheme = {
    id: selectedPreset.id,
    name: selectedPreset.name,
    primary: selectedPreset.colors.primary,
    secondary: selectedPreset.colors.secondary,
    accent: selectedPreset.colors.accent,
    canvas: selectedPreset.colors.background,
    surface: selectedPreset.colors.surface,
    text: selectedPreset.colors.text,
    tagline: selectedPreset.tagline,
    industry: selectedPreset.industry,
    archetype: selectedPreset.archetype,
    bottomNavStyle: selectedPreset.bottomNavStyle,
  };
  const fullStoreUrl = `https://${subdomain || "my-store"}.bizstorerify.com`;

  const filteredFaqs = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    if (!q) return FAQ_ITEMS;
    return FAQ_ITEMS.filter(
      (item) =>
        item.q.toLowerCase().includes(q) ||
        item.a.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q),
    );
  }, [faqQuery]);

  async function handleCopyStoreLink() {
    try {
      await navigator.clipboard.writeText(fullStoreUrl);
    } catch {
      // Clipboard may be blocked in restricted preview iframes; still confirm visually.
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  }

  function handleSelectTab(next: PreviewTab) {
    setActiveTab(next);
    setMobileMenuOpen(false);
  }

  function handleOnboardingSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = slugifySubdomain(onbSubdomain || onbBusiness);
    if (!onbBusiness.trim() || !cleaned) return;
    setStoreName(onbBusiness.trim());
    setSubdomain(cleaned);
    setBizCurrency(onbCurrency);
    setStoreLive(false);
    setOnbSaved(true);
  }

  function handleSettingsSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSettingsSaved(true);
    setTimeout(() => setSettingsSaved(false), 2600);
  }

  function handleProfileSubmit(e: React.FormEvent) {
    e.preventDefault();
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2600);
  }

  function handleSupportSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketMessage.trim()) return;
    const code = Math.floor(100000 + Math.random() * 900000);
    setTicketRef(`BZ-${code}`);
    setTicketSubject("");
    setTicketMessage("");
  }

  return (
    <div className="min-h-screen bg-[#F6F8F5] text-[#072415] lg:flex">
      {/* Persistent Desktop Sidebar — matches real Bizstorerify merchant shell */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col bg-[#031B0E] text-white">
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
          <Link href="/" className="rounded-md focus-visible:outline-2 focus-visible:outline-[#B8F22C]">
            <BizstorerifyLogo tone="dark" size="sm" />
          </Link>
        </div>

        <div className="px-4 pt-4 pb-2">
          <div className="rounded-2xl border border-[#B8F22C]/25 bg-[#062B16] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-bold text-white">{storeName}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                  storeLive
                    ? "bg-[#B8F22C] text-[#031B0E]"
                    : "bg-white/15 text-[#D5E4DA]"
                }`}
              >
                {storeLive ? "Live" : "Draft"}
              </span>
            </div>
            <p className="mt-1 truncate font-mono text-[11px] text-[#9BB7A6]">
              {subdomain || "my-store"}.bizstorerify.com
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2" aria-label="Preview navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#B8F22C] text-[#031B0E] font-bold"
                    : "text-[#D5E4DA] hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}

          <div className="pt-4">
            <p className="px-3.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#84A390]">
              Switch Preview
            </p>
            <Link
              href="/superadminportal"
              className="flex w-full items-center gap-3 rounded-xl border border-white/12 bg-white/5 px-3.5 py-2.5 text-sm font-medium text-[#E5F0E8] transition-colors hover:border-[#B8F22C]/50 hover:text-[#B8F22C]"
            >
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#B8F22C]" />
              <span className="truncate">Super Admin Portal</span>
            </Link>
            <Link
              href="/"
              className="mt-1 flex w-full items-center gap-3 rounded-xl px-3.5 py-2 text-xs font-medium text-[#9BB7A6] transition-colors hover:bg-white/8 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
              <span>Marketing Home</span>
            </Link>
          </div>
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="rounded-xl bg-white/8 px-3 py-2.5 text-[11px] leading-relaxed text-[#C6D9CD]">
            <p className="font-semibold text-[#B8F22C]">Interactive Preview</p>
            <p className="mt-0.5">
              Sample data only — preview every merchant screen before pushing to GitHub.
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[82vw] flex-col bg-[#031B0E] p-4 text-white">
            <div className="mb-4 flex items-center justify-between">
              <BizstorerifyLogo tone="dark" size="sm" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectTab(item.id)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${
                      active
                        ? "bg-[#B8F22C] font-bold text-[#031B0E]"
                        : "text-[#D5E4DA] hover:bg-white/10"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
              <Link
                href="/superadminportal"
                className="mt-3 flex w-full items-center gap-3 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm font-medium text-[#B8F22C]"
              >
                <ShieldCheck className="h-4 w-4" />
                Super Admin Portal
              </Link>
              <Link
                href="/"
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs text-[#9BB7A6]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Homepage
              </Link>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        {/* Top Sample Mode Strip */}
        <div className="border-b border-[#D2E6CE] bg-[#ECF5EB] px-4 py-2 text-xs text-[#174A1C] sm:px-6">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#237B14]" />
              <span>
                <strong className="font-semibold">AI Studio Interactive Preview:</strong>{" "}
                Using sample data so you can inspect and test every merchant workflow right here before pushing to GitHub.
              </span>
            </div>
            <div className="flex items-center gap-2">
              {supabaseConfigured ? (
                <Link
                  href="/dashboard"
                  className="font-semibold underline underline-offset-2 hover:text-[#062B16]"
                >
                  Open Live Dashboard
                </Link>
              ) : (
                <Link
                  href="/login"
                  className="font-semibold underline underline-offset-2 hover:text-[#062B16]"
                >
                  Sign In Screen
                </Link>
              )}
              <span className="text-[#7FA682]">·</span>
              <Link
                href="/superadminportal"
                className="font-semibold underline underline-offset-2 hover:text-[#062B16]"
              >
                Super Admin Portal
              </Link>
            </div>
          </div>
        </div>

        {/* Sticky Top Header */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[#DCE6DA] bg-white/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#DCE6DA] text-[#072415] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-display text-lg font-extrabold tracking-tight text-[#072415]">
                {NAV_ITEMS.find((n) => n.id === activeTab)?.label}
              </h1>
              <p className="hidden truncate text-xs text-[#4D695A] sm:block">
                {NAV_ITEMS.find((n) => n.id === activeTab)?.description}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyStoreLink}
              className="hidden h-9 items-center gap-1.5 rounded-full border border-[#DCE6DA] bg-[#F6F8F5] px-3.5 text-xs font-semibold text-[#072415] transition-colors hover:border-[#237B14] sm:inline-flex"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5 text-[#237B14]" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedLink ? "Link copied" : "Copy store link"}</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab("storefront")}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#062B16] px-4 text-xs font-bold text-[#B8F22C] transition-colors hover:bg-[#0B3E21]"
            >
              <Eye className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Preview Store</span>
              <span className="sm:hidden">Preview</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 pb-24 sm:p-6 lg:p-8 lg:pb-12">
          {/* 1. DASHBOARD */}
          {activeTab === "dashboard" ? (
            <div className="space-y-6">
              <div className="overflow-hidden rounded-3xl bg-[#031B0E] p-6 text-white sm:p-8">
                <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#B8F22C]/15 px-3 py-1 text-xs font-semibold text-[#B8F22C]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Store ready to grow · Sample Merchant Workspace
                    </span>
                    <h2 className="mt-3 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
                      Welcome back, {fullName.split(" ")[0]}
                    </h2>
                    <p className="mt-1.5 max-w-xl text-sm text-[#C6D9CD]">
                      Your store <strong className="text-white">{storeName}</strong> is set up at{" "}
                      <span className="font-mono text-[#B8F22C]">{subdomain}.bizstorerify.com</span>.
                      Use the tabs on the left to preview onboarding, store link sharing, profile editing, business settings, and support.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleSelectTab("store")}
                      className="inline-flex h-10 items-center gap-2 rounded-full bg-[#B8F22C] px-5 text-xs font-bold text-[#031B0E] transition-colors hover:bg-[#A7E31B]"
                    >
                      <Store className="h-3.5 w-3.5" />
                      Manage My Store
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectTab("onboarding")}
                      className="inline-flex h-10 items-center gap-2 rounded-full border border-white/25 bg-white/5 px-5 text-xs font-semibold text-white transition-colors hover:border-[#B8F22C] hover:text-[#B8F22C]"
                    >
                      <Rocket className="h-3.5 w-3.5" />
                      Test Store Setup
                    </button>
                  </div>
                </div>
              </div>

              {/* KPI Grid */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: "Sample Sales (30d)", value: "₦485,000", note: "+18.4% vs prior month", icon: TrendingUp },
                  { label: "Active Products", value: "24", note: "4 digital · 20 physical", icon: Package },
                  { label: "Open Orders", value: "18", note: "3 awaiting dispatch", icon: ShoppingBag },
                  { label: "Store Status", value: storeLive ? "Live" : "Draft", note: `${bizCurrency} · Prefix ${orderPrefix}`, icon: Globe },
                ].map((stat) => {
                  const Icon = stat.icon;
                  return (
                    <div
                      key={stat.label}
                      className="rounded-2xl border border-[#DCE6DA] bg-white p-5 shadow-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-[#4D695A]">{stat.label}</span>
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#ECF5EB] text-[#237B14]">
                          <Icon className="h-4 w-4" />
                        </span>
                      </div>
                      <p className="mt-3 font-display text-2xl font-extrabold text-[#072415]">
                        {stat.value}
                      </p>
                      <p className="mt-1 text-xs text-[#5A7566]">{stat.note}</p>
                    </div>
                  );
                })}
              </div>

              {/* Launch Checklist + Tools */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <section className="rounded-2xl border border-[#DCE6DA] bg-white p-6 lg:col-span-5">
                  <h3 className="font-display text-base font-bold text-[#072415]">
                    Store Launch Checklist
                  </h3>
                  <p className="mt-1 text-xs text-[#4D695A]">
                    Click any step to preview the corresponding merchant screen.
                  </p>
                  <div className="mt-4 space-y-2.5">
                    {[
                      { label: "Create store & claim subdomain", done: true, tab: "onboarding" as PreviewTab },
                      { label: "Review & share storefront link", done: true, tab: "store" as PreviewTab },
                      { label: "Set currency, timezone & BZ prefix", done: true, tab: "settings" as PreviewTab },
                      { label: "Complete merchant account profile", done: true, tab: "profile" as PreviewTab },
                      { label: "Preview storefront theme & mobile view", done: storeLive, tab: "storefront" as PreviewTab },
                      { label: "Test Help & Support ticket flow", done: false, tab: "support" as PreviewTab },
                    ].map((step) => (
                      <button
                        key={step.label}
                        type="button"
                        onClick={() => handleSelectTab(step.tab)}
                        className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#E6EEE5] bg-[#FAFDF9] px-3.5 py-2.5 text-left text-xs font-medium text-[#072415] transition-colors hover:border-[#237B14]"
                      >
                        <span className="flex items-center gap-2.5">
                          <CheckCircle2
                            className={`h-4 w-4 shrink-0 ${
                              step.done ? "text-[#237B14]" : "text-[#B5C6B8]"
                            }`}
                          />
                          <span>{step.label}</span>
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#6F897A]" />
                      </button>
                    ))}
                  </div>
                </section>

                <section className="rounded-2xl border border-[#DCE6DA] bg-white p-6 lg:col-span-7">
                  <h3 className="font-display text-base font-bold text-[#072415]">Store Tools</h3>
                  <p className="mt-1 text-xs text-[#4D695A]">
                    Every module included in the Bizstorerify merchant workspace.
                  </p>
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {STORE_TOOLS.map((tool) => {
                      const Icon = tool.icon;
                      return (
                        <div
                          key={tool.label}
                          className="flex items-start gap-3 rounded-xl border border-[#E6EEE5] bg-[#FAFDF9] p-3.5"
                        >
                          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#062B16] text-[#B8F22C]">
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-[#072415]">{tool.label}</p>
                            <p className="text-xs text-[#5A7566]">{tool.desc}</p>
                            <p className="mt-1 font-mono text-[11px] font-semibold text-[#237B14]">
                              {tool.count}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            </div>
          ) : null}

          {/* 2. ONBOARDING / STORE SETUP */}
          {activeTab === "onboarding" ? (
            <div className="mx-auto max-w-2xl">
              <div className="rounded-3xl border border-[#DCE6DA] bg-white p-6 shadow-xs sm:p-8">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#237B14]">
                  Merchant Onboarding
                </p>
                <h2 className="mt-2 font-display text-2xl font-extrabold text-[#072415]">
                  Create and launch your online store
                </h2>
                <p className="mt-1.5 text-sm text-[#4D695A]">
                  Matches the upgraded Bizstorerify onboarding flow with live subdomain preview, reserved-word protection, and immediate draft store access.
                </p>

                {onbSaved ? (
                  <div className="mt-5 rounded-2xl border border-[#BFE0BB] bg-[#EFF8ED] p-4 text-sm text-[#103D1A]">
                    <p className="font-bold">Store created in preview!</p>
                    <p className="mt-1 text-xs">
                      <strong>{storeName}</strong> is now active in this preview as a draft store at{" "}
                      <span className="font-mono font-semibold">{fullStoreUrl}</span>.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleSelectTab("store")}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#062B16] px-4 text-xs font-bold text-[#B8F22C]"
                      >
                        Open My Store
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectTab("storefront")}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#237B14]/30 bg-white px-4 text-xs font-semibold text-[#062B16]"
                      >
                        Preview Storefront
                      </button>
                    </div>
                  </div>
                ) : null}

                <form onSubmit={handleOnboardingSubmit} className="mt-6 space-y-4">
                  <div>
                    <label htmlFor="onb-business" className="block text-xs font-semibold text-[#183826]">
                      Business or store name
                    </label>
                    <input
                      id="onb-business"
                      type="text"
                      required
                      value={onbBusiness}
                      onChange={(e) => {
                        const val = e.target.value;
                        setOnbBusiness(val);
                        if (!onbSubEdited) setOnbSubdomain(slugifySubdomain(val));
                        setOnbSaved(false);
                      }}
                      placeholder="e.g. Zuri Skincare Studio"
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#CFDCCF] bg-[#FAFDF9] px-3.5 text-sm text-[#072415] focus:border-[#237B14] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="onb-sub" className="block text-xs font-semibold text-[#183826]">
                      Free store web address
                    </label>
                    <div className="mt-1.5 flex overflow-hidden rounded-xl border border-[#CFDCCF] bg-[#FAFDF9] focus-within:border-[#237B14]">
                      <input
                        id="onb-sub"
                        type="text"
                        required
                        value={onbSubdomain}
                        onChange={(e) => {
                          setOnbSubEdited(true);
                          setOnbSubdomain(slugifySubdomain(e.target.value));
                          setOnbSaved(false);
                        }}
                        placeholder="zuri-skincare"
                        className="h-11 flex-1 bg-transparent px-3.5 font-mono text-sm text-[#072415] focus:outline-none"
                      />
                      <span className="flex items-center border-l border-[#DCE6DA] bg-[#EFF4EE] px-3 font-mono text-xs text-[#4D695A]">
                        .bizstorerify.com
                      </span>
                    </div>
                    <p className="mt-2 rounded-xl bg-[#F2F7F1] px-3 py-2 text-xs text-[#2D5536]">
                      Live storefront link preview:{" "}
                      <strong className="font-mono text-[#062B16]">
                        https://{onbSubdomain || "your-store"}.bizstorerify.com
                      </strong>
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="onb-country" className="block text-xs font-semibold text-[#183826]">
                        Country
                      </label>
                      <select
                        id="onb-country"
                        value={onbCountry}
                        onChange={(e) => setOnbCountry(e.target.value)}
                        className="mt-1.5 h-11 w-full rounded-xl border border-[#CFDCCF] bg-[#FAFDF9] px-3 text-sm text-[#072415]"
                      >
                        <option value="NG">Nigeria (NG)</option>
                        <option value="GH">Ghana (GH)</option>
                        <option value="KE">Kenya (KE)</option>
                        <option value="GB">United Kingdom (GB)</option>
                        <option value="US">United States (US)</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="onb-currency" className="block text-xs font-semibold text-[#183826]">
                        Primary currency
                      </label>
                      <select
                        id="onb-currency"
                        value={onbCurrency}
                        onChange={(e) => setOnbCurrency(e.target.value)}
                        className="mt-1.5 h-11 w-full rounded-xl border border-[#CFDCCF] bg-[#FAFDF9] px-3 text-sm text-[#072415]"
                      >
                        <option value="NGN">Nigerian Naira (NGN)</option>
                        <option value="GHS">Ghanaian Cedi (GHS)</option>
                        <option value="KES">Kenyan Shilling (KES)</option>
                        <option value="GBP">British Pound (GBP)</option>
                        <option value="USD">US Dollar (USD)</option>
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#B8F22C] px-6 text-sm font-bold text-[#031B0E] transition-colors hover:bg-[#A7E31B]"
                  >
                    <span>Create My Store (Preview)</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              </div>
            </div>
          ) : null}

          {/* 3. MY STORE */}
          {activeTab === "store" ? (
            <div className="space-y-6">
              <div className="rounded-3xl border border-[#DCE6DA] bg-white p-6 shadow-xs sm:p-8">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                        storeLive
                          ? "bg-[#EFF8ED] text-[#17611F]"
                          : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          storeLive ? "bg-[#237B14]" : "bg-amber-500"
                        }`}
                      />
                      {storeLive ? "Published & Live" : "Draft (Owner Preview Only)"}
                    </span>
                    <h2 className="mt-3 font-display text-2xl font-extrabold text-[#072415]">
                      {storeName}
                    </h2>
                    <p className="mt-1 text-sm text-[#4D695A]">{storeTagline}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setStoreLive((prev) => !prev)}
                    className="inline-flex h-10 shrink-0 items-center justify-center rounded-full border border-[#062B16]/20 bg-[#F6F8F5] px-5 text-xs font-bold text-[#062B16] transition-colors hover:border-[#062B16]"
                  >
                    {storeLive ? "Switch to Draft" : "Publish Store Live"}
                  </button>
                </div>

                <div className="mt-6 rounded-2xl border border-[#DCE6DA] bg-[#FAFDF9] p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4D695A]">
                    Your Frontstore Link
                  </p>
                  <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <span className="truncate font-mono text-sm font-bold text-[#062B16]">
                      {fullStoreUrl}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleCopyStoreLink}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#CFDCCF] bg-white px-4 text-xs font-semibold text-[#072415] transition-colors hover:border-[#237B14]"
                      >
                        {copiedLink ? <Check className="h-3.5 w-3.5 text-[#237B14]" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedLink ? "Copied!" : "Copy Store Link"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectTab("storefront")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#062B16] px-4 text-xs font-bold text-[#B8F22C] transition-colors hover:bg-[#0B3E21]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Preview Storefront
                      </button>
                    </div>
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {[
                    { title: "Theme Preset", value: selectedTheme.name, action: () => handleSelectTab("storefront"), actionLabel: "Customize" },
                    { title: "Order Prefix", value: `${orderPrefix}-00042`, action: () => handleSelectTab("settings"), actionLabel: "Edit Settings" },
                    { title: "Primary Currency", value: `${bizCurrency} · ${bizTimezone}`, action: () => handleSelectTab("settings"), actionLabel: "Change" },
                  ].map((card) => (
                    <div key={card.title} className="rounded-2xl border border-[#E6EEE5] p-4">
                      <p className="text-xs text-[#5A7566]">{card.title}</p>
                      <p className="mt-1 font-display text-base font-bold text-[#072415]">{card.value}</p>
                      <button
                        type="button"
                        onClick={card.action}
                        className="mt-2 text-xs font-semibold text-[#237B14] hover:underline"
                      >
                        {card.actionLabel} →
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {/* 4. STOREFRONT PREVIEW */}
          {activeTab === "storefront" ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                <aside className="space-y-4 rounded-2xl border border-[#DCE6DA] bg-white p-5 xl:col-span-4">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#072415]">
                      {selectedTheme.name}
                    </h2>
                    <p className="text-xs text-[#5A7566]">
                      {selectedTheme.industry} · {PREMADE_THEME_COUNT} total themes
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {[
                      selectedTheme.primary,
                      selectedTheme.secondary,
                      selectedTheme.accent,
                      selectedTheme.canvas,
                    ].map((hex) => (
                      <span
                        key={hex}
                        className="h-6 w-6 rounded-full border border-black/10"
                        style={{ backgroundColor: hex }}
                        title={hex}
                      />
                    ))}
                  </div>
                  <div>
                    <label htmlFor="sf-name" className="block text-xs font-semibold text-[#183826]">
                      Store title
                    </label>
                    <input
                      id="sf-name"
                      type="text"
                      value={storeName}
                      onChange={(e) => setStoreName(e.target.value)}
                      className="mt-1 h-10 w-full rounded-xl border border-[#CFDCCF] px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="sf-tag" className="block text-xs font-semibold text-[#183826]">
                      Hero tagline
                    </label>
                    <textarea
                      id="sf-tag"
                      rows={3}
                      value={storeTagline}
                      onChange={(e) => setStoreTagline(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#CFDCCF] p-3 text-sm"
                    />
                  </div>
                  <p className="rounded-xl bg-[#F6F8F5] p-3 text-xs leading-relaxed text-[#4D695A]">
                    Pick any design from the {PREMADE_THEME_COUNT}-theme gallery below to preview how your store looks across desktop and mobile before publishing live.
                  </p>
                </aside>

                <section className="overflow-hidden rounded-2xl border border-[#DCE6DA] bg-[#E8EFE7] xl:col-span-8">
                  <div className="flex items-center justify-between border-b border-[#DCE6DA] bg-white px-4 py-2.5">
                    <span className="truncate font-mono text-xs text-[#4D695A]">{fullStoreUrl}</span>
                    <div className="flex items-center gap-1 rounded-full border border-[#DCE6DA] bg-[#F6F8F5] p-0.5">
                      <button
                        type="button"
                        onClick={() => setPreviewViewport("desktop")}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                          previewViewport === "desktop" ? "bg-[#062B16] text-[#B8F22C]" : "text-[#4D695A]"
                        }`}
                      >
                        <Monitor className="h-3.5 w-3.5" /> Desktop
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewViewport("mobile")}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                          previewViewport === "mobile" ? "bg-[#062B16] text-[#B8F22C]" : "text-[#4D695A]"
                        }`}
                      >
                        <Smartphone className="h-3.5 w-3.5" /> Mobile
                      </button>
                    </div>
                  </div>

                  <div className="flex justify-center p-4 sm:p-6">
                    <div
                      className={`w-full overflow-hidden shadow-lg transition-all ${
                        previewViewport === "mobile"
                          ? "max-w-[360px] rounded-[28px] border-[6px] border-[#0A1D12]"
                          : "rounded-2xl border border-[#CBD8CA]"
                      }`}
                      style={{ backgroundColor: selectedTheme.canvas, color: selectedTheme.text }}
                    >
                      <div
                        className="flex items-center justify-between px-5 py-3 text-white"
                        style={{ backgroundColor: selectedTheme.primary }}
                      >
                        <span className="font-display text-sm font-extrabold">{storeName}</span>
                        <span
                          className="rounded-full px-3 py-1 text-[11px] font-bold"
                          style={{ backgroundColor: selectedTheme.accent, color: selectedTheme.primary }}
                        >
                          Cart (2)
                        </span>
                      </div>
                      <div
                        className={`m-4 rounded-2xl p-6 ${
                          selectedTheme.archetype === "luxury-jewelry" ? "text-center" : ""
                        }`}
                        style={{
                          background:
                            selectedTheme.archetype === "creator-violet" ||
                            selectedTheme.archetype === "fintech-clean"
                              ? `linear-gradient(135deg, ${selectedTheme.primary} 0%, ${selectedTheme.secondary} 100%)`
                              : `${selectedTheme.accent}30`,
                          color:
                            selectedTheme.archetype === "creator-violet" ||
                            selectedTheme.archetype === "fintech-clean"
                              ? "#FFFFFF"
                              : selectedTheme.text,
                        }}
                      >
                        <p className="text-[11px] font-semibold opacity-80">
                          {selectedPreset.defaultHero.eyebrow}
                        </p>
                        <h3 className="mt-1.5 font-display text-2xl font-extrabold">
                          {selectedPreset.defaultHero.heading}
                        </h3>
                        <p className="mt-2 max-w-md text-xs leading-relaxed opacity-85">
                          {storeTagline}
                        </p>
                        <span
                          className="mt-4 inline-flex rounded-full px-5 py-2 text-xs font-bold"
                          style={{
                            backgroundColor:
                              selectedTheme.archetype === "creator-violet" ||
                              selectedTheme.archetype === "fintech-clean"
                                ? "#FFFFFF"
                                : selectedTheme.primary,
                            color:
                              selectedTheme.archetype === "creator-violet" ||
                              selectedTheme.archetype === "fintech-clean"
                                ? selectedTheme.primary
                                : "#FFFFFF",
                          }}
                        >
                          {selectedPreset.defaultHero.ctaLabel}
                        </span>
                      </div>
                      <div
                        className={`grid gap-3 px-4 pb-5 ${
                          previewViewport === "mobile" ? "grid-cols-2" : "grid-cols-3"
                        }`}
                      >
                        {[
                          { title: "Signature Item", price: `${bizCurrency} 42,000` },
                          { title: "Popular Pick", price: `${bizCurrency} 28,500` },
                          { title: "Featured Gift", price: `${bizCurrency} 14,000` },
                        ].map((prod, idx) => (
                          <div
                            key={prod.title}
                            className={`rounded-xl border border-black/10 p-3 ${
                              previewViewport === "mobile" && idx === 2 ? "hidden" : ""
                            }`}
                            style={{ backgroundColor: selectedTheme.surface }}
                          >
                            <div
                              className="h-20 rounded-lg"
                              style={{ backgroundColor: `${selectedTheme.secondary}22` }}
                            />
                            <p className="mt-2 text-xs font-bold">{prod.title}</p>
                            <p
                              className="mt-0.5 text-xs font-semibold tabular-nums"
                              style={{ color: selectedTheme.primary }}
                            >
                              {prod.price}
                            </p>
                          </div>
                        ))}
                      </div>
                      {previewViewport === "mobile" ? (
                        <div className="px-4 pb-3">
                          <div
                            className={`grid grid-cols-4 px-2 py-2 text-center text-[10px] font-semibold text-white ${
                              selectedTheme.bottomNavStyle === "floating-pill" ||
                              selectedTheme.bottomNavStyle === "circular-dark"
                                ? "rounded-full"
                                : "rounded-lg"
                            }`}
                            style={{ backgroundColor: selectedTheme.primary }}
                          >
                            <span>Home</span>
                            <span>Shop</span>
                            <span>Cart</span>
                            <span>Orders</span>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </section>
              </div>

              <section className="rounded-2xl border border-[#DCE6DA] bg-white p-5 sm:p-6">
                <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6EEE5] pb-4">
                  <div>
                    <h3 className="font-display text-lg font-extrabold text-[#072415]">
                      {PREMADE_THEME_COUNT} Premade Storefront Themes
                    </h3>
                    <p className="mt-0.5 text-xs text-[#4D695A]">
                      Filter by industry across {STOREFRONT_INDUSTRIES.length} business types and click any design to preview it live.
                    </p>
                  </div>
                  <div className="flex w-full max-w-xs items-center gap-2 rounded-xl border border-[#CFDCCF] bg-[#FAFDF9] px-3 py-2">
                    <Search className="h-4 w-4 shrink-0 text-[#6F897A]" />
                    <input
                      type="search"
                      value={themeSearch}
                      onChange={(e) => {
                        setThemeSearch(e.target.value);
                        if (e.target.value.trim() && themeIndustry === "Featured") {
                          setThemeIndustry("All");
                        }
                      }}
                      placeholder="Search themes or industry..."
                      className="w-full bg-transparent text-xs focus:outline-none"
                    />
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {["Featured", "All", ...STOREFRONT_INDUSTRIES].map((ind) => {
                    const active = themeIndustry === ind;
                    return (
                      <button
                        key={ind}
                        type="button"
                        onClick={() => setThemeIndustry(ind)}
                        className={`whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? "bg-[#062B16] text-[#B8F22C]"
                            : "bg-[#F2F6F1] text-[#355342] hover:bg-[#E4ECE2]"
                        }`}
                      >
                        {ind === "All" ? `All (${PREMADE_THEME_COUNT})` : ind}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {filteredPreviewThemes.map((preset) => {
                    const active = preset.id === selectedThemeId;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setSelectedThemeId(preset.id)}
                        className={`flex flex-col overflow-hidden rounded-xl border text-left transition-colors ${
                          active
                            ? "border-[#062B16] ring-1 ring-[#062B16]"
                            : "border-[#DCE6DA] hover:border-[#7B9E87]"
                        }`}
                      >
                        <ThemeThumbnail preset={preset} />
                        <div className="p-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-sm font-bold text-[#072415]">{preset.name}</p>
                            <span
                              className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/10"
                              style={{ backgroundColor: preset.colors.primary }}
                            />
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

          {/* 5. BUSINESS SETTINGS */}
          {activeTab === "settings" ? (
            <div className="mx-auto max-w-2xl">
              <div className="rounded-3xl border border-[#DCE6DA] bg-white p-6 shadow-xs sm:p-8">
                <h2 className="font-display text-2xl font-extrabold text-[#072415]">Business Settings</h2>
                <p className="mt-1 text-sm text-[#4D695A]">
                  Edit your store identity, support contact, order prefix, currency, and timezone.
                </p>

                {settingsSaved ? (
                  <div className="mt-4 rounded-xl border border-[#BFE0BB] bg-[#EFF8ED] px-4 py-3 text-xs font-semibold text-[#17611F]">
                    Business settings saved in preview (changes are reflected across My Store &amp; Storefront Preview).
                  </div>
                ) : null}

                <form onSubmit={handleSettingsSubmit} className="mt-6 space-y-4">
                  <div>
                    <label htmlFor="biz-name" className="block text-xs font-semibold text-[#183826]">Business name</label>
                    <input id="biz-name" value={storeName} onChange={(e) => setStoreName(e.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-[#CFDCCF] bg-[#FAFDF9] px-3.5 text-sm" />
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="biz-email" className="block text-xs font-semibold text-[#183826]">Support email</label>
                      <input id="biz-email" type="email" value={bizEmail} onChange={(e) => setBizEmail(e.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-[#CFDCCF] bg-[#FAFDF9] px-3.5 text-sm" />
                    </div>
                    <div>
                      <label htmlFor="biz-phone" className="block text-xs font-semibold text-[#183826]">Support phone</label>
                      <input id="biz-phone" value={bizPhone} onChange={(e) => setBizPhone(e.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-[#CFDCCF] bg-[#FAFDF9] px-3.5 text-sm" />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label htmlFor="biz-curr" className="block text-xs font-semibold text-[#183826]">Currency</label>
                      <select id="biz-curr" value={bizCurrency} onChange={(e) => setBizCurrency(e.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-[#CFDCCF] bg-[#FAFDF9] px-3 text-sm">
                        <option value="NGN">NGN</option>
                        <option value="GHS">GHS</option>
                        <option value="KES">KES</option>
                        <option value="GBP">GBP</option>
                        <option value="USD">USD</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="biz-tz" className="block text-xs font-semibold text-[#183826]">Timezone</label>
                      <select id="biz-tz" value={bizTimezone} onChange={(e) => setBizTimezone(e.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-[#CFDCCF] bg-[#FAFDF9] px-3 text-sm">
                        <option value="Africa/Lagos">Africa/Lagos</option>
                        <option value="Africa/Accra">Africa/Accra</option>
                        <option value="Africa/Nairobi">Africa/Nairobi</option>
                        <option value="Europe/London">Europe/London</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="biz-prefix" className="block text-xs font-semibold text-[#183826]">Order prefix</label>
                      <input id="biz-prefix" maxLength={6} value={orderPrefix} onChange={(e) => setOrderPrefix(e.target.value.toUpperCase())} className="mt-1.5 h-11 w-full rounded-xl border border-[#CFDCCF] bg-[#FAFDF9] px-3.5 font-mono text-sm uppercase" />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="inline-flex h-11 items-center justify-center rounded-full bg-[#B8F22C] px-7 text-sm font-bold text-[#031B0E] transition-colors hover:bg-[#A7E31B]"
                  >
                    Save Business Settings
                  </button>
                </form>
              </div>
            </div>
          ) : null}

          {/* 6. ACCOUNT PROFILE */}
          {activeTab === "profile" ? (
            <div className="mx-auto max-w-2xl">
              <div className="rounded-3xl border border-[#DCE6DA] bg-white p-6 shadow-xs sm:p-8">
                <h2 className="font-display text-2xl font-extrabold text-[#072415]">Account Profile</h2>
                <p className="mt-1 text-sm text-[#4D695A]">
                  Personal merchant details saved safely via row-level update policy.
                </p>

                {profileSaved ? (
                  <div className="mt-4 rounded-xl border border-[#BFE0BB] bg-[#EFF8ED] px-4 py-3 text-xs font-semibold text-[#17611F]">
                    Profile updated in preview!
                  </div>
                ) : null}

                <form onSubmit={handleProfileSubmit} className="mt-6 space-y-4">
                  <div>
                    <label htmlFor="prof-name" className="block text-xs font-semibold text-[#183826]">Full name</label>
                    <input id="prof-name" value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-[#CFDCCF] bg-[#FAFDF9] px-3.5 text-sm" />
                  </div>
                  <div>
                    <label htmlFor="prof-email" className="block text-xs font-semibold text-[#183826]">Account email</label>
                    <input id="prof-email" disabled value="adaeze@example.com" className="mt-1.5 h-11 w-full rounded-xl border border-[#E6EEE5] bg-[#F2F5F1] px-3.5 text-sm text-[#5A7566]" />
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="prof-phone" className="block text-xs font-semibold text-[#183826]">Phone number</label>
                      <input id="prof-phone" value={profilePhone} onChange={(e) => setProfilePhone(e.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-[#CFDCCF] bg-[#FAFDF9] px-3.5 text-sm" />
                    </div>
                    <div>
                      <label htmlFor="prof-locale" className="block text-xs font-semibold text-[#183826]">Language &amp; locale</label>
                      <select id="prof-locale" value={locale} onChange={(e) => setLocale(e.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-[#CFDCCF] bg-[#FAFDF9] px-3 text-sm">
                        <option value="en-NG">English (Nigeria)</option>
                        <option value="en-GB">English (UK)</option>
                        <option value="en-US">English (US)</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="submit"
                      className="inline-flex h-11 items-center justify-center rounded-full bg-[#B8F22C] px-7 text-sm font-bold text-[#031B0E] transition-colors hover:bg-[#A7E31B]"
                    >
                      Save Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectTab("settings")}
                      className="text-xs font-semibold text-[#237B14] hover:underline"
                    >
                      Open Business Settings →
                    </button>
                  </div>
                </form>
              </div>
            </div>
          ) : null}

          {/* 7. HELP & SUPPORT */}
          {activeTab === "support" ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <section className="rounded-3xl border border-[#DCE6DA] bg-white p-6 lg:col-span-7">
                <h2 className="font-display text-xl font-extrabold text-[#072415]">Help &amp; Frequently Asked Questions</h2>
                <div className="relative mt-4">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6F897A]" />
                  <input
                    type="search"
                    value={faqQuery}
                    onChange={(e) => setFaqQuery(e.target.value)}
                    placeholder="Search store setup, domains, payments..."
                    className="h-10 w-full rounded-xl border border-[#CFDCCF] bg-[#FAFDF9] pl-10 pr-4 text-sm focus:border-[#237B14] focus:outline-none"
                  />
                </div>
                <div className="mt-4 space-y-2">
                  {filteredFaqs.map((item) => {
                    const isOpen = openFaq === item.q;
                    return (
                      <div key={item.q} className="overflow-hidden rounded-xl border border-[#E6EEE5]">
                        <button
                          type="button"
                          onClick={() => setOpenFaq(isOpen ? null : item.q)}
                          className="flex w-full items-center justify-between gap-3 bg-[#FAFDF9] px-4 py-3 text-left text-sm font-semibold text-[#072415]"
                        >
                          <span>{item.q}</span>
                          <ChevronDown className={`h-4 w-4 shrink-0 text-[#4D695A] transition-transform ${isOpen ? "rotate-180" : ""}`} />
                        </button>
                        {isOpen ? (
                          <div className="border-t border-[#E6EEE5] bg-white px-4 py-3 text-xs leading-relaxed text-[#4D695A]">
                            {item.a}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                  {filteredFaqs.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#5A7566]">No matching FAQs found.</p>
                  ) : null}
                </div>
              </section>

              <section className="rounded-3xl border border-[#DCE6DA] bg-white p-6 lg:col-span-5">
                <div className="flex items-center gap-2">
                  <HelpCircle className="h-5 w-5 text-[#237B14]" />
                  <h2 className="font-display text-lg font-extrabold text-[#072415]">Submit a Support Request</h2>
                </div>
                <p className="mt-1 text-xs text-[#4D695A]">
                  Generates a Bizstorerify ticket reference (BZ-XXXXXX) and sends a merchant notification.
                </p>

                {ticketRef ? (
                  <div className="mt-4 rounded-xl border border-[#BFE0BB] bg-[#EFF8ED] p-3.5 text-xs text-[#17611F]">
                    <p className="font-bold">Request received — Ticket {ticketRef}</p>
                    <p className="mt-0.5">Preview mode confirmation. Real submissions notify your merchant account.</p>
                  </div>
                ) : null}

                <form onSubmit={handleSupportSubmit} className="mt-4 space-y-3.5">
                  <div>
                    <label htmlFor="sup-cat" className="block text-xs font-semibold text-[#183826]">Topic</label>
                    <select id="sup-cat" value={ticketCategory} onChange={(e) => setTicketCategory(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#CFDCCF] bg-[#FAFDF9] px-3 text-sm">
                      <option>Store Setup</option>
                      <option>Domains &amp; SSL</option>
                      <option>Payments &amp; Billing</option>
                      <option>Account &amp; Login</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="sup-subj" className="block text-xs font-semibold text-[#183826]">Subject</label>
                    <input id="sup-subj" required value={ticketSubject} onChange={(e) => setTicketSubject(e.target.value)} placeholder="Brief summary of your question" className="mt-1 h-10 w-full rounded-xl border border-[#CFDCCF] bg-[#FAFDF9] px-3 text-sm" />
                  </div>
                  <div>
                    <label htmlFor="sup-msg" className="block text-xs font-semibold text-[#183826]">Message</label>
                    <textarea id="sup-msg" required rows={4} value={ticketMessage} onChange={(e) => setTicketMessage(e.target.value)} placeholder="Share details so we can help quickly..." className="mt-1 w-full rounded-xl border border-[#CFDCCF] bg-[#FAFDF9] p-3 text-sm" />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex h-11 w-full items-center justify-center rounded-full bg-[#062B16] px-5 text-sm font-bold text-[#B8F22C] transition-colors hover:bg-[#0B3E21]"
                  >
                    Send Support Request
                  </button>
                </form>
              </section>
            </div>
          ) : null}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile preview footer navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-white/10 bg-[#031B0E] px-1 py-2 text-white lg:hidden"
      >
        {[
          { label: "Home", icon: LayoutDashboard, id: "dashboard" as PreviewTab },
          { label: "Store", icon: Store, id: "store" as PreviewTab },
          { label: "Preview", icon: Eye, id: "storefront" as PreviewTab },
          { label: "Settings", icon: Settings, id: "settings" as PreviewTab },
        ].map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectTab(item.id)}
              className={`flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-semibold ${
                active ? "bg-[#B8F22C] text-[#031B0E]" : "text-[#C6D9CD]"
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
