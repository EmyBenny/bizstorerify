"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  CreditCard,
  Eye,
  LayoutDashboard,
  Lock,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  Store,
  TrendingUp,
  X,
} from "lucide-react";
import { BizstorerifyLogo } from "@/components/brand/bizstorerify-logo";

export type PortalTab = "overview" | "merchants" | "subscriptions" | "financials" | "settings";

export interface PortalOverviewData {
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

export interface PortalMerchantRow {
  id: string;
  businessName: string;
  subdomain: string;
  status: "active" | "trial" | "grace_period" | "suspended" | "expired" | string;
  planName: string;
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
  monthlyFormatted: string;
  annualFormatted: string;
  isActive: boolean;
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
  byPeriod: Array<{ period: string; revenueNumber: number; revenueFormatted: string; count: number }>;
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
  defaultCurrency: string;
  graceDays: number;
  reservationDays: number;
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
  { id: "merchants", label: "Merchants", icon: Store },
  { id: "subscriptions", label: "Plans & Subs", icon: CreditCard },
  { id: "financials", label: "Financials", icon: TrendingUp },
  { id: "settings", label: "Settings", icon: Settings },
];

const STATUS_FILTERS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "trial", label: "Trial" },
  { value: "grace_period", label: "Grace period" },
  { value: "suspended", label: "Suspended" },
] as const;

function formatStatusLabel(status: string): string {
  return status.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

function getStatusTextColor(status: string): string {
  if (status === "active" || status === "succeeded" || status === "paid") return "text-[#B8F22C]";
  if (status === "trial" || status === "grace_period" || status === "pending") {
    return "text-amber-300";
  }
  return "text-rose-300";
}

export function SuperAdminPortalClient({
  mode,
  viewerEmail,
  viewerRole,
  viewerAal,
  overview,
  merchants,
  plans,
  financials,
  settings,
}: SuperAdminPortalProps) {
  const [activeTab, setActiveTab] = useState<PortalTab>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [merchantSearch, setMerchantSearch] = useState("");
  const [merchantStatus, setMerchantStatus] = useState("all");
  const [billingView, setBillingView] = useState<"monthly" | "annual">("monthly");

  const filteredMerchants = useMemo(() => {
    const q = merchantSearch.trim().toLowerCase();
    return merchants.filter((m) => {
      if (merchantStatus !== "all" && m.status !== merchantStatus) return false;
      if (!q) return true;
      return (
        m.businessName.toLowerCase().includes(q) ||
        m.subdomain.toLowerCase().includes(q) ||
        m.planName.toLowerCase().includes(q)
      );
    });
  }, [merchants, merchantSearch, merchantStatus]);

  const maxPeriodRevenue = useMemo(() => {
    const vals = financials.byPeriod.map((p) => p.revenueNumber);
    return Math.max(...vals, 1);
  }, [financials.byPeriod]);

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
        <p className="mt-0.5 text-xs text-white/75">
          {mode === "live" ? "Live platform console" : "Read-only preview"}
        </p>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2" aria-label="Super admin sections">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setMobileMenuOpen(false);
              }}
              aria-current={active ? "page" : undefined}
              className={`flex w-full items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors duration-150 ${
                active
                  ? "bg-[#124023] text-white"
                  : "text-white/70 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${active ? "text-[#B8F22C]" : "text-white/50"}`} />
              <span>{tab.label}</span>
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
            <span>Open Full Admin Tools</span>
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
      {/* Desktop sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-20 lg:block lg:w-64 lg:border-r lg:border-white/10">
        {sidebarBody}
      </aside>

      {/* Mobile drawer */}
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
        {/* Top bar */}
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
              <div className="hidden items-center gap-2 text-xs text-white/70 sm:flex">
                <ShieldCheck className="h-4 w-4 text-[#B8F22C]" />
                <span>{viewerEmail}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#B8F22C]">{viewerRole}</span>
                <span aria-hidden="true">·</span>
                <span>{viewerAal === "aal2" ? "MFA verified" : "aal1"}</span>
              </div>
            ) : (
              <Link
                href="/login?next=/superadminportal"
                className="inline-flex h-9 items-center whitespace-nowrap rounded-full bg-[#B8F22C] px-4 text-xs font-bold text-[#031B0E] transition-colors hover:bg-[#A7E31B]"
              >
                Admin sign in
              </Link>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 p-4 sm:p-6 lg:p-8">
          {/* Mode notice */}
          {mode === "preview" ? (
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#B8F22C]/25 bg-[#0A2E19] px-4 py-3 text-xs text-[#DDF0D8] sm:flex-row sm:items-center">
              <div className="flex items-start gap-2.5 sm:items-center">
                <Eye className="mt-0.5 h-4 w-4 shrink-0 text-[#B8F22C] sm:mt-0" />
                <p>
                  <span className="font-semibold text-white">Preview mode:</span> Showing
                  illustrative sample data only — no real merchant records or revenue are exposed
                  here. Sign in with an active Platform Admin account to manage live data.
                </p>
              </div>
              <Link
                href="/"
                className="shrink-0 whitespace-nowrap font-semibold text-[#B8F22C] hover:underline"
              >
                Back to home
              </Link>
            </div>
          ) : null}

          {/* Mobile quick tab bar */}
          <div className="biz-no-scrollbar flex gap-1 overflow-x-auto rounded-xl border border-white/10 bg-[#082414] p-1 lg:hidden">
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    active ? "bg-[#B8F22C] text-[#031B0E]" : "text-white/70 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* OVERVIEW TAB */}
          {activeTab === "overview" ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                    Platform Overview
                  </h1>
                  <p className="mt-1 text-sm text-white/65">
                    SaaS subscriptions, merchant stores, and platform health across Bizstorerify.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("financials")}
                  className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-white/[0.06] px-4 text-xs font-semibold text-white transition-colors hover:bg-white/12"
                >
                  View financials
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: "Total merchants", value: overview.totalMerchants.toLocaleString() },
                  {
                    label: "Active stores",
                    value: `${overview.activeStores.toLocaleString()} / ${overview.totalStores.toLocaleString()}`,
                  },
                  {
                    label: "Active subscriptions",
                    value: overview.activeSubscriptions.toLocaleString(),
                  },
                  {
                    label: "New merchants (30d)",
                    value: overview.newRegistrations30d.toLocaleString(),
                  },
                  { label: "MRR (SaaS)", value: overview.mrrFormatted },
                  { label: "ARR (SaaS)", value: overview.arrFormatted },
                  { label: "Net SaaS revenue", value: overview.netRevenueFormatted },
                  {
                    label: "Suspended stores",
                    value: overview.suspendedStores.toLocaleString(),
                  },
                ].map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-xl border border-white/10 bg-[#082414] p-5"
                  >
                    <p className="text-xs text-white/60">{metric.label}</p>
                    <p className="mt-2 font-mono text-xl font-semibold tabular-nums text-white">
                      {metric.value}
                    </p>
                  </div>
                ))}
              </section>

              <section className="rounded-xl border border-white/10 bg-[#082414] p-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <p className="text-sm font-semibold text-white">
                      Merchant store GMV (separate from SaaS revenue)
                    </p>
                    <p className="mt-0.5 text-xs text-white/60">
                      Customer orders paid directly to merchant Paystack accounts. Never mixed
                      into Bizstorerify subscription revenue.
                    </p>
                  </div>
                  <p className="font-mono text-lg font-semibold tabular-nums text-[#B8F22C]">
                    {overview.merchantGmvFormatted}
                  </p>
                </div>
              </section>

              <div className="grid gap-6 lg:grid-cols-5">
                {/* Revenue trend bars */}
                <section className="rounded-xl border border-white/10 bg-[#082414] p-5 lg:col-span-2">
                  <h2 className="font-display text-sm font-semibold text-white">
                    SaaS revenue trend
                  </h2>
                  <p className="mt-0.5 text-xs text-white/55">Monthly collected subscriptions</p>
                  {financials.byPeriod.length === 0 ? (
                    <p className="mt-6 text-xs text-white/50">No billing periods recorded yet.</p>
                  ) : (
                    <div className="mt-6 flex h-44 items-end gap-2.5">
                      {financials.byPeriod.map((item) => {
                        const heightPct = Math.max(
                          8,
                          Math.round((item.revenueNumber / maxPeriodRevenue) * 100),
                        );
                        return (
                          <div
                            key={item.period}
                            className="flex flex-1 flex-col items-center justify-end gap-2"
                          >
                            <div
                              className="w-full rounded-t-md bg-[#B8F22C]/85 transition-opacity hover:bg-[#B8F22C]"
                              style={{ height: `${heightPct}%` }}
                              title={`${item.period}: ${item.revenueFormatted}`}
                            />
                            <span className="truncate text-[10px] tabular-nums text-white/60">
                              {item.period}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Recent activity */}
                <section className="rounded-xl border border-white/10 bg-[#082414] p-5 lg:col-span-3">
                  <h2 className="font-display text-sm font-semibold text-white">
                    Recent platform activity
                  </h2>
                  {overview.recentActivities.length === 0 ? (
                    <p className="mt-4 text-xs text-white/55">No audit activity recorded yet.</p>
                  ) : (
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full min-w-[460px] text-left text-xs">
                        <thead className="border-b border-white/10 text-white/55">
                          <tr>
                            <th className="pb-2 font-medium">Action</th>
                            <th className="pb-2 font-medium">Actor</th>
                            <th className="pb-2 font-medium">Resource</th>
                            <th className="pb-2 text-right font-medium">Time</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06]">
                          {overview.recentActivities.map((act) => (
                            <tr key={act.id}>
                              <td className="py-2.5 font-mono text-[#B8F22C]">{act.action}</td>
                              <td className="py-2.5 text-white/80">{act.actorType}</td>
                              <td className="py-2.5 text-white/60">{act.resourceType}</td>
                              <td className="py-2.5 text-right tabular-nums text-white/55">
                                {act.createdAt}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            </div>
          ) : null}

          {/* MERCHANTS TAB */}
          {activeTab === "merchants" ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                    Merchants
                  </h1>
                  <p className="mt-1 text-sm text-white/65">
                    Search, filter, and monitor every merchant workspace on Bizstorerify.
                  </p>
                </div>
                {mode === "live" ? (
                  <Link
                    href="/super-admin/merchants"
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#B8F22C] px-4 text-xs font-bold text-[#031B0E] hover:bg-[#A7E31B]"
                  >
                    Manage live merchants
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                ) : null}
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative w-full max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
                  <input
                    type="search"
                    value={merchantSearch}
                    onChange={(e) => setMerchantSearch(e.target.value)}
                    placeholder="Search business, domain, or plan..."
                    className="h-10 w-full rounded-xl border border-white/15 bg-[#082414] pl-9 pr-3 text-sm text-white placeholder:text-white/40 focus:border-[#B8F22C] focus:outline-none"
                  />
                </div>

                <div className="biz-no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl border border-white/10 bg-[#082414] p-1">
                  {STATUS_FILTERS.map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() => setMerchantStatus(f.value)}
                      className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                        merchantStatus === f.value
                          ? "bg-[#154B2A] text-[#B8F22C]"
                          : "text-white/65 hover:text-white"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#082414]">
                <table className="w-full min-w-[720px] text-left text-xs">
                  <thead className="border-b border-white/10 text-white/55">
                    <tr>
                      <th className="px-4 py-3 font-medium">Business</th>
                      <th className="px-4 py-3 font-medium">Store address</th>
                      <th className="px-4 py-3 font-medium">Plan</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 text-right font-medium">Products</th>
                      <th className="px-4 py-3 text-right font-medium">Staff</th>
                      <th className="px-4 py-3 text-right font-medium">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {filteredMerchants.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-white/55">
                          No merchants match your current search or filter.
                        </td>
                      </tr>
                    ) : (
                      filteredMerchants.map((m) => (
                        <tr key={m.id} className="transition-colors hover:bg-white/[0.03]">
                          <td className="px-4 py-3 font-semibold text-white">
                            {m.businessName}
                            <span className="ml-2 font-normal text-white/45">{m.countryCode}</span>
                          </td>
                          <td className="px-4 py-3 font-mono text-white/70">{m.subdomain}</td>
                          <td className="px-4 py-3 text-white/80">{m.planName}</td>
                          <td className={`px-4 py-3 font-medium ${getStatusTextColor(m.status)}`}>
                            {formatStatusLabel(m.status)}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-white/80">
                            {m.productsCount.toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-white/80">
                            {m.staffCount.toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-white/55">
                            {m.createdAt}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* PLANS & SUBSCRIPTIONS TAB */}
          {activeTab === "subscriptions" ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                    Plans &amp; Subscriptions
                  </h1>
                  <p className="mt-1 text-sm text-white/65">
                    Bizstorerify subscription tiers, allowances, and billing cadence.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-xl border border-white/10 bg-[#082414] p-1">
                    <button
                      type="button"
                      onClick={() => setBillingView("monthly")}
                      className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                        billingView === "monthly"
                          ? "bg-[#154B2A] text-[#B8F22C]"
                          : "text-white/65 hover:text-white"
                      }`}
                    >
                      Monthly
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillingView("annual")}
                      className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                        billingView === "annual"
                          ? "bg-[#154B2A] text-[#B8F22C]"
                          : "text-white/65 hover:text-white"
                      }`}
                    >
                      Annual
                    </button>
                  </div>
                  {mode === "live" ? (
                    <Link
                      href="/super-admin/subscriptions"
                      className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#B8F22C] px-4 text-xs font-bold text-[#031B0E] hover:bg-[#A7E31B]"
                    >
                      Edit plans
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {plans.map((plan) => (
                  <article
                    key={plan.id}
                    className="flex flex-col rounded-xl border border-white/10 bg-[#082414] p-6"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-lg font-bold text-white">{plan.name}</h2>
                      <span
                        className={`text-xs font-medium ${
                          plan.isActive ? "text-[#B8F22C]" : "text-white/45"
                        }`}
                      >
                        {plan.isActive ? "Active" : "Paused"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-white/60">{plan.description}</p>

                    <p className="mt-5 font-mono text-2xl font-bold tabular-nums text-white">
                      {billingView === "monthly" ? plan.monthlyFormatted : plan.annualFormatted}
                      <span className="ml-1 font-sans text-xs font-normal text-white/55">
                        / {billingView === "monthly" ? "month" : "year"}
                      </span>
                    </p>

                    <dl className="mt-5 space-y-2 border-t border-white/10 pt-4 text-xs">
                      <div className="flex justify-between gap-2">
                        <dt className="text-white/60">Products limit</dt>
                        <dd className="font-mono tabular-nums text-white">{plan.maxProducts}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-white/60">Staff seats</dt>
                        <dd className="font-mono tabular-nums text-white">{plan.maxStaff}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-white/60">Custom domains</dt>
                        <dd className="font-mono tabular-nums text-white">{plan.customDomains}</dd>
                      </div>
                    </dl>

                    {plan.highlights.length > 0 ? (
                      <p className="mt-4 border-t border-white/10 pt-3 text-xs leading-relaxed text-white/70">
                        {plan.highlights.join(" · ")}
                      </p>
                    ) : null}
                  </article>
                ))}
              </div>
            </div>
          ) : null}

          {/* FINANCIALS TAB */}
          {activeTab === "financials" ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                    SaaS Financials
                  </h1>
                  <p className="mt-1 text-sm text-white/65">
                    Platform subscription collections, refunds, and revenue by plan.
                  </p>
                </div>
                {mode === "live" ? (
                  <Link
                    href="/super-admin/financials"
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#B8F22C] px-4 text-xs font-bold text-[#031B0E] hover:bg-[#A7E31B]"
                  >
                    Full ledger &amp; CSV export
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                ) : null}
              </div>

              <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: "Gross SaaS revenue", value: financials.grossFormatted },
                  { label: "Refunded amount", value: financials.refundedFormatted },
                  { label: "Net SaaS revenue", value: financials.netFormatted },
                  { label: "Merchant GMV (separate)", value: financials.merchantGmvFormatted },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-white/10 bg-[#082414] p-5"
                  >
                    <p className="text-xs text-white/60">{stat.label}</p>
                    <p className="mt-2 font-mono text-xl font-semibold tabular-nums text-white">
                      {stat.value}
                    </p>
                  </div>
                ))}
              </section>

              <section className="rounded-xl border border-white/10 bg-[#082414] p-5">
                <h2 className="font-display text-sm font-semibold text-white">Revenue by plan</h2>
                {financials.byPlan.length === 0 ? (
                  <p className="mt-3 text-xs text-white/55">No subscription payments yet.</p>
                ) : (
                  <div className="mt-3 divide-y divide-white/[0.06]">
                    {financials.byPlan.map((row) => (
                      <div
                        key={row.planName}
                        className="flex items-center justify-between gap-4 py-2.5 text-xs"
                      >
                        <span className="font-medium text-white">
                          {row.planName}
                          <span className="ml-2 font-normal tabular-nums text-white/50">
                            {row.count} payment{row.count === 1 ? "" : "s"}
                          </span>
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-[#B8F22C]">
                          {row.revenueFormatted}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#082414]">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="border-b border-white/10 text-white/55">
                    <tr>
                      <th className="px-4 py-3 font-medium">Reference</th>
                      <th className="px-4 py-3 font-medium">Merchant</th>
                      <th className="px-4 py-3 font-medium">Plan</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 text-right font-medium">Amount</th>
                      <th className="px-4 py-3 text-right font-medium">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {financials.payments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-white/55">
                          No subscription transactions recorded yet.
                        </td>
                      </tr>
                    ) : (
                      financials.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="px-4 py-3 font-mono text-white/75">{p.reference}</td>
                          <td className="px-4 py-3 text-white">{p.tenantName}</td>
                          <td className="px-4 py-3 text-white/75">
                            {p.planName} · {p.interval}
                          </td>
                          <td className={`px-4 py-3 font-medium ${getStatusTextColor(p.status)}`}>
                            {formatStatusLabel(p.status)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-white">
                            {p.amountFormatted}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-white/55">
                            {p.date}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* SETTINGS TAB */}
          {activeTab === "settings" ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                    Platform Settings
                  </h1>
                  <p className="mt-1 text-sm text-white/65">
                    Governance rules, reserved subdomains, and platform administrator access.
                  </p>
                </div>
                {mode === "live" ? (
                  <Link
                    href="/super-admin/settings"
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#B8F22C] px-4 text-xs font-bold text-[#031B0E] hover:bg-[#A7E31B]"
                  >
                    Manage live settings
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                ) : null}
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div className="rounded-xl border border-white/10 bg-[#082414] p-5">
                  <p className="text-xs text-white/60">Default currency</p>
                  <p className="mt-2 font-mono text-xl font-semibold text-white">
                    {settings.defaultCurrency}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#082414] p-5">
                  <p className="text-xs text-white/60">Billing grace period</p>
                  <p className="mt-2 font-mono text-xl font-semibold tabular-nums text-white">
                    {settings.graceDays} days
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#082414] p-5">
                  <p className="text-xs text-white/60">Subdomain reservation</p>
                  <p className="mt-2 font-mono text-xl font-semibold tabular-nums text-white">
                    {settings.reservationDays} days
                  </p>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <section className="rounded-xl border border-white/10 bg-[#082414] p-5">
                  <h2 className="font-display text-sm font-semibold text-white">
                    Reserved subdomains
                  </h2>
                  <p className="mt-0.5 text-xs text-white/55">
                    Protected addresses that merchants cannot register.
                  </p>
                  <div className="mt-4 divide-y divide-white/[0.06]">
                    {settings.reservedSubdomains.length === 0 ? (
                      <p className="py-3 text-xs text-white/50">No reserved entries loaded.</p>
                    ) : (
                      settings.reservedSubdomains.slice(0, 12).map((item) => (
                        <div
                          key={item.label}
                          className="flex items-center justify-between gap-4 py-2 text-xs"
                        >
                          <span className="font-mono text-[#B8F22C]">{item.label}</span>
                          <span className="truncate text-white/60">{item.reason}</span>
                        </div>
                      ))
                    )}
                  </div>
                </section>

                <section className="rounded-xl border border-white/10 bg-[#082414] p-5">
                  <h2 className="font-display text-sm font-semibold text-white">
                    Platform administrators
                  </h2>
                  <p className="mt-0.5 text-xs text-white/55">
                    Role-based access requires active status and MFA verification in production.
                  </p>
                  <div className="mt-4 divide-y divide-white/[0.06]">
                    {settings.platformAdmins.length === 0 ? (
                      <p className="py-3 text-xs text-white/50">No administrator entries loaded.</p>
                    ) : (
                      settings.platformAdmins.map((admin) => (
                        <div
                          key={admin.label}
                          className="flex items-center justify-between gap-4 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-mono text-white">{admin.label}</p>
                            <p className="mt-0.5 text-white/55">
                              {admin.role} · MFA {admin.mfaRequired ? "required" : "optional"}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 font-medium ${
                              admin.isActive ? "text-[#B8F22C]" : "text-white/45"
                            }`}
                          >
                            {admin.isActive ? "Active" : "Inactive"}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>
            </div>
          ) : null}
        </main>
      </div>
    </div>
  );
}
