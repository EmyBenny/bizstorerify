"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  LayoutDashboard,
  Lock,
  Menu,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Store,
  Trash2,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { BizstorerifyLogo } from "@/components/brand/bizstorerify-logo";
import {
  assignMerchantPlanAction,
  manageReservedSubdomainAction,
  toggleMerchantSuspensionAction,
  updatePlatformSettingsAction,
  upsertSubscriptionPlanAction,
} from "@/modules/super-admin/actions";

export type PortalTab =
  | "overview"
  | "users"
  | "merchants"
  | "subscriptions"
  | "financials"
  | "settings";

export interface PortalOverviewData {
  totalRegisteredUsers: number;
  totalMerchants: number;
  totalStores: number;
  activeStores: number;
  suspendedStores: number;
  activeSubscriptions: number;
  expiredSubscriptions: number;
  mrrFormatted: string;
  arrFormatted: string;
  netRevenueFormatted: string;
  merchantGmvFormatted: string;
  successfulPaymentsCount: number;
  failedPaymentsCount: number;
  newRegistrations30d: number;
  recentActivities: Array<{
    id: string;
    action: string;
    actorType: string;
    resourceType: string;
    createdAt: string;
  }>;
}

export interface PortalRegisteredUserRow {
  userId: string;
  fullName: string | null;
  email: string;
  emailConfirmed: boolean;
  phone: string | null;
  createdAt: string;
  lastSignInAt: string;
  storesCount: number;
  businessName: string | null;
  storeName: string | null;
  storeSubdomain: string | null;
  primaryHostname: string | null;
  storeIsLive: boolean;
  planName: string | null;
  lifecycleStatus: string | null;
}

export interface PortalMerchantRow {
  id: string;
  businessName: string;
  ownerName: string | null;
  ownerEmail: string | null;
  subdomain: string;
  primaryHostname: string | null;
  status: "active" | "trial" | "grace_period" | "suspended" | "expired" | string;
  planName: string;
  planId: string;
  storeLive: boolean;
  productsCount: number;
  staffCount: number;
  countryCode: string;
  createdAt: string;
}

export interface PortalPlanCard {
  id: string;
  code: string;
  name: string;
  description: string;
  currency: string;
  sortOrder: number;
  monthlyPriceMinor: string;
  annualPriceMinor: string;
  monthlyFormatted: string;
  annualFormatted: string;
  isActive: boolean;
  isPublic: boolean;
  maxProductsNum: number;
  maxStaffNum: number;
  customDomainsNum: number;
  storageMbNum: number;
  aiCreditsMonthlyNum: number;
  features: {
    customDomain: boolean;
    advancedAnalytics: boolean;
    aiAccess: boolean;
    marketingTools: boolean;
    integrations: boolean;
    prioritySupport: boolean;
  };
  maxProducts: string;
  maxStaff: string;
  customDomains: string;
  highlights: string[];
}

export interface PortalFinancialsData {
  grossFormatted: string;
  refundedFormatted: string;
  netFormatted: string;
  merchantGmvFormatted: string;
  succeededCount: number;
  failedCount: number;
  refundedCount: number;
  byPlan: Array<{ planName: string; revenueFormatted: string; count: number }>;
  byPeriod: Array<{
    period: string;
    revenueNumber: number;
    revenueFormatted: string;
    count: number;
  }>;
  payments: Array<{
    id: string;
    reference: string;
    tenantName: string;
    planName: string;
    interval: string;
    status: string;
    amountFormatted: string;
    date: string;
  }>;
}

export interface PortalSettingsData {
  platformName: string;
  platformOwner: string;
  platformLogoUrl: string;
  defaultCurrency: string;
  supportEmail: string;
  supportPhone: string;
  graceDays: number;
  suspensionDays: number;
  reservationDays: number;
  autoSuspendEnabled: boolean;
  allowSelfServiceUpgrades: boolean;
  customDomainsEnabled: boolean;
  aiFeaturesEnabled: boolean;
  emailRemindersEnabled: boolean;
  billingAlertsEmail: string;
  reservedSubdomains: Array<{ label: string; reason: string }>;
  platformAdmins: Array<{
    label: string;
    role: string;
    mfaRequired: boolean;
    isActive: boolean;
  }>;
}

export interface SuperAdminPortalProps {
  mode: "live" | "preview";
  viewerEmail: string | null;
  viewerRole: string | null;
  viewerAal: string | null;
  overview: PortalOverviewData;
  registeredUsers: PortalRegisteredUserRow[];
  merchants: PortalMerchantRow[];
  plans: PortalPlanCard[];
  financials: PortalFinancialsData;
  settings: PortalSettingsData;
}

const TABS: Array<{
  id: PortalTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "users", label: "Registered Users", icon: Users },
  { id: "merchants", label: "Merchants", icon: Store },
  { id: "subscriptions", label: "Plans & Subs", icon: CreditCard },
  { id: "financials", label: "Financials", icon: TrendingUp },
  { id: "settings", label: "Settings", icon: Settings },
];

const USER_FILTERS = [
  { value: "all", label: "All users" },
  { value: "with_store", label: "Has store" },
  { value: "no_store", label: "No store yet" },
  { value: "verified", label: "Verified" },
  { value: "unverified", label: "Unverified" },
] as const;

const STATUS_FILTERS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "trial", label: "Trial" },
  { value: "grace_period", label: "Grace period" },
  { value: "suspended", label: "Suspended" },
] as const;

function formatStatusLabel(status: string | null): string {
  if (!status) return "Pending setup";
  return status.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

function getStatusTextColor(status: string | null): string {
  if (status === "active" || status === "succeeded" || status === "paid") return "text-[#B8F22C]";
  if (status === "trial" || status === "grace_period" || status === "pending") {
    return "text-amber-300";
  }
  if (!status) return "text-white/55";
  return "text-rose-300";
}

function csvCell(val: unknown): string {
  const s = String(val ?? "");
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function downloadCsv(filename: string, headers: string[], rows: Array<Array<unknown>>) {
  const content = [headers.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))].join(
    "\n",
  );
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const inputDarkClass =
  "h-9 w-full rounded-lg border border-white/15 bg-[#082B16] px-3 text-sm text-white placeholder:text-white/40 focus:border-[#B8F22C] focus:outline-none focus:ring-2 focus:ring-[#B8F22C]/20";

export function SuperAdminPortalClient({
  mode,
  viewerEmail,
  viewerRole,
  viewerAal,
  overview,
  registeredUsers,
  merchants,
  plans,
  financials,
  settings,
}: SuperAdminPortalProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [activeTab, setActiveTab] = useState<PortalTab>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  // Registered users filters
  const [userSearch, setUserSearch] = useState("");
  const [userFilter, setUserFilter] = useState<(typeof USER_FILTERS)[number]["value"]>("all");

  // Merchants filters + active drawer
  const [merchantSearch, setMerchantSearch] = useState("");
  const [merchantStatus, setMerchantStatus] = useState("all");
  const [selectedMerchant, setSelectedMerchant] = useState<PortalMerchantRow | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [assignPlanId, setAssignPlanId] = useState(plans[0]?.id ?? "");
  const [assignInterval, setAssignInterval] = useState<"monthly" | "annual">("monthly");
  const [assignDays, setAssignDays] = useState("30");
  const [assignNote, setAssignNote] = useState("Assigned by platform admin");

  // Plans billing toggle + edit modal
  const [billingView, setBillingView] = useState<"monthly" | "annual">("monthly");
  const [editingPlan, setEditingPlan] = useState<PortalPlanCard | null>(null);

  // Financials filters
  const [paymentSearch, setPaymentSearch] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("all");

  // Settings reserved subdomain form
  const [newReservedLabel, setNewReservedLabel] = useState("");
  const [newReservedReason, setNewReservedReason] = useState("");

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return registeredUsers.filter((u) => {
      if (userFilter === "with_store" && !u.storeSubdomain) return false;
      if (userFilter === "no_store" && u.storeSubdomain) return false;
      if (userFilter === "verified" && !u.emailConfirmed) return false;
      if (userFilter === "unverified" && u.emailConfirmed) return false;
      if (!q) return true;
      return (
        (u.fullName ?? "").toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.storeName ?? "").toLowerCase().includes(q) ||
        (u.businessName ?? "").toLowerCase().includes(q) ||
        (u.storeSubdomain ?? "").toLowerCase().includes(q) ||
        (u.primaryHostname ?? "").toLowerCase().includes(q)
      );
    });
  }, [registeredUsers, userSearch, userFilter]);

  const filteredMerchants = useMemo(() => {
    const q = merchantSearch.trim().toLowerCase();
    return merchants.filter((m) => {
      if (merchantStatus !== "all" && m.status !== merchantStatus) return false;
      if (!q) return true;
      return (
        m.businessName.toLowerCase().includes(q) ||
        (m.ownerName ?? "").toLowerCase().includes(q) ||
        (m.ownerEmail ?? "").toLowerCase().includes(q) ||
        m.subdomain.toLowerCase().includes(q) ||
        (m.primaryHostname ?? "").toLowerCase().includes(q) ||
        m.planName.toLowerCase().includes(q)
      );
    });
  }, [merchants, merchantSearch, merchantStatus]);

  const filteredPayments = useMemo(() => {
    const q = paymentSearch.trim().toLowerCase();
    return financials.payments.filter((p) => {
      if (paymentStatus !== "all" && p.status !== paymentStatus) return false;
      if (!q) return true;
      return (
        p.reference.toLowerCase().includes(q) ||
        p.tenantName.toLowerCase().includes(q) ||
        p.planName.toLowerCase().includes(q)
      );
    });
  }, [financials.payments, paymentSearch, paymentStatus]);

  const maxPeriodRevenue = useMemo(() => {
    const vals = financials.byPeriod.map((p) => p.revenueNumber);
    return Math.max(...vals, 1);
  }, [financials.byPeriod]);

  function openMerchantDrawer(merchant: PortalMerchantRow) {
    setSelectedMerchant(merchant);
    setAssignPlanId(merchant.planId || plans[0]?.id || "");
    setSuspendReason("");
    setAssignNote("Updated from Super Admin Portal");
  }

  function showPreviewNotice(actionLabel: string) {
    setBanner({
      ok: false,
      text: `${actionLabel} requires signing in as a verified Platform Admin with live server access configured.`,
    });
  }

  function handleToggleSuspension(action: "suspend" | "reactivate") {
    if (!selectedMerchant) return;
    if (mode !== "live") {
      showPreviewNotice(action === "suspend" ? "Suspending a merchant" : "Reactivating a merchant");
      return;
    }
    if (suspendReason.trim().length < 3) {
      setBanner({ ok: false, text: "Enter a short reason (at least 3 characters)." });
      return;
    }
    const fd = new FormData();
    fd.set("tenantId", selectedMerchant.id);
    fd.set("action", action);
    fd.set("reason", suspendReason.trim());
    startTransition(async () => {
      const res = await toggleMerchantSuspensionAction(fd);
      setBanner({ ok: res.ok, text: res.message });
      if (res.ok) {
        setSelectedMerchant(null);
        router.refresh();
      }
    });
  }

  function handleAssignPlan(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMerchant) return;
    if (mode !== "live") {
      showPreviewNotice("Assigning a subscription plan");
      return;
    }
    const fd = new FormData();
    fd.set("tenantId", selectedMerchant.id);
    fd.set("planId", assignPlanId);
    fd.set("billingInterval", assignInterval);
    fd.set("periodDays", assignDays);
    fd.set("note", assignNote.trim() || "Assigned from Super Admin Portal");
    startTransition(async () => {
      const res = await assignMerchantPlanAction(fd);
      setBanner({ ok: res.ok, text: res.message });
      if (res.ok) {
        setSelectedMerchant(null);
        router.refresh();
      }
    });
  }

  function handleSavePlan(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (mode !== "live") {
      showPreviewNotice("Editing subscription plans");
      return;
    }
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await upsertSubscriptionPlanAction(fd);
      setBanner({ ok: res.ok, text: res.message });
      if (res.ok) {
        setEditingPlan(null);
        router.refresh();
      }
    });
  }

  function handleSaveSettings(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (mode !== "live") {
      showPreviewNotice("Updating platform settings");
      return;
    }
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await updatePlatformSettingsAction(fd);
      setBanner({ ok: res.ok, text: res.message });
      if (res.ok) router.refresh();
    });
  }

  function handleAddReserved(e: React.FormEvent) {
    e.preventDefault();
    if (mode !== "live") {
      showPreviewNotice("Managing reserved subdomains");
      return;
    }
    const fd = new FormData();
    fd.set("operation", "add");
    fd.set("label", newReservedLabel.trim().toLowerCase());
    fd.set("reason", newReservedReason.trim() || "Reserved by platform admin");
    startTransition(async () => {
      const res = await manageReservedSubdomainAction(fd);
      setBanner({ ok: res.ok, text: res.message });
      if (res.ok) {
        setNewReservedLabel("");
        setNewReservedReason("");
        router.refresh();
      }
    });
  }

  function handleRemoveReserved(label: string) {
    if (mode !== "live") {
      showPreviewNotice("Removing reserved subdomains");
      return;
    }
    const fd = new FormData();
    fd.set("operation", "remove");
    fd.set("label", label);
    startTransition(async () => {
      const res = await manageReservedSubdomainAction(fd);
      setBanner({ ok: res.ok, text: res.message });
      if (res.ok) router.refresh();
    });
  }

  const sidebarBody = (
    <div className="flex h-full flex-col bg-[#062212] text-white">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-5">
        <Link
          href="/"
          onClick={() => setMobileMenuOpen(false)}
          className="inline-flex items-center whitespace-nowrap"
        >
          <BizstorerifyLogo tone="dark" size="sm" />
        </Link>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 lg:hidden"
          aria-label="Close portal menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="px-4 pt-4 pb-2">
        <p className="text-[11px] font-medium text-white/50">Super Admin Portal</p>
        <p className="mt-0.5 text-xs text-white/80">
          {mode === "live" ? "Live platform console" : "Interactive preview (sample data)"}
        </p>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2" aria-label="Super admin sections">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          const badge =
            tab.id === "users"
              ? registeredUsers.length
              : tab.id === "merchants"
                ? merchants.length
                : null;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setMobileMenuOpen(false);
                setBanner(null);
              }}
              aria-current={active ? "page" : undefined}
              className={`flex w-full items-center justify-between gap-2 whitespace-nowrap rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors duration-150 ${
                active
                  ? "bg-[#124023] text-white"
                  : "text-white/70 hover:bg-white/10 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className={`h-4 w-4 shrink-0 ${active ? "text-[#B8F22C]" : "text-white/50"}`} />
                <span>{tab.label}</span>
              </span>
              {badge !== null ? (
                <span className="text-[11px] tabular-nums text-white/55">{badge}</span>
              ) : null}
            </button>
          );
        })}
      </nav>

      <div className="space-y-1 border-t border-white/10 p-3">
        {mode === "live" ? (
          <Link
            href="/super-admin"
            className="flex items-center justify-between gap-2 whitespace-nowrap rounded-xl border border-[#B8F22C]/25 bg-[#B8F22C]/10 px-3 py-2 text-xs font-semibold text-[#B8F22C] transition-colors hover:bg-[#B8F22C]/20"
          >
            <span>Open Classic Console</span>
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
          </Link>
        ) : (
          <Link
            href="/login?next=/superadminportal"
            className="flex items-center gap-2 whitespace-nowrap rounded-xl border border-[#B8F22C]/25 bg-[#B8F22C]/10 px-3 py-2 text-xs font-semibold text-[#B8F22C] transition-colors hover:bg-[#B8F22C]/20"
          >
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>Admin sign in</span>
          </Link>
        )}

        <Link
          href="/dashboard"
          className="flex items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-medium text-white/70 transition-colors hover:bg-white/10 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          <span>Merchant dashboard</span>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#04170C] text-white lg:flex">
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-20 lg:block lg:w-64 lg:border-r lg:border-white/10">
        {sidebarBody}
      </aside>

      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 h-full w-72 max-w-[85vw] border-r border-white/10 bg-[#062212]">
            {sidebarBody}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between gap-4 border-b border-white/10 bg-[#04170C]/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 text-white hover:bg-white/10 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="truncate font-semibold text-white">Super Admin Portal</span>
              <span className="hidden text-white/30 sm:inline" aria-hidden="true">
                /
              </span>
              <span className="hidden truncate text-white/65 sm:inline">
                {TABS.find((t) => t.id === activeTab)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {mode === "live" ? (
              <div className="hidden items-center gap-2 text-xs text-white/75 sm:flex">
                <ShieldCheck className="h-4 w-4 text-[#B8F22C]" />
                <span>{viewerEmail}</span>
                <span aria-hidden="true">·</span>
                <span className="uppercase">{viewerRole?.replace(/_/g, " ")}</span>
                {viewerAal ? <span>({viewerAal})</span> : null}
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs text-amber-200">
                <Eye className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">Sample preview — sign in for live user data</span>
                <Link
                  href="/login?next=/superadminportal"
                  className="inline-flex h-8 items-center rounded-full bg-[#B8F22C] px-3.5 text-xs font-bold text-[#031B0E] hover:bg-[#A7E31B]"
                >
                  Admin login
                </Link>
              </div>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-7 sm:px-6 lg:px-8">
          {banner ? (
            <div
              className={`flex items-start justify-between gap-4 rounded-xl border px-4 py-3 text-sm ${
                banner.ok
                  ? "border-[#B8F22C]/35 bg-[#B8F22C]/10 text-[#E5FFAB]"
                  : "border-amber-400/35 bg-amber-400/10 text-amber-100"
              }`}
            >
              <span>{banner.text}</span>
              <button
                type="button"
                onClick={() => setBanner(null)}
                className="shrink-0 text-white/70 hover:text-white"
                aria-label="Dismiss notice"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : null}

          {mode === "preview" ? (
            <div className="rounded-xl border border-white/10 bg-[#0A2E19] px-4 py-3 text-xs text-white/80">
              Showing read-only sample data because this browser is not signed in as a verified
              Platform Admin with server admin access configured. Sign in with your Platform Admin
              account to view every real registered merchant user (name, email, store link) and
              manage accounts live.
            </div>
          ) : null}

          {/* TAB 1: OVERVIEW */}
          {activeTab === "overview" ? (
            <div className="space-y-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                    Platform Overview
                  </h1>
                  <p className="mt-1 text-sm text-white/65">
                    Real-time snapshot of registered merchant accounts, stores, and SaaS revenue.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab("users")}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#B8F22C] px-4 text-xs font-bold text-[#031B0E] hover:bg-[#A7E31B]"
                  >
                    <Users className="h-3.5 w-3.5" />
                    View all users ({overview.totalRegisteredUsers})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("merchants")}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 px-4 text-xs font-semibold text-white hover:bg-white/10"
                  >
                    Manage merchants
                  </button>
                </div>
              </div>

              <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  {
                    label: "Registered users",
                    value: overview.totalRegisteredUsers.toLocaleString(),
                    hint: `${overview.newRegistrations30d} new merchants (30d)`,
                    tab: "users" as PortalTab,
                  },
                  {
                    label: "Stores live / total",
                    value: `${overview.activeStores} / ${overview.totalStores}`,
                    hint: `${overview.suspendedStores} paused or suspended`,
                    tab: "merchants" as PortalTab,
                  },
                  {
                    label: "Recurring MRR",
                    value: overview.mrrFormatted,
                    hint: `ARR: ${overview.arrFormatted}`,
                    tab: "financials" as PortalTab,
                  },
                  {
                    label: "Net SaaS revenue",
                    value: overview.netRevenueFormatted,
                    hint: `Merchant GMV: ${overview.merchantGmvFormatted}`,
                    tab: "financials" as PortalTab,
                  },
                ].map((card) => (
                  <button
                    key={card.label}
                    type="button"
                    onClick={() => setActiveTab(card.tab)}
                    className="rounded-xl border border-white/10 bg-[#072614] p-5 text-left transition-colors hover:border-[#B8F22C]/40 hover:bg-[#0A301A]"
                  >
                    <p className="text-xs font-medium text-white/60">{card.label}</p>
                    <p className="mt-2 font-display text-2xl font-bold tabular-nums text-white">
                      {card.value}
                    </p>
                    <p className="mt-1 text-xs text-white/55">{card.hint}</p>
                  </button>
                ))}
              </section>

              <div className="grid gap-6 lg:grid-cols-3">
                <section className="rounded-xl border border-white/10 bg-[#072614] p-6 lg:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-semibold text-white">
                      Recent registered users
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab("users")}
                      className="text-xs font-semibold text-[#B8F22C] hover:underline"
                    >
                      View all →
                    </button>
                  </div>
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[540px] text-left text-xs">
                      <thead className="border-b border-white/10 text-white/55">
                        <tr>
                          <th className="pb-2.5 pr-3 font-medium">Name &amp; email</th>
                          <th className="pb-2.5 pr-3 font-medium">Store link</th>
                          <th className="pb-2.5 font-medium">Joined</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10">
                        {registeredUsers.slice(0, 6).map((u) => (
                          <tr key={u.userId}>
                            <td className="py-3 pr-3">
                              <p className="font-semibold text-white">{u.fullName ?? "Unnamed user"}</p>
                              <p className="text-white/60">{u.email}</p>
                            </td>
                            <td className="py-3 pr-3">
                              {u.storeSubdomain ? (
                                <Link
                                  href={`/sites/${u.storeSubdomain}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-mono text-[#B8F22C] hover:underline"
                                >
                                  {u.primaryHostname ?? `${u.storeSubdomain}.bizstorerify.com`}
                                  <ExternalLink className="h-3 w-3" />
                                </Link>
                              ) : (
                                <span className="text-white/45">No store yet</span>
                              )}
                            </td>
                            <td className="py-3 tabular-nums text-white/65">{u.createdAt}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="rounded-xl border border-white/10 bg-[#072614] p-6">
                  <h2 className="font-display text-base font-semibold text-white">
                    Recent platform activity
                  </h2>
                  <ul className="mt-4 divide-y divide-white/10 text-xs">
                    {overview.recentActivities.slice(0, 8).map((a) => (
                      <li key={a.id} className="py-2.5">
                        <p className="font-semibold text-white">{a.action}</p>
                        <p className="mt-0.5 text-white/55">
                          {a.actorType} · {a.resourceType} · {a.createdAt}
                        </p>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            </div>
          ) : null}

          {/* TAB 2: REGISTERED USERS (ALL USERS: NAME, EMAIL, STORE LINK) */}
          {activeTab === "users" ? (
            <div className="space-y-5">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                    Registered Merchant Users
                  </h1>
                  <p className="mt-1 text-sm text-white/65">
                    Every account registered on Bizstorerify with name, email, verification state,
                    and clickable store link.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      "bizstorerify-registered-users.csv",
                      [
                        "Full Name",
                        "Email",
                        "Verified",
                        "Store Name",
                        "Store Subdomain",
                        "Store Hostname",
                        "Plan",
                        "Status",
                        "Joined",
                        "Last Sign-In",
                      ],
                      filteredUsers.map((u) => [
                        u.fullName ?? "",
                        u.email,
                        u.emailConfirmed ? "Yes" : "No",
                        u.storeName ?? u.businessName ?? "",
                        u.storeSubdomain ?? "",
                        u.primaryHostname ?? "",
                        u.planName ?? "",
                        u.lifecycleStatus ?? "No store",
                        u.createdAt,
                        u.lastSignInAt,
                      ]),
                    )
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 px-4 text-xs font-semibold text-white hover:bg-white/10"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV ({filteredUsers.length})
                </button>
              </div>

              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="relative w-full max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
                  <input
                    type="search"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search name, email, store name, or subdomain..."
                    className={`${inputDarkClass} pl-9`}
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {USER_FILTERS.map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() => setUserFilter(f.value)}
                      className={`h-8 rounded-full px-3 text-xs font-medium transition-colors ${
                        userFilter === f.value
                          ? "bg-[#B8F22C] font-bold text-[#031B0E]"
                          : "border border-white/15 text-white/75 hover:bg-white/10"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#072614]">
                <table className="w-full min-w-[820px] text-left text-xs">
                  <thead className="border-b border-white/10 bg-[#062212] text-white/60">
                    <tr>
                      <th className="px-4 py-3 font-medium">User name</th>
                      <th className="px-4 py-3 font-medium">Email</th>
                      <th className="px-4 py-3 font-medium">Verification</th>
                      <th className="px-4 py-3 font-medium">Store name &amp; link</th>
                      <th className="px-4 py-3 font-medium">Plan</th>
                      <th className="px-4 py-3 font-medium">Joined</th>
                      <th className="px-4 py-3 font-medium">Last sign-in</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-white/55">
                          No registered users match your current filter.
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u) => (
                        <tr key={u.userId} className="hover:bg-white/[0.03]">
                          <td className="px-4 py-3.5 font-semibold text-white">
                            {u.fullName ?? "Unnamed user"}
                            {u.phone ? (
                              <span className="mt-0.5 block font-normal text-white/55">
                                {u.phone}
                              </span>
                            ) : null}
                          </td>
                          <td className="px-4 py-3.5 text-white/85">{u.email}</td>
                          <td className="px-4 py-3.5">
                            {u.emailConfirmed ? (
                              <span className="inline-flex items-center gap-1 font-medium text-[#B8F22C]">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Verified
                              </span>
                            ) : (
                              <span className="font-medium text-amber-300">Pending</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            {u.storeSubdomain ? (
                              <div>
                                <p className="font-semibold text-white">
                                  {u.storeName ?? u.businessName}
                                  {u.storesCount > 1 ? (
                                    <span className="ml-1 font-normal text-white/50">
                                      (+{u.storesCount - 1})
                                    </span>
                                  ) : null}
                                </p>
                                <Link
                                  href={`/sites/${u.storeSubdomain}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-0.5 inline-flex items-center gap-1 font-mono text-[#B8F22C] hover:underline"
                                >
                                  {u.primaryHostname ?? `${u.storeSubdomain}.bizstorerify.com`}
                                  <ExternalLink className="h-3 w-3" />
                                </Link>
                              </div>
                            ) : (
                              <span className="text-white/45">No store created yet</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="text-white/85">{u.planName ?? "—"}</span>
                            <span
                              className={`mt-0.5 block ${getStatusTextColor(u.lifecycleStatus)}`}
                            >
                              {formatStatusLabel(u.lifecycleStatus)}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 tabular-nums text-white/70">{u.createdAt}</td>
                          <td className="px-4 py-3.5 tabular-nums text-white/60">
                            {u.lastSignInAt}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* TAB 3: MERCHANTS (WITH OWNER EMAIL, STORE LINK, & MANAGE DRAWER) */}
          {activeTab === "merchants" ? (
            <div className="space-y-5">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                    Merchants &amp; Stores
                  </h1>
                  <p className="mt-1 text-sm text-white/65">
                    Inspect every store, open its storefront preview, assign plans, or
                    suspend/reactivate accounts.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      "bizstorerify-merchants.csv",
                      [
                        "Business",
                        "Owner Name",
                        "Owner Email",
                        "Store Subdomain",
                        "Primary Hostname",
                        "Plan",
                        "Status",
                        "Products",
                        "Staff",
                        "Country",
                        "Joined",
                      ],
                      filteredMerchants.map((m) => [
                        m.businessName,
                        m.ownerName ?? "",
                        m.ownerEmail ?? "",
                        m.subdomain,
                        m.primaryHostname ?? "",
                        m.planName,
                        m.status,
                        m.productsCount,
                        m.staffCount,
                        m.countryCode,
                        m.createdAt,
                      ]),
                    )
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 px-4 text-xs font-semibold text-white hover:bg-white/10"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV ({filteredMerchants.length})
                </button>
              </div>

              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="relative w-full max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
                  <input
                    type="search"
                    value={merchantSearch}
                    onChange={(e) => setMerchantSearch(e.target.value)}
                    placeholder="Search business, owner name, email, or store URL..."
                    className={`${inputDarkClass} pl-9`}
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {STATUS_FILTERS.map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() => setMerchantStatus(f.value)}
                      className={`h-8 rounded-full px-3 text-xs font-medium transition-colors ${
                        merchantStatus === f.value
                          ? "bg-[#B8F22C] font-bold text-[#031B0E]"
                          : "border border-white/15 text-white/75 hover:bg-white/10"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#072614]">
                <table className="w-full min-w-[820px] text-left text-xs">
                  <thead className="border-b border-white/10 bg-[#062212] text-white/60">
                    <tr>
                      <th className="px-4 py-3 font-medium">Business &amp; owner</th>
                      <th className="px-4 py-3 font-medium">Store link</th>
                      <th className="px-4 py-3 font-medium">Plan</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Catalog</th>
                      <th className="px-4 py-3 font-medium">Joined</th>
                      <th className="px-4 py-3 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {filteredMerchants.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-white/55">
                          No merchants match your filter.
                        </td>
                      </tr>
                    ) : (
                      filteredMerchants.map((m) => (
                        <tr key={m.id} className="hover:bg-white/[0.03]">
                          <td className="px-4 py-3.5">
                            <p className="font-semibold text-white">{m.businessName}</p>
                            <p className="mt-0.5 text-white/60">
                              {m.ownerName ? `${m.ownerName} · ` : ""}
                              {m.ownerEmail ?? "—"}
                            </p>
                          </td>
                          <td className="px-4 py-3.5">
                            <Link
                              href={`/sites/${m.subdomain}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-mono text-[#B8F22C] hover:underline"
                            >
                              {m.primaryHostname ?? `${m.subdomain}.bizstorerify.com`}
                              <ExternalLink className="h-3 w-3" />
                            </Link>
                          </td>
                          <td className="px-4 py-3.5 text-white/85">{m.planName}</td>
                          <td className="px-4 py-3.5">
                            <span className={`font-semibold ${getStatusTextColor(m.status)}`}>
                              {formatStatusLabel(m.status)}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 tabular-nums text-white/75">
                            {m.productsCount} products · {m.staffCount} staff
                          </td>
                          <td className="px-4 py-3.5 tabular-nums text-white/65">{m.createdAt}</td>
                          <td className="px-4 py-3.5 text-right">
                            <button
                              type="button"
                              onClick={() => openMerchantDrawer(m)}
                              className="rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:border-[#B8F22C]/50 hover:bg-white/10"
                            >
                              Manage
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* TAB 4: PLANS & SUBSCRIPTIONS */}
          {activeTab === "subscriptions" ? (
            <div className="space-y-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                    Plans &amp; Subscriptions
                  </h1>
                  <p className="mt-1 text-sm text-white/65">
                    Configure pricing, product/staff limits, and feature flags for every plan tier.
                  </p>
                </div>
                <div className="inline-flex rounded-full border border-white/15 bg-[#072614] p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setBillingView("monthly")}
                    className={`rounded-full px-3.5 py-1.5 font-semibold transition-colors ${
                      billingView === "monthly" ? "bg-[#B8F22C] text-[#031B0E]" : "text-white/75"
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingView("annual")}
                    className={`rounded-full px-3.5 py-1.5 font-semibold transition-colors ${
                      billingView === "annual" ? "bg-[#B8F22C] text-[#031B0E]" : "text-white/75"
                    }`}
                  >
                    Annual
                  </button>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {plans.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#072614] p-6"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="font-display text-lg font-bold text-white">{p.name}</h2>
                        <span
                          className={`text-xs font-semibold ${
                            p.isActive ? "text-[#B8F22C]" : "text-white/45"
                          }`}
                        >
                          {p.isActive ? "Active" : "Inactive"}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-white/60">{p.description}</p>
                      <p className="mt-4 font-display text-2xl font-bold tabular-nums text-white">
                        {billingView === "monthly" ? p.monthlyFormatted : p.annualFormatted}
                        <span className="ml-1 text-xs font-normal text-white/55">
                          /{billingView === "monthly" ? "mo" : "yr"}
                        </span>
                      </p>
                      <dl className="mt-4 space-y-1.5 border-t border-white/10 pt-4 text-xs">
                        <div className="flex justify-between">
                          <dt className="text-white/60">Max products</dt>
                          <dd className="font-semibold tabular-nums text-white">{p.maxProducts}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-white/60">Max staff</dt>
                          <dd className="font-semibold tabular-nums text-white">{p.maxStaff}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-white/60">Custom domains</dt>
                          <dd className="font-semibold tabular-nums text-white">
                            {p.customDomains}
                          </dd>
                        </div>
                      </dl>
                      {p.highlights.length > 0 ? (
                        <p className="mt-3 text-xs text-[#B8F22C]/90">
                          {p.highlights.join(" · ")}
                        </p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingPlan(p)}
                      className="mt-5 h-9 w-full rounded-lg border border-white/20 text-xs font-semibold text-white transition-colors hover:border-[#B8F22C]/50 hover:bg-white/10"
                    >
                      Edit plan
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* TAB 5: FINANCIALS */}
          {activeTab === "financials" ? (
            <div className="space-y-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                    Financials &amp; Payments
                  </h1>
                  <p className="mt-1 text-sm text-white/65">
                    Bizstorerify SaaS subscription revenue separated cleanly from merchant store
                    GMV.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      "bizstorerify-subscription-payments.csv",
                      ["Reference", "Merchant", "Plan", "Interval", "Status", "Amount", "Date"],
                      filteredPayments.map((p) => [
                        p.reference,
                        p.tenantName,
                        p.planName,
                        p.interval,
                        p.status,
                        p.amountFormatted,
                        p.date,
                      ]),
                    )
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 px-4 text-xs font-semibold text-white hover:bg-white/10"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export ledger CSV
                </button>
              </div>

              <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-white/10 bg-[#072614] p-5">
                  <p className="text-xs text-white/60">Gross SaaS revenue</p>
                  <p className="mt-2 font-display text-xl font-bold tabular-nums text-white">
                    {financials.grossFormatted}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#072614] p-5">
                  <p className="text-xs text-white/60">Refunded</p>
                  <p className="mt-2 font-display text-xl font-bold tabular-nums text-rose-300">
                    {financials.refundedFormatted}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#072614] p-5">
                  <p className="text-xs text-white/60">Net SaaS revenue</p>
                  <p className="mt-2 font-display text-xl font-bold tabular-nums text-[#B8F22C]">
                    {financials.netFormatted}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#072614] p-5">
                  <p className="text-xs text-white/60">Merchant store GMV</p>
                  <p className="mt-2 font-display text-xl font-bold tabular-nums text-white">
                    {financials.merchantGmvFormatted}
                  </p>
                </div>
              </section>

              <div className="grid gap-6 lg:grid-cols-3">
                <section className="rounded-xl border border-white/10 bg-[#072614] p-6 lg:col-span-2">
                  <h2 className="font-display text-base font-semibold text-white">
                    Revenue by period
                  </h2>
                  <div className="mt-6 flex h-44 items-end gap-3">
                    {financials.byPeriod.map((b) => {
                      const heightPct = Math.max(8, Math.round((b.revenueNumber / maxPeriodRevenue) * 100));
                      return (
                        <div key={b.period} className="flex flex-1 flex-col items-center gap-2">
                          <span className="text-[10px] tabular-nums text-white/60">
                            {b.revenueFormatted.replace(/\.00$/, "")}
                          </span>
                          <div
                            className="w-full rounded-t-lg bg-[#B8F22C]"
                            style={{ height: `${heightPct}%` }}
                          />
                          <span className="text-xs font-medium text-white/75">{b.period}</span>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="rounded-xl border border-white/10 bg-[#072614] p-6">
                  <h2 className="font-display text-base font-semibold text-white">
                    Revenue by plan
                  </h2>
                  <ul className="mt-4 divide-y divide-white/10 text-xs">
                    {financials.byPlan.map((bp) => (
                      <li key={bp.planName} className="flex items-center justify-between py-3">
                        <span className="font-medium text-white">
                          {bp.planName}
                          <span className="ml-1.5 text-white/50">({bp.count})</span>
                        </span>
                        <span className="font-semibold tabular-nums text-[#B8F22C]">
                          {bp.revenueFormatted}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>

              <section className="space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative w-full max-w-sm">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
                    <input
                      type="search"
                      value={paymentSearch}
                      onChange={(e) => setPaymentSearch(e.target.value)}
                      placeholder="Search reference or merchant..."
                      className={`${inputDarkClass} pl-9`}
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {["all", "succeeded", "failed", "refunded"].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setPaymentStatus(st)}
                        className={`h-8 rounded-full px-3 text-xs font-medium capitalize transition-colors ${
                          paymentStatus === st
                            ? "bg-[#B8F22C] font-bold text-[#031B0E]"
                            : "border border-white/15 text-white/75 hover:bg-white/10"
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#072614]">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead className="border-b border-white/10 bg-[#062212] text-white/60">
                      <tr>
                        <th className="px-4 py-3 font-medium">Reference</th>
                        <th className="px-4 py-3 font-medium">Merchant</th>
                        <th className="px-4 py-3 font-medium">Plan</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium">Amount</th>
                        <th className="px-4 py-3 font-medium">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {filteredPayments.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-8 text-center text-white/55">
                            No payments match your filter.
                          </td>
                        </tr>
                      ) : (
                        filteredPayments.map((p) => (
                          <tr key={p.id}>
                            <td className="px-4 py-3 font-mono text-white/85">{p.reference}</td>
                            <td className="px-4 py-3 font-medium text-white">{p.tenantName}</td>
                            <td className="px-4 py-3 text-white/75">
                              {p.planName} ({p.interval})
                            </td>
                            <td className={`px-4 py-3 font-semibold ${getStatusTextColor(p.status)}`}>
                              {formatStatusLabel(p.status)}
                            </td>
                            <td className="px-4 py-3 font-semibold tabular-nums text-white">
                              {p.amountFormatted}
                            </td>
                            <td className="px-4 py-3 tabular-nums text-white/60">{p.date}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          ) : null}

          {/* TAB 6: SETTINGS */}
          {activeTab === "settings" ? (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                  Platform Settings
                </h1>
                <p className="mt-1 text-sm text-white/65">
                  Configure global Bizstorerify defaults, reserved subdomains, and admin access.
                </p>
              </div>

              <div className="grid gap-6 lg:grid-cols-12">
                <form
                  onSubmit={handleSaveSettings}
                  className="space-y-4 rounded-xl border border-white/10 bg-[#072614] p-6 lg:col-span-7"
                >
                  <h2 className="font-display text-base font-semibold text-white">
                    General &amp; billing defaults
                  </h2>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="text-xs text-white/65" htmlFor="p-name">
                        Platform name
                      </label>
                      <input
                        id="p-name"
                        name="platformName"
                        defaultValue={settings.platformName}
                        className={`mt-1 ${inputDarkClass}`}
                      />
                    </div>
                    <div>
                      <label className="text-xs text-white/65" htmlFor="p-owner">
                        Platform owner
                      </label>
                      <input
                        id="p-owner"
                        name="platformOwner"
                        defaultValue={settings.platformOwner}
                        className={`mt-1 ${inputDarkClass}`}
                      />
                    </div>
                    <div>
                      <label className="text-xs text-white/65" htmlFor="p-email">
                        Support email
                      </label>
                      <input
                        id="p-email"
                        name="supportEmail"
                        type="email"
                        defaultValue={settings.supportEmail}
                        className={`mt-1 ${inputDarkClass}`}
                      />
                    </div>
                    <div>
                      <label className="text-xs text-white/65" htmlFor="p-phone">
                        Support phone
                      </label>
                      <input
                        id="p-phone"
                        name="supportPhone"
                        defaultValue={settings.supportPhone}
                        className={`mt-1 ${inputDarkClass}`}
                      />
                    </div>
                    <div>
                      <label className="text-xs text-white/65" htmlFor="p-currency">
                        Default currency
                      </label>
                      <input
                        id="p-currency"
                        name="defaultCurrency"
                        defaultValue={settings.defaultCurrency}
                        className={`mt-1 ${inputDarkClass}`}
                      />
                    </div>
                    <div>
                      <label className="text-xs text-white/65" htmlFor="p-alerts">
                        Billing alerts email
                      </label>
                      <input
                        id="p-alerts"
                        name="billingAlertsEmail"
                        type="email"
                        defaultValue={settings.billingAlertsEmail}
                        className={`mt-1 ${inputDarkClass}`}
                      />
                    </div>
                    <div>
                      <label className="text-xs text-white/65" htmlFor="p-grace">
                        Grace period (days)
                      </label>
                      <input
                        id="p-grace"
                        name="gracePeriodDays"
                        type="number"
                        defaultValue={settings.graceDays}
                        className={`mt-1 ${inputDarkClass}`}
                      />
                    </div>
                    <div>
                      <label className="text-xs text-white/65" htmlFor="p-susp">
                        Suspension window (days)
                      </label>
                      <input
                        id="p-susp"
                        name="suspensionDays"
                        type="number"
                        defaultValue={settings.suspensionDays}
                        className={`mt-1 ${inputDarkClass}`}
                      />
                    </div>
                    <div>
                      <label className="text-xs text-white/65" htmlFor="p-res">
                        Subdomain reservation (days)
                      </label>
                      <input
                        id="p-res"
                        name="subdomainReservationDays"
                        type="number"
                        defaultValue={settings.reservationDays}
                        className={`mt-1 ${inputDarkClass}`}
                      />
                    </div>
                    <div>
                      <label className="text-xs text-white/65" htmlFor="p-logo">
                        Platform logo URL
                      </label>
                      <input
                        id="p-logo"
                        name="platformLogoUrl"
                        defaultValue={settings.platformLogoUrl}
                        placeholder="https://..."
                        className={`mt-1 ${inputDarkClass}`}
                      />
                    </div>
                  </div>

                  <div className="grid gap-2.5 pt-2 sm:grid-cols-2 text-xs text-white/80">
                    {[
                      {
                        name: "autoSuspendEnabled",
                        label: "Auto-suspend expired stores",
                        defaultChecked: settings.autoSuspendEnabled,
                      },
                      {
                        name: "allowSelfServiceUpgrades",
                        label: "Self-service plan upgrades",
                        defaultChecked: settings.allowSelfServiceUpgrades,
                      },
                      {
                        name: "customDomainsEnabled",
                        label: "Custom domains enabled",
                        defaultChecked: settings.customDomainsEnabled,
                      },
                      {
                        name: "aiFeaturesEnabled",
                        label: "AI tools enabled",
                        defaultChecked: settings.aiFeaturesEnabled,
                      },
                      {
                        name: "emailRemindersEnabled",
                        label: "Renewal email reminders",
                        defaultChecked: settings.emailRemindersEnabled,
                      },
                    ].map((flag) => (
                      <label key={flag.name} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          name={flag.name}
                          value="true"
                          defaultChecked={flag.defaultChecked}
                          className="h-4 w-4 rounded border-white/25 bg-[#082B16] accent-[#B8F22C]"
                        />
                        <span>{flag.label}</span>
                      </label>
                    ))}
                  </div>

                  <button
                    type="submit"
                    disabled={isPending}
                    className="mt-2 inline-flex h-10 items-center rounded-full bg-[#B8F22C] px-6 text-xs font-bold text-[#031B0E] hover:bg-[#A7E31B] disabled:opacity-60"
                  >
                    {isPending ? "Saving..." : "Save platform settings"}
                  </button>
                </form>

                <div className="space-y-6 lg:col-span-5">
                  <section className="rounded-xl border border-white/10 bg-[#072614] p-6">
                    <h2 className="font-display text-base font-semibold text-white">
                      Reserved subdomains
                    </h2>
                    <form onSubmit={handleAddReserved} className="mt-3 space-y-2">
                      <div className="flex gap-2">
                        <input
                          value={newReservedLabel}
                          onChange={(e) => setNewReservedLabel(e.target.value)}
                          placeholder="label (e.g. demo)"
                          className={inputDarkClass}
                        />
                        <button
                          type="submit"
                          disabled={isPending || !newReservedLabel.trim()}
                          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-[#B8F22C] px-3 text-xs font-bold text-[#031B0E] disabled:opacity-50"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add
                        </button>
                      </div>
                      <input
                        value={newReservedReason}
                        onChange={(e) => setNewReservedReason(e.target.value)}
                        placeholder="Reason (optional)"
                        className={inputDarkClass}
                      />
                    </form>
                    <ul className="mt-4 max-h-56 divide-y divide-white/10 overflow-y-auto text-xs">
                      {settings.reservedSubdomains.map((s) => (
                        <li key={s.label} className="flex items-center justify-between py-2">
                          <div>
                            <span className="font-mono font-semibold text-white">{s.label}</span>
                            <span className="ml-2 text-white/50">{s.reason}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveReserved(s.label)}
                            className="rounded p-1 text-white/45 hover:bg-white/10 hover:text-rose-300"
                            aria-label={`Remove ${s.label}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>

                  <section className="rounded-xl border border-white/10 bg-[#072614] p-6">
                    <h2 className="font-display text-base font-semibold text-white">
                      Platform admins
                    </h2>
                    <ul className="mt-3 divide-y divide-white/10 text-xs">
                      {settings.platformAdmins.map((a) => (
                        <li key={a.label} className="flex items-center justify-between py-2.5">
                          <div>
                            <p className="font-medium text-white">{a.label}</p>
                            <p className="text-white/55 capitalize">{a.role.replace(/_/g, " ")}</p>
                          </div>
                          <span className={a.isActive ? "text-[#B8F22C]" : "text-white/45"}>
                            {a.isActive ? "Active" : "Inactive"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                </div>
              </div>
            </div>
          ) : null}
        </main>
      </div>

      {/* MERCHANT MANAGE SLIDE-OVER DRAWER */}
      {selectedMerchant ? (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setSelectedMerchant(null)}
            aria-hidden="true"
          />
          <div className="relative z-50 flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-white/10 bg-[#062212] p-6">
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  {selectedMerchant.businessName}
                </h2>
                <p className="mt-0.5 text-xs text-white/65">
                  {selectedMerchant.ownerName ? `${selectedMerchant.ownerName} · ` : ""}
                  {selectedMerchant.ownerEmail ?? "—"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMerchant(null)}
                className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-6">
              <div className="rounded-xl border border-white/10 bg-[#082B16] p-4 text-xs">
                <p className="text-white/55">Storefront link</p>
                <Link
                  href={`/sites/${selectedMerchant.subdomain}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex items-center gap-1 font-mono text-sm font-semibold text-[#B8F22C] hover:underline"
                >
                  {selectedMerchant.primaryHostname ?? `${selectedMerchant.subdomain}.bizstorerify.com`}
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
                <p className="mt-2 text-white/65">
                  Status:{" "}
                  <span className={`font-semibold ${getStatusTextColor(selectedMerchant.status)}`}>
                    {formatStatusLabel(selectedMerchant.status)}
                  </span>{" "}
                  · Plan: <span className="font-semibold text-white">{selectedMerchant.planName}</span>
                </p>
              </div>

              <form onSubmit={handleAssignPlan} className="space-y-3 rounded-xl border border-white/10 p-4">
                <h3 className="text-sm font-semibold text-white">Assign subscription plan</h3>
                <div>
                  <label className="text-xs text-white/60">Plan</label>
                  <select
                    value={assignPlanId}
                    onChange={(e) => setAssignPlanId(e.target.value)}
                    className={`mt-1 ${inputDarkClass}`}
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs text-white/60">Interval</label>
                    <select
                      value={assignInterval}
                      onChange={(e) => setAssignInterval(e.target.value as "monthly" | "annual")}
                      className={`mt-1 ${inputDarkClass}`}
                    >
                      <option value="monthly">Monthly</option>
                      <option value="annual">Annual</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-white/60">Days</label>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={assignDays}
                      onChange={(e) => setAssignDays(e.target.value)}
                      className={`mt-1 ${inputDarkClass}`}
                    />
                  </div>
                </div>
                <input
                  value={assignNote}
                  onChange={(e) => setAssignNote(e.target.value)}
                  placeholder="Admin note"
                  className={inputDarkClass}
                />
                <button
                  type="submit"
                  disabled={isPending}
                  className="h-9 w-full rounded-lg bg-[#B8F22C] text-xs font-bold text-[#031B0E] hover:bg-[#A7E31B] disabled:opacity-60"
                >
                  {isPending ? "Assigning..." : "Assign plan"}
                </button>
              </form>

              <div className="space-y-3 rounded-xl border border-white/10 p-4">
                <h3 className="text-sm font-semibold text-white">
                  {selectedMerchant.status === "suspended" ? "Reactivate merchant" : "Suspend merchant"}
                </h3>
                <input
                  value={suspendReason}
                  onChange={(e) => setSuspendReason(e.target.value)}
                  placeholder="Reason shown in merchant notification"
                  className={inputDarkClass}
                />
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    handleToggleSuspension(
                      selectedMerchant.status === "suspended" ? "reactivate" : "suspend",
                    )
                  }
                  className={`h-9 w-full rounded-lg text-xs font-bold disabled:opacity-60 ${
                    selectedMerchant.status === "suspended"
                      ? "bg-[#B8F22C] text-[#031B0E] hover:bg-[#A7E31B]"
                      : "bg-rose-500/90 text-white hover:bg-rose-500"
                  }`}
                >
                  {selectedMerchant.status === "suspended"
                    ? "Reactivate store & merchant"
                    : "Suspend store & merchant"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* EDIT PLAN MODAL */}
      {editingPlan ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setEditingPlan(null)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleSavePlan}
            className="relative z-50 w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-white/10 bg-[#062212] p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="font-display text-lg font-bold text-white">
                Edit plan: {editingPlan.name}
              </h2>
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                className="rounded-lg p-1.5 text-white/60 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input type="hidden" name="id" value={editingPlan.id} />
            <input type="hidden" name="code" value={editingPlan.code} />
            <input type="hidden" name="currency" value={editingPlan.currency} />
            <input type="hidden" name="sortOrder" value={editingPlan.sortOrder} />

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs text-white/65">Plan name</label>
                <input name="name" defaultValue={editingPlan.name} className={`mt-1 ${inputDarkClass}`} />
              </div>
              <div>
                <label className="text-xs text-white/65">Description</label>
                <input
                  name="description"
                  defaultValue={editingPlan.description}
                  className={`mt-1 ${inputDarkClass}`}
                />
              </div>
              <div>
                <label className="text-xs text-white/65">Monthly price (minor units)</label>
                <input
                  name="monthlyPriceMinor"
                  defaultValue={editingPlan.monthlyPriceMinor}
                  className={`mt-1 ${inputDarkClass}`}
                />
              </div>
              <div>
                <label className="text-xs text-white/65">Annual price (minor units)</label>
                <input
                  name="annualPriceMinor"
                  defaultValue={editingPlan.annualPriceMinor}
                  className={`mt-1 ${inputDarkClass}`}
                />
              </div>
              <div>
                <label className="text-xs text-white/65">Max products (-1 unlimited)</label>
                <input
                  name="maxProducts"
                  type="number"
                  defaultValue={editingPlan.maxProductsNum}
                  className={`mt-1 ${inputDarkClass}`}
                />
              </div>
              <div>
                <label className="text-xs text-white/65">Max staff (-1 unlimited)</label>
                <input
                  name="maxStaff"
                  type="number"
                  defaultValue={editingPlan.maxStaffNum}
                  className={`mt-1 ${inputDarkClass}`}
                />
              </div>
              <div>
                <label className="text-xs text-white/65">Custom domains (-1 unlimited)</label>
                <input
                  name="customDomains"
                  type="number"
                  defaultValue={editingPlan.customDomainsNum}
                  className={`mt-1 ${inputDarkClass}`}
                />
              </div>
              <div>
                <label className="text-xs text-white/65">Storage (MB)</label>
                <input
                  name="storageMb"
                  type="number"
                  defaultValue={editingPlan.storageMbNum}
                  className={`mt-1 ${inputDarkClass}`}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs text-white/65">AI credits / month</label>
                <input
                  name="aiCreditsMonthly"
                  type="number"
                  defaultValue={editingPlan.aiCreditsMonthlyNum}
                  className={`mt-1 ${inputDarkClass}`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs text-white/80">
              <label className="flex items-center gap-2">
                <input type="checkbox" name="isActive" value="true" defaultChecked={editingPlan.isActive} className="accent-[#B8F22C]" />
                Active
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="isPublic" value="true" defaultChecked={editingPlan.isPublic} className="accent-[#B8F22C]" />
                Public
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="featureCustomDomain" value="true" defaultChecked={editingPlan.features.customDomain} className="accent-[#B8F22C]" />
                Custom domains
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="featureAdvancedAnalytics" value="true" defaultChecked={editingPlan.features.advancedAnalytics} className="accent-[#B8F22C]" />
                Advanced analytics
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="featureAiAccess" value="true" defaultChecked={editingPlan.features.aiAccess} className="accent-[#B8F22C]" />
                AI access
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="featureMarketingTools" value="true" defaultChecked={editingPlan.features.marketingTools} className="accent-[#B8F22C]" />
                Marketing tools
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="featureIntegrations" value="true" defaultChecked={editingPlan.features.integrations} className="accent-[#B8F22C]" />
                Integrations
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="featurePrioritySupport" value="true" defaultChecked={editingPlan.features.prioritySupport} className="accent-[#B8F22C]" />
                Priority support
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                className="h-9 rounded-lg border border-white/20 px-4 text-xs font-semibold text-white hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="h-9 rounded-full bg-[#B8F22C] px-5 text-xs font-bold text-[#031B0E] hover:bg-[#A7E31B] disabled:opacity-60"
              >
                {isPending ? "Saving..." : "Save plan"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
