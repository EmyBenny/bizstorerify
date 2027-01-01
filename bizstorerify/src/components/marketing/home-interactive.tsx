"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  Car,
  ChevronLeft,
  ChevronRight,
  Download,
  Globe,
  Home,
  Laptop,
  LayoutDashboard,
  Megaphone,
  Package,
  Settings,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Users,
  Watch,
} from "lucide-react";
import { BizstorerifyLogo } from "@/components/brand/bizstorerify-logo";

export function HeroDeviceShowcase() {
  return (
    <div className="relative mx-auto w-full max-w-[580px] pt-4 pb-8 lg:pt-2 lg:pb-2">
      {/* Subtle diagonal glow behind devices */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-6 top-6 h-72 w-72 rounded-full bg-[#B8F22C]/22 blur-[90px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-6 bottom-6 h-60 w-60 rounded-full bg-[#1C8D3C]/35 blur-[80px]"
      />

      {/* Playful lime accent strokes matching the reference art */}
      <svg
        aria-hidden="true"
        viewBox="0 0 60 60"
        className="pointer-events-none absolute left-[18%] -top-1 hidden h-11 w-11 text-[#B8F22C] sm:block"
        fill="none"
      >
        <path d="M12 36L20 44" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M26 18L29 31" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M44 20L38 30" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
      </svg>

      {/* Back Tablet: Merchant Dashboard */}
      <div className="relative ml-auto w-[86%] rounded-[22px] border-[5px] border-[#0E1E14] bg-[#0B1710] p-1.5 shadow-[0_32px_80px_-20px_rgba(0,0,0,0.75)] transition-transform duration-300 lg:rotate-[3deg] lg:hover:rotate-[1deg]">
        <div className="grid min-h-[290px] grid-cols-[118px_1fr] overflow-hidden rounded-[15px] bg-[#F7FAF6] sm:min-h-[330px] sm:grid-cols-[136px_1fr]">
          {/* Sidebar */}
          <div className="flex flex-col bg-[#081F12] p-3 text-[#B7CEC0]">
            <div className="mb-4 px-1">
              <BizstorerifyLogo tone="dark" size="sm" />
            </div>
            <div className="space-y-1 text-[11px] font-medium">
              <div className="flex items-center gap-2 rounded-lg bg-[#B8F22C] px-2.5 py-1.5 font-semibold text-[#031B0E]">
                <LayoutDashboard className="h-3.5 w-3.5 shrink-0" />
                <span>Dashboard</span>
              </div>
              {[
                { icon: ShoppingBag, label: "My Store" },
                { icon: Package, label: "Products" },
                { icon: ShoppingCart, label: "Orders" },
                { icon: Users, label: "Customers" },
                { icon: BarChart3, label: "Analytics" },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[#9DB8A8]"
                >
                  <item.icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Main Dashboard Area */}
          <div className="flex flex-col justify-between p-4 sm:p-5">
            <div>
              <p className="text-[11px] font-medium text-[#476354]">
                Welcome back, Store Owner
              </p>
              <div className="mt-2 rounded-xl border border-[#DCE7DC] bg-white p-2.5">
                <svg viewBox="0 0 240 62" className="h-12 w-full" fill="none" aria-hidden="true">
                  <defs>
                    <linearGradient id="heroSparkFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#65D331" stopOpacity="0.32" />
                      <stop offset="100%" stopColor="#65D331" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M0 48 C28 46, 38 30, 62 32 C84 34, 96 42, 120 26 C144 10, 160 22, 184 18 C206 14, 222 8, 240 12 L240 62 L0 62 Z"
                    fill="url(#heroSparkFill)"
                  />
                  <path
                    d="M0 48 C28 46, 38 30, 62 32 C84 34, 96 42, 120 26 C144 10, 160 22, 184 18 C206 14, 222 8, 240 12"
                    stroke="#36B224"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            </div>

            <div className="mt-3 rounded-xl border border-[#DCE7DC] bg-white p-3">
              <div className="flex items-end justify-between gap-2">
                <div>
                  <p className="text-[10px] font-medium text-[#5A7566]">Sample total sales</p>
                  <p className="mt-0.5 font-mono text-lg font-bold tracking-tight text-[#072415] tabular-nums sm:text-xl">
                    ₦742,000
                  </p>
                </div>
                <span className="text-[11px] font-semibold text-[#237B14] tabular-nums">
                  +24.8%
                </span>
              </div>
              <div className="mt-3 flex h-12 items-end gap-1.5">
                {[36, 48, 32, 62, 54, 74, 68, 88, 76, 96].map((pct, i) => (
                  <div
                    key={i}
                    className="flex-1 rounded-t-sm"
                    style={{
                      height: `${pct}%`,
                      background:
                        i >= 7
                          ? "linear-gradient(180deg, #9CE623 0%, #258A17 100%)"
                          : "linear-gradient(180deg, #B9EFA1 0%, #55BB34 100%)",
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Front Phone: Live Mobile Storefront */}
      <div className="biz-float-slow relative -mt-44 ml-1 w-[178px] rounded-[28px] border-[5px] border-[#0E1E14] bg-[#09150E] p-1 shadow-[0_28px_60px_-14px_rgba(0,0,0,0.8)] sm:-mt-52 sm:ml-2 sm:w-[196px] lg:-rotate-[4deg]">
        {/* Phone notch */}
        <div className="mx-auto mt-1 mb-1 h-1.5 w-12 rounded-full bg-white/15" />

        <div className="overflow-hidden rounded-[22px] bg-white text-[#072415]">
          {/* Phone header */}
          <div className="flex items-center justify-between px-3 py-2">
            <span className="font-display text-[11px] font-extrabold tracking-tight text-[#072415]">
              Biz<span className="text-[#2D8D16]">storerify</span>
            </span>
            <ShoppingBag className="h-3.5 w-3.5 text-[#072415]" />
          </div>

          {/* Hero editorial card with real generated lifestyle photo */}
          <div className="relative h-[168px] w-full overflow-hidden">
            <Image
              src="/images/storefront-hero.jpg"
              alt="Sample Bizstorerify fashion storefront preview"
              fill
              priority
              sizes="200px"
              className="object-cover object-top"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#031B0E]/88 via-[#031B0E]/35 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-3">
              <p className="font-display text-[13px] font-bold leading-tight text-white">
                Premium Quality. Better Living.
              </p>
              <span className="mt-2 inline-flex items-center rounded-full bg-[#B8F22C] px-3 py-1 text-[10px] font-bold text-[#031B0E]">
                Shop now
              </span>
            </div>
          </div>

          {/* Mini product grid */}
          <div className="grid grid-cols-2 gap-2 bg-[#F6F8F5] p-2.5">
            <div className="overflow-hidden rounded-lg bg-white p-1">
              <div className="relative aspect-square w-full overflow-hidden rounded-md bg-[#EEF3ED]">
                <Image
                  src="/images/product-sneaker.jpg"
                  alt="Sample leather sneaker product"
                  fill
                  sizes="90px"
                  className="object-cover"
                />
              </div>
              <p className="mt-1 truncate text-[9px] font-semibold text-[#072415]">
                Court Sneaker
              </p>
            </div>
            <div className="flex flex-col justify-between rounded-lg bg-[#052312] p-2 text-white">
              <p className="text-[9px] font-medium text-[#B8F22C]">New drop</p>
              <div>
                <p className="text-[10px] font-bold leading-tight">Autumn Edit</p>
                <p className="mt-0.5 font-mono text-[9px] text-[#CBE0D2] tabular-nums">
                  From ₦28,000
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <p className="mt-3 text-right text-[11px] font-medium text-[#8EB09A]">
        Illustrative merchant &amp; storefront preview
      </p>
    </div>
  );
}

type HubTabId = "overview" | "orders" | "analytics" | "domains";

const HUB_TABS: Array<{
  id: HubTabId;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "orders", label: "Orders", icon: ShoppingCart },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "domains", label: "Domains", icon: Globe },
];

const CHART_BARS = [
  { day: "Mon", amount: "₦64,000", height: 34 },
  { day: "Tue", amount: "₦88,500", height: 48 },
  { day: "Wed", amount: "₦71,200", height: 39 },
  { day: "Thu", amount: "₦118,000", height: 64 },
  { day: "Fri", amount: "₦96,400", height: 53 },
  { day: "Sat", amount: "₦142,900", height: 78 },
  { day: "Sun", amount: "₦161,000", height: 92 },
];

export function InteractiveBusinessHub() {
  const [activeTab, setActiveTab] = useState<HubTabId>("overview");
  const [hoveredBar, setHoveredBar] = useState<number | null>(null);
  const activeBar = hoveredBar !== null ? CHART_BARS[hoveredBar] : undefined;

  return (
    <section
      id="hub"
      className="relative overflow-hidden border-t border-white/10 bg-[#042010] py-20 text-white lg:py-24"
    >
      {/* Subtle atmospheric glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-[-10%] top-[-15%] h-[420px] w-[420px] rounded-full bg-[#38B024]/25 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-[-8%] bottom-[-20%] h-[360px] w-[360px] rounded-full bg-[#B8F22C]/12 blur-[110px]"
      />

      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B8F22C]">
            Your complete business hub
          </p>
          <h2 className="mt-3 font-display text-[clamp(2rem,3.4vw,3rem)] font-bold leading-[1.08] tracking-[-0.025em] text-white">
            One platform.
            <br />
            Complete control.
          </h2>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-[#C5D8CB] md:text-base">
            Manage products, track orders, understand customers, verify custom
            domains, and grow revenue from a single calm workspace.
          </p>

          {/* Interactive preview switcher */}
          <div
            role="tablist"
            aria-label="Preview dashboard views"
            className="mt-7 inline-flex flex-wrap gap-1.5 rounded-2xl border border-white/12 bg-white/5 p-1.5"
          >
            {HUB_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex h-9 items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? "bg-[#B8F22C] text-[#031B0E]"
                      : "text-[#D3E3D9] hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-8">
            <Link
              href="/register"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#B8F22C] px-7 text-sm font-bold text-[#031B0E] transition-colors hover:bg-[#A7E31B] whitespace-nowrap"
            >
              <span>Explore all features</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* Interactive angled dashboard preview */}
        <div className="relative">
          <div className="rounded-[24px] border-[5px] border-[#0C1D13] bg-[#0B1710] p-1.5 shadow-[0_32px_80px_-24px_rgba(0,0,0,0.8)] lg:rotate-[1.5deg]">
            <div className="grid min-h-[340px] grid-cols-1 overflow-hidden rounded-[18px] bg-[#F7FAF6] text-[#072415] sm:grid-cols-[175px_1fr]">
              {/* Left dark sidebar */}
              <div className="hidden flex-col justify-between bg-[#081F12] p-4 sm:flex">
                <div>
                  <div className="mb-5">
                    <BizstorerifyLogo tone="dark" size="sm" />
                  </div>
                  <div className="space-y-1 text-xs font-medium">
                    {[
                      { id: "overview" as HubTabId, label: "Overview", icon: LayoutDashboard },
                      { id: "orders" as HubTabId, label: "Orders", icon: ShoppingCart },
                      { id: "analytics" as HubTabId, label: "Analytics", icon: BarChart3 },
                      { id: "domains" as HubTabId, label: "Domains", icon: Globe },
                    ].map((nav) => {
                      const Icon = nav.icon;
                      const isActive = activeTab === nav.id;
                      return (
                        <button
                          key={nav.id}
                          type="button"
                          onClick={() => setActiveTab(nav.id)}
                          className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-colors ${
                            isActive
                              ? "bg-[#B8F22C] font-semibold text-[#031B0E]"
                              : "text-[#A7C0B0] hover:bg-white/10 hover:text-white"
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span>{nav.label}</span>
                        </button>
                      );
                    })}
                    <div className="flex items-center gap-2.5 px-3 py-2 text-[#7FA08C]">
                      <Megaphone className="h-3.5 w-3.5 shrink-0" />
                      <span>Marketing</span>
                    </div>
                    <div className="flex items-center gap-2.5 px-3 py-2 text-[#7FA08C]">
                      <Settings className="h-3.5 w-3.5 shrink-0" />
                      <span>Settings</span>
                    </div>
                  </div>
                </div>
                <p className="px-2 text-[10px] text-[#6E8E7A]">Sample preview</p>
              </div>

              {/* Right main content area */}
              <div className="flex flex-col justify-between p-5 sm:p-6">
                {activeTab === "overview" ? (
                  <>
                    <div>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div>
                          <h3 className="font-display text-lg font-bold text-[#072415]">
                            Business Overview
                          </h3>
                          <p className="text-xs text-[#547161]">
                            Your store&apos;s performance snapshot
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-[#237B14]">
                          Example data
                        </span>
                      </div>

                      <div className="mt-5 grid grid-cols-2 gap-3">
                        <div className="rounded-xl border border-[#DCE7DC] bg-white p-3.5">
                          <p className="text-[11px] font-medium text-[#5A7566]">Total Orders</p>
                          <p className="mt-1 font-mono text-2xl font-bold text-[#072415] tabular-nums">
                            1,284
                          </p>
                        </div>
                        <div className="rounded-xl border border-[#DCE7DC] bg-white p-3.5">
                          <p className="text-[11px] font-medium text-[#5A7566]">Total Sales</p>
                          <p className="mt-1 font-mono text-2xl font-bold text-[#072415] tabular-nums">
                            ₦742,000
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-5 rounded-xl border border-[#DCE7DC] bg-white p-4">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-[#072415]">Weekly revenue trend</span>
                        <span className="font-mono text-[#237B14] tabular-nums">
                          {activeBar
                            ? `${activeBar.day}: ${activeBar.amount}`
                            : "Hover a bar"}
                        </span>
                      </div>
                      <div className="mt-3 flex h-28 items-end gap-2">
                        {CHART_BARS.map((bar, idx) => (
                          <button
                            key={bar.day}
                            type="button"
                            onMouseEnter={() => setHoveredBar(idx)}
                            onMouseLeave={() => setHoveredBar(null)}
                            onFocus={() => setHoveredBar(idx)}
                            onBlur={() => setHoveredBar(null)}
                            className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                            aria-label={`${bar.day}: ${bar.amount}`}
                          >
                            <span
                              className="w-full rounded-t-md transition-transform duration-150 group-hover:scale-y-105 origin-bottom"
                              style={{
                                height: `${bar.height}%`,
                                background:
                                  hoveredBar === idx
                                    ? "#072415"
                                    : idx >= 5
                                      ? "linear-gradient(180deg, #B8F22C 0%, #248515 100%)"
                                      : "linear-gradient(180deg, #B9EFA1 0%, #4FB831 100%)",
                              }}
                            />
                            <span className="text-[10px] font-medium text-[#5A7566]">
                              {bar.day}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                ) : null}

                {activeTab === "orders" ? (
                  <div className="space-y-4">
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#072415]">
                        Order Fulfillment
                      </h3>
                      <p className="text-xs text-[#547161]">
                        Track paid orders, refunds, and digital downloads cleanly
                      </p>
                    </div>
                    <div className="divide-y divide-[#E2EBE1] rounded-xl border border-[#DCE7DC] bg-white">
                      {[
                        { id: "#BZ-4092", customer: "Adaeze O.", total: "₦48,500", status: "Paid · Shipped" },
                        { id: "#BZ-4091", customer: "Tunde B.", total: "₦19,000", status: "Paid · Processing" },
                        { id: "#BZ-4090", customer: "Ngozi K.", total: "₦112,000", status: "Paid · Delivered" },
                        { id: "#BZ-4089", customer: "Chidi M.", total: "₦12,500", status: "Digital · Sent" },
                      ].map((row) => (
                        <div
                          key={row.id}
                          className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                        >
                          <div>
                            <p className="font-mono font-semibold text-[#072415] tabular-nums">
                              {row.id}
                            </p>
                            <p className="text-[#5A7566]">{row.customer}</p>
                          </div>
                          <div className="text-right">
                            <p className="font-mono font-bold text-[#072415] tabular-nums">
                              {row.total}
                            </p>
                            <p className="font-medium text-[#237B14]">{row.status}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {activeTab === "analytics" ? (
                  <div className="space-y-4">
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#072415]">
                        Accurate Financial Analytics
                      </h3>
                      <p className="text-xs text-[#547161]">
                        Gross sales, discounts, refunds, and net revenue separated accurately
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      {[
                        { label: "Gross Sales", value: "₦810,500" },
                        { label: "Discounts", value: "₦34,000" },
                        { label: "Refunds", value: "₦18,500" },
                        { label: "Net Sales", value: "₦758,000" },
                      ].map((item) => (
                        <div
                          key={item.label}
                          className="rounded-xl border border-[#DCE7DC] bg-white p-3.5"
                        >
                          <p className="text-[11px] font-medium text-[#5A7566]">{item.label}</p>
                          <p className="mt-1 font-mono text-lg font-bold text-[#072415] tabular-nums">
                            {item.value}
                          </p>
                        </div>
                      ))}
                    </div>
                    <p className="rounded-xl border border-[#DCE7DC] bg-[#EEF4ED] px-3.5 py-2.5 text-xs text-[#314E3E]">
                      Integer minor-unit calculations prevent rounding drift across NGN and multi-currency stores.
                    </p>
                  </div>
                ) : null}

                {activeTab === "domains" ? (
                  <div className="space-y-4">
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#072415]">
                        Domains &amp; Email Safety
                      </h3>
                      <p className="text-xs text-[#547161]">
                        Connect your existing domain without touching business email records
                      </p>
                    </div>
                    <div className="space-y-2.5">
                      {[
                        { host: "yourbrand.bizstorerify.com", detail: "Free subdomain · Always active" },
                        { host: "shop.yourbrand.com", detail: "Custom domain · DNS verified & SSL ready" },
                        { host: "MX / SPF / DKIM / DMARC", detail: "Google Workspace & Zoho untouched" },
                      ].map((d) => (
                        <div
                          key={d.host}
                          className="flex flex-col gap-0.5 rounded-xl border border-[#DCE7DC] bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <span className="font-mono text-xs font-semibold text-[#072415]">
                            {d.host}
                          </span>
                          <span className="text-xs font-medium text-[#237B14]">{d.detail}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const INDUSTRIES = [
  {
    id: "fashion",
    label: "Fashion",
    icon: Shirt,
    tint: "bg-[#FDF1F3] text-[#B3264F]",
    summary: "Size and color variants, lookbook collections, discount codes, and mobile-first checkout.",
  },
  {
    id: "electronics",
    label: "Electronics",
    icon: Laptop,
    tint: "bg-[#EFF4FF] text-[#1D4ED8]",
    summary: "Structured SKU tracking, stock alerts, warranties, and direct Paystack bank settlement.",
  },
  {
    id: "beauty",
    label: "Beauty",
    icon: Sparkles,
    tint: "bg-[#FBF2F8] text-[#9D174D]",
    summary: "Curated bundles, repeat-buyer retention tracking, abandoned cart recovery, and promotions.",
  },
  {
    id: "grocery",
    label: "Grocery",
    icon: ShoppingCart,
    tint: "bg-[#F0F9EB] text-[#2A7A13]",
    summary: "Fast mobile ordering, category filters, real-time inventory counts, and delivery tracking.",
  },
  {
    id: "automotive",
    label: "Automotive",
    icon: Car,
    tint: "bg-[#FFF3EE] text-[#B53D1B]",
    summary: "Detailed parts catalogs, bulk inventory updates, verified custom domains, and staff roles.",
  },
  {
    id: "home",
    label: "Home & Living",
    icon: Home,
    tint: "bg-[#F3F5F0] text-[#355543]",
    summary: "Clean visual themes, shipping fee rules, invoice exports, and customer history views.",
  },
  {
    id: "digital",
    label: "Digital Goods",
    icon: Download,
    tint: "bg-[#F0F7F4] text-[#0F6953]",
    summary: "Protected private download links with expiry limits for ebooks, templates, and courses.",
  },
  {
    id: "accessories",
    label: "Accessories",
    icon: Watch,
    tint: "bg-[#F6F3EC] text-[#7A5913]",
    summary: "Gift-ready collections, coupon limits, product performance analytics, and WhatsApp sharing.",
  },
];

export function IndustriesCarousel() {
  const [selectedId, setSelectedId] = useState("fashion");
  const railRef = useRef<HTMLDivElement>(null);

  const selected = INDUSTRIES.find((i) => i.id === selectedId) ?? INDUSTRIES[0]!;

  const scrollRail = (direction: "prev" | "next") => {
    const el = railRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction === "next" ? 280 : -280,
      behavior: "smooth",
    });
  };

  return (
    <section id="industries" className="border-t border-[#E2EAE1] bg-[#F6F8F5] py-20">
      <div className="mx-auto max-w-6xl px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-display text-[clamp(1.85rem,3vw,2.6rem)] font-bold tracking-[-0.025em] text-[#072415]">
            Built for every type of business
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#486254] md:text-base">
            From fashion to electronics, Bizstorerify adapts cleanly to how you sell.
          </p>
        </div>

        <div className="relative mt-10 flex items-center gap-3">
          <button
            type="button"
            onClick={() => scrollRail("prev")}
            aria-label="Scroll industries left"
            className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#D4DFD3] bg-white text-[#072415] transition-colors hover:border-[#072415] sm:inline-flex"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div
            ref={railRef}
            className="biz-no-scrollbar flex flex-1 gap-3.5 overflow-x-auto scroll-smooth py-2"
          >
            {INDUSTRIES.map((industry) => {
              const Icon = industry.icon;
              const active = industry.id === selectedId;
              return (
                <button
                  key={industry.id}
                  type="button"
                  onClick={() => setSelectedId(industry.id)}
                  className={`flex min-w-[138px] shrink-0 flex-col items-center gap-3 rounded-2xl border bg-white px-4 py-5 text-center transition-all duration-150 ${
                    active
                      ? "border-[#237B14] shadow-[0_8px_24px_-12px_rgba(6,43,22,0.28)]"
                      : "border-[#E1EAE0] hover:border-[#B6CBB5]"
                  }`}
                >
                  <span
                    className={`flex h-12 w-12 items-center justify-center rounded-xl ${industry.tint}`}
                  >
                    <Icon className="h-6 w-6" />
                  </span>
                  <span className="text-sm font-semibold text-[#072415] whitespace-nowrap">
                    {industry.label}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => scrollRail("next")}
            aria-label="Scroll industries right"
            className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#D4DFD3] bg-white text-[#072415] transition-colors hover:border-[#072415] sm:inline-flex"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#DCE6DA] bg-white px-6 py-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-bold text-[#072415]">
              {selected.label} stores on Bizstorerify
            </p>
            <p className="mt-1 text-sm text-[#486254]">{selected.summary}</p>
          </div>
          <Link
            href="/register"
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-[#062B16] px-5 text-xs font-bold text-[#B8F22C] transition-colors hover:bg-[#0B3E21] whitespace-nowrap"
          >
            <span>Start {selected.label} store</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}
