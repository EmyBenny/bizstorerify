"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  Boxes,
  Check,
  ChevronDown,
  CreditCard,
  Globe,
  HelpCircle,
  Home,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Package,
  Palette,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag,
  UserCircle,
  Users,
  X,
} from "lucide-react";
import { BizstorerifyLogo } from "@/components/brand/bizstorerify-logo";
import { getPublicLogoUrl } from "@/config/business";
import { logoutAction } from "@/modules/auth/actions";
import { switchTenantAction } from "@/modules/tenants/actions";
import type { TenantSummary } from "@/types/database";

interface DashboardShellClientProps {
  displayName: string;
  email: string;
  memberships: TenantSummary[];
  activeTenant: TenantSummary | null;
  unreadNotificationsCount: number;
  isPlatformAdmin: boolean;
  children: React.ReactNode;
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
}

const PRIMARY_NAV: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, exact: true },
  { label: "My Store", href: "/dashboard/store", icon: Store },
  { label: "Storefront", href: "/dashboard/storefront", icon: Palette },
  { label: "Products", href: "/dashboard/products", icon: Package },
  { label: "Categories", href: "/dashboard/categories", icon: Tag },
  { label: "Inventory", href: "/dashboard/inventory", icon: Boxes },
  { label: "Orders", href: "/dashboard/orders", icon: ShoppingBag },
  { label: "Payments", href: "/dashboard/payments", icon: CreditCard },
  { label: "Customers", href: "/dashboard/customers", icon: UserCircle },
  { label: "Analytics", href: "/dashboard/analytics", icon: BarChart3 },
  { label: "Marketing", href: "/dashboard/marketing", icon: Megaphone },
];

const MANAGEMENT_NAV: NavItem[] = [
  { label: "Commerce & Paystack", href: "/dashboard/settings/commerce", icon: ShoppingBag },
  { label: "Team & Staff", href: "/dashboard/team", icon: Users },
  { label: "Business Settings", href: "/dashboard/settings", icon: Settings, exact: true },
  { label: "Domains & Email", href: "/dashboard/settings/domains", icon: Globe },
  { label: "Subscription & Billing", href: "/dashboard/settings/billing", icon: CreditCard },
];

function isRouteActive(pathname: string, item: NavItem): boolean {
  if (item.exact) {
    if (item.href === "/dashboard/settings") {
      return pathname === "/dashboard/settings" || pathname === "/dashboard/settings/profile";
    }
    return pathname === item.href;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function getPageSectionLabel(pathname: string): string {
  const all = [...PRIMARY_NAV, ...MANAGEMENT_NAV];
  const matched = all.find((item) => isRouteActive(pathname, item));
  if (matched) return matched.label;
  if (pathname.startsWith("/dashboard/notifications")) return "Notifications";
  if (pathname.startsWith("/dashboard/support")) return "Help & Support";
  if (pathname.startsWith("/dashboard/settings/profile")) return "Account Profile";
  return "Dashboard";
}

function BusinessInitials({ tenant }: { tenant: TenantSummary | null }) {
  const logoUrl = getPublicLogoUrl(tenant?.logo_path);
  if (logoUrl && tenant) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logoUrl}
        alt={`${tenant.business_name} logo`}
        className="h-8 w-8 shrink-0 rounded-lg border border-white/20 bg-white object-cover"
      />
    );
  }
  const initial = (tenant?.business_name ?? "B").trim().charAt(0).toUpperCase();
  return (
    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#B8F22C] text-xs font-bold text-[#031B0E]">
      {initial}
    </span>
  );
}

export function DashboardShellClient({
  displayName,
  email,
  memberships,
  activeTenant,
  unreadNotificationsCount,
  isPlatformAdmin,
  children,
}: DashboardShellClientProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [isSwitching, startSwitching] = useTransition();

  const switcherRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (switcherRef.current && !switcherRef.current.contains(target)) {
        setSwitcherOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSwitcherOpen(false);
        setProfileOpen(false);
        setMobileOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  function handleSwitchTenant(tenantId: string) {
    setSwitcherOpen(false);
    setMobileOpen(false);
    const fd = new FormData();
    fd.set("tenantId", tenantId);
    startSwitching(async () => {
      const result = await switchTenantAction(fd);
      if (result.ok) {
        router.refresh();
      }
    });
  }

  function renderNavGroup(items: NavItem[], label: string) {
    return (
      <div>
        <p className="mb-1.5 px-3 text-[11px] font-medium text-white/45">{label}</p>
        <ul className="space-y-0.5">
          {items.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(pathname, item);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium transition-colors duration-150 ${
                    active
                      ? "bg-[#144726] text-white"
                      : "text-white/72 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? "text-[#B8F22C]" : "text-white/55"
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  const sectionLabel = getPageSectionLabel(pathname);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#062B16] text-white">
      <div className="flex h-16 shrink-0 items-center justify-between px-5">
        <Link
          href="/dashboard"
          onClick={() => setMobileOpen(false)}
          className="inline-flex items-center whitespace-nowrap"
        >
          <BizstorerifyLogo tone="dark" size="sm" />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/75 hover:bg-white/10 lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Business Switcher */}
      <div ref={switcherRef} className="relative px-3 pb-3">
        <button
          type="button"
          disabled={isSwitching}
          onClick={() => setSwitcherOpen((prev) => !prev)}
          aria-expanded={switcherOpen}
          className="flex w-full items-center justify-between gap-2.5 rounded-xl border border-white/12 bg-white/[0.06] px-2.5 py-2 text-left transition-colors hover:bg-white/12 disabled:opacity-60"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <BusinessInitials tenant={activeTenant} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                {activeTenant ? activeTenant.business_name : "No business yet"}
              </p>
              <p className="truncate text-xs capitalize text-white/60">
                {activeTenant
                  ? `${activeTenant.role} · ${activeTenant.base_currency}`
                  : "Set up your store"}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-white/60 transition-transform duration-150 ${
              switcherOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {switcherOpen ? (
          <div className="absolute left-3 right-3 top-[calc(100%-0.25rem)] z-30 rounded-xl border border-[#DCE6DA] bg-white p-1.5 text-[#072415] shadow-lg">
            {memberships.length > 0 ? (
              <div className="max-h-56 overflow-y-auto">
                <p className="px-2 py-1 text-[11px] font-medium text-[#5A7566]">Your businesses</p>
                {memberships.map((biz) => {
                  const isCurrent = biz.id === activeTenant?.id;
                  return (
                    <button
                      key={biz.id}
                      type="button"
                      onClick={() => handleSwitchTenant(biz.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm transition-colors ${
                        isCurrent
                          ? "bg-[#E8F2EA] text-[#062B16]"
                          : "text-[#183826] hover:bg-[#F5F9F4]"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">{biz.business_name}</p>
                        <p className="truncate text-xs capitalize text-[#5A7566]">
                          {biz.role} · {biz.base_currency}
                        </p>
                      </div>
                      {isCurrent ? <Check className="h-4 w-4 shrink-0 text-[#237B14]" /> : null}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="px-2 py-2 text-xs text-[#5A7566]">
                Create your first business workspace to get started.
              </p>
            )}
            <div className="mt-1 border-t border-[#E6EEE5] pt-1">
              <Link
                href="/onboarding"
                onClick={() => {
                  setSwitcherOpen(false);
                  setMobileOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold text-[#062B16] hover:bg-[#E8F2EA]"
              >
                <Plus className="h-4 w-4 shrink-0" />
                {memberships.length > 0 ? "Create new business" : "Set up your store"}
              </Link>
            </div>
          </div>
        ) : null}
      </div>

      <nav
        className="biz-no-scrollbar flex-1 space-y-5 overflow-y-auto px-3 py-2"
        aria-label="Merchant navigation"
      >
        {renderNavGroup(PRIMARY_NAV, "Store workspace")}
        {renderNavGroup(MANAGEMENT_NAV, "Management")}

        {isPlatformAdmin ? (
          <div className="border-t border-white/10 pt-3">
            <Link
              href="/superadminportal"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2.5 whitespace-nowrap rounded-xl border border-[#B8F22C]/30 bg-[#B8F22C]/10 px-3 py-2 text-sm font-medium text-[#B8F22C] transition-colors hover:bg-[#B8F22C]/20"
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span className="truncate">Super Admin Portal</span>
            </Link>
          </div>
        ) : null}
      </nav>

      <div className="border-t border-white/10 p-3">
        <Link
          href="/dashboard/support"
          onClick={() => setMobileOpen(false)}
          aria-current={pathname.startsWith("/dashboard/support") ? "page" : undefined}
          className={`flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
            pathname.startsWith("/dashboard/support")
              ? "bg-[#144726] text-white"
              : "text-white/72 hover:bg-white/10 hover:text-white"
          }`}
        >
          <HelpCircle className="h-4 w-4 shrink-0 text-white/55" />
          <span>Help &amp; Support</span>
        </Link>

        <form action={logoutAction} className="mt-1">
          <button
            type="submit"
            className="flex w-full items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium text-white/72 transition-colors hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4 shrink-0 text-white/55" />
            <span>Sign out</span>
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F8F5] text-[#072415] lg:flex">
      {/* Desktop persistent deep forest-green sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-20 lg:block lg:w-64">
        {sidebarContent}
      </aside>

      {/* Mobile drawer overlay */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-[#031B0E]/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 h-full w-72 max-w-[85vw] bg-[#062B16]">
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between gap-4 border-b border-[#DCE6DA] bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#DCE6DA] text-[#072415] hover:bg-[#F5F9F4] lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="truncate font-semibold text-[#072415]">
                {activeTenant ? activeTenant.business_name : "Merchant Workspace"}
              </span>
              <span className="hidden text-[#9FB2A6] sm:inline" aria-hidden="true">
                /
              </span>
              <span className="hidden truncate text-[#4D695A] sm:inline">{sectionLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/dashboard/products"
              className="hidden items-center gap-2 rounded-full border border-[#DCE6DA] bg-[#F6F8F5] px-4 py-1.5 text-xs text-[#4D695A] transition-colors hover:border-[#B6CBB5] hover:text-[#072415] whitespace-nowrap md:inline-flex"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Find products</span>
            </Link>

            <Link
              href="/dashboard/notifications"
              className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#DCE6DA] text-[#4D695A] transition-colors hover:bg-[#F5F9F4] hover:text-[#072415]"
              aria-label={`Notifications${
                unreadNotificationsCount > 0 ? ` (${unreadNotificationsCount} unread)` : ""
              }`}
            >
              <Bell className="h-4 w-4" />
              {unreadNotificationsCount > 0 ? (
                <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#062B16] px-1 text-[10px] font-semibold tabular-nums text-[#B8F22C]">
                  {unreadNotificationsCount > 9 ? "9+" : unreadNotificationsCount}
                </span>
              ) : null}
            </Link>

            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((prev) => !prev)}
                aria-expanded={profileOpen}
                className="flex h-9 items-center gap-2 rounded-full border border-[#DCE6DA] bg-white px-2 text-sm text-[#072415] transition-colors hover:bg-[#F5F9F4] sm:pr-3"
              >
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#062B16] text-xs font-bold text-[#B8F22C]">
                  {displayName.trim().charAt(0).toUpperCase()}
                </span>
                <span className="hidden max-w-[140px] truncate text-sm font-medium text-[#072415] sm:inline">
                  {displayName}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-[#5A7566] transition-transform duration-150 ${
                    profileOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {profileOpen ? (
                <div className="absolute right-0 top-[calc(100%+0.375rem)] z-30 w-56 rounded-xl border border-[#DCE6DA] bg-white p-1.5 shadow-lg">
                  <div className="border-b border-[#E6EEE5] px-2.5 py-2">
                    <p className="truncate text-sm font-semibold text-[#072415]">{displayName}</p>
                    <p className="truncate text-xs text-[#5A7566]">{email}</p>
                  </div>
                  <div className="mt-1 space-y-0.5">
                    <Link
                      href="/dashboard/settings/profile"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-[#183826] hover:bg-[#F5F9F4]"
                    >
                      <UserCircle className="h-4 w-4 text-[#5A7566]" />
                      Account profile
                    </Link>
                    <Link
                      href="/dashboard/settings"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-[#183826] hover:bg-[#F5F9F4]"
                    >
                      <Settings className="h-4 w-4 text-[#5A7566]" />
                      Business settings
                    </Link>
                    <Link
                      href="/dashboard/support"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-[#183826] hover:bg-[#F5F9F4]"
                    >
                      <HelpCircle className="h-4 w-4 text-[#5A7566]" />
                      Help &amp; support
                    </Link>
                    <form action={logoutAction} className="border-t border-[#E6EEE5] pt-1">
                      <button
                        type="submit"
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-red-700 hover:bg-red-50"
                      >
                        <LogOut className="h-4 w-4" />
                        Sign out
                      </button>
                    </form>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 pb-24 sm:p-6 lg:p-8 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile fixed bottom navigation bar */}
      <nav
        aria-label="Merchant mobile footer navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-white/10 bg-[#062B16] px-1 py-2 text-white lg:hidden"
      >
        {[
          { label: "Home", href: "/dashboard", icon: Home, exact: true },
          { label: "Orders", href: "/dashboard/orders", icon: ShoppingBag },
          { label: "Products", href: "/dashboard/products", icon: Package },
          { label: "Inventory", href: "/dashboard/inventory", icon: Boxes },
        ].map((item) => {
          const Icon = item.icon;
          const active = isRouteActive(pathname, item);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-medium transition-colors ${
                active ? "bg-white/12 text-[#B8F22C]" : "text-white/75 hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-medium text-white/75 hover:text-white"
        >
          <Menu className="h-4 w-4" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
