import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  Boxes,
  CheckCircle2,
  Circle,
  CreditCard,
  ExternalLink,
  Megaphone,
  Package,
  Palette,
  Settings,
  ShoppingBag,
  Store,
  UserCircle,
  UserPlus,
} from "lucide-react";
import { NoBusinessEmptyState } from "@/components/dashboard/no-business-empty";
import { Alert } from "@/components/ui/alert";
import {
  computeBusinessCompletion,
  formatAuditAction,
  getCategoryLabel,
  getPublicLogoUrl,
} from "@/config/business";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { getTenantMemberCount, getTenantRecentAuditLogs } from "@/modules/tenants/service";

export default async function DashboardOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string }>;
}) {
  const [context, params] = await Promise.all([requireAuthenticatedUser(), searchParams]);
  const justCreated = params.created === "1";
  const displayName = context.displayName;
  const activeTenant = context.activeTenant;

  if (!activeTenant) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#072415]">
            Welcome, {displayName}
          </h1>
          <p className="mt-1 text-sm text-[#4D695A]">
            Your merchant account is ready. Create your first business workspace to launch your
            store.
          </p>
        </div>
        {context.membershipsError ? (
          <Alert tone="error">{context.membershipsError}</Alert>
        ) : null}
        <NoBusinessEmptyState />
      </div>
    );
  }

  const canReadAudit = activeTenant.role === "owner" || activeTenant.role === "admin";
  const supabase = await createSupabaseServerClient();

  const [teamCount, auditRes, productsRes, ordersRes, customersRes] = await Promise.all([
    getTenantMemberCount(activeTenant.id),
    canReadAudit
      ? getTenantRecentAuditLogs(activeTenant.id, 6)
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", activeTenant.id)
      .neq("status", "archived"),
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", activeTenant.id),
    supabase
      .from("customers")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", activeTenant.id),
  ]);

  const productsCount = productsRes.count ?? 0;
  const ordersCount = ordersRes.count ?? 0;
  const customersCount = customersRes.count ?? 0;

  const completion = computeBusinessCompletion(activeTenant, teamCount);
  const logoUrl = getPublicLogoUrl(activeTenant.logo_path);
  const previewPath = activeTenant.subdomain ? `/sites/${activeTenant.subdomain}` : null;

  const moduleLinks = [
    {
      label: "Products",
      value: `${productsCount.toLocaleString()} item${productsCount === 1 ? "" : "s"}`,
      href: "/dashboard/products",
      icon: Package,
    },
    {
      label: "Orders",
      value: `${ordersCount.toLocaleString()} order${ordersCount === 1 ? "" : "s"}`,
      href: "/dashboard/orders",
      icon: ShoppingBag,
    },
    {
      label: "Customers",
      value: `${customersCount.toLocaleString()} customer${customersCount === 1 ? "" : "s"}`,
      href: "/dashboard/customers",
      icon: UserCircle,
    },
    {
      label: "Inventory",
      value: "Stock levels",
      href: "/dashboard/inventory",
      icon: Boxes,
    },
    {
      label: "Storefront",
      value: "Themes & builder",
      href: "/dashboard/storefront",
      icon: Palette,
    },
    {
      label: "Payments",
      value: "Paystack ledger",
      href: "/dashboard/payments",
      icon: CreditCard,
    },
    {
      label: "Analytics",
      value: "Revenue insights",
      href: "/dashboard/analytics",
      icon: BarChart3,
    },
    {
      label: "Marketing",
      value: "Coupons & campaigns",
      href: "/dashboard/marketing",
      icon: Megaphone,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Header / Welcome */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="flex min-w-0 items-center gap-4">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt={`${activeTenant.business_name} logo`}
              className="h-12 w-12 shrink-0 rounded-xl border border-[#DCE6DA] bg-white object-cover"
            />
          ) : (
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#062B16] text-base font-bold text-[#B8F22C]">
              {activeTenant.business_name.trim().charAt(0).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#237B14]">
              Welcome, {displayName}
            </p>
            <h1 className="truncate font-display text-2xl font-bold tracking-tight text-[#072415]">
              {activeTenant.business_name}
            </h1>
            <p className="mt-0.5 text-sm text-[#4D695A]">
              {getCategoryLabel(activeTenant.category)}
              <span className="mx-2 text-[#B8C7B9]" aria-hidden="true">
                ·
              </span>
              <span className="capitalize">{activeTenant.role}</span>
              <span className="mx-2 text-[#B8C7B9]" aria-hidden="true">
                ·
              </span>
              <span>{activeTenant.base_currency}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {previewPath ? (
            <Link
              href={previewPath}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#DCE6DA] bg-white px-4 text-sm font-medium text-[#072415] transition-colors hover:bg-[#F5F9F4]"
            >
              View storefront
              <ExternalLink className="h-3.5 w-3.5 text-[#5A7566]" />
            </Link>
          ) : null}
          <Link
            href="/dashboard/products/new"
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#B8F22C] px-4 text-sm font-bold text-[#031B0E] transition-colors hover:bg-[#A7E31B]"
          >
            Add product
          </Link>
        </div>
      </div>

      {justCreated ? (
        <section className="rounded-2xl bg-[#062B16] p-6 text-white">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B8F22C]">
                <CheckCircle2 className="h-4 w-4" />
                Store created successfully
              </p>
              <h2 className="mt-1.5 font-display text-xl font-bold tracking-tight text-white">
                {activeTenant.store_name ?? activeTenant.business_name} is ready to set up
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-[#CDE2D4]">
                Your free storefront address{" "}
                <span className="font-mono text-white">
                  {activeTenant.primary_hostname ?? activeTenant.subdomain ?? ""}
                </span>{" "}
                is reserved. Customize your theme, add your first product, and publish whenever
                you are ready for customers.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link
                href="/dashboard/products/new"
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#B8F22C] px-4 text-xs font-bold text-[#031B0E] transition-colors hover:bg-[#A7E31B]"
              >
                Add first product
              </Link>
              <Link
                href="/dashboard/storefront"
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/25 bg-white/10 px-4 text-xs font-semibold text-white transition-colors hover:bg-white/20"
              >
                Customize storefront
              </Link>
              {previewPath ? (
                <Link
                  href={previewPath}
                  className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/25 px-4 text-xs font-semibold text-white transition-colors hover:bg-white/10"
                >
                  Preview store
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      {/* Workspace Summary Metrics */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#DCE6DA] bg-white p-5">
          <p className="text-xs font-medium text-[#5A7566]">Store status</p>
          <p className="mt-2 font-display text-xl font-bold text-[#072415]">
            {activeTenant.store_is_live ? "Live" : "Paused"}
          </p>
          <p className="mt-1 truncate font-mono text-xs text-[#5A7566]">
            {activeTenant.primary_hostname ?? activeTenant.subdomain ?? "Not assigned"}
          </p>
        </div>

        <div className="rounded-xl border border-[#DCE6DA] bg-white p-5">
          <p className="text-xs font-medium text-[#5A7566]">Active products</p>
          <p className="mt-2 font-display text-xl font-bold tabular-nums text-[#072415]">
            {productsCount.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-[#5A7566]">
            <Link href="/dashboard/products" className="font-medium text-[#237B14] hover:underline">
              Manage catalog
            </Link>
          </p>
        </div>

        <div className="rounded-xl border border-[#DCE6DA] bg-white p-5">
          <p className="text-xs font-medium text-[#5A7566]">Total orders</p>
          <p className="mt-2 font-display text-xl font-bold tabular-nums text-[#072415]">
            {ordersCount.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-[#5A7566]">
            <Link href="/dashboard/orders" className="font-medium text-[#237B14] hover:underline">
              View orders
            </Link>
          </p>
        </div>

        <div className="rounded-xl border border-[#DCE6DA] bg-white p-5">
          <p className="text-xs font-medium text-[#5A7566]">Customers</p>
          <p className="mt-2 font-display text-xl font-bold tabular-nums text-[#072415]">
            {customersCount.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-[#5A7566] tabular-nums">
            {teamCount} active team member{teamCount === 1 ? "" : "s"}
          </p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Onboarding Checklist */}
        <section className="rounded-xl border border-[#DCE6DA] bg-white p-6 lg:col-span-2">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#072415]">
                Setup checklist
              </h2>
              <p className="mt-0.5 text-xs text-[#5A7566]">
                Progress is calculated directly from your saved business profile.
              </p>
            </div>
            <span className="text-sm font-bold tabular-nums text-[#062B16]">
              {completion.percentage}%
            </span>
          </div>

          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[#E8F0E7]">
            <div
              className="h-full rounded-full bg-[#237B14] transition-all"
              style={{ width: `${completion.percentage}%` }}
            />
          </div>

          <ul className="mt-5 divide-y divide-[#EDF3EC]">
            {completion.items.map((item) => (
              <li key={item.key} className="flex items-center justify-between gap-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  {item.completed ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#237B14]" />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-[#B8C7B9]" />
                  )}
                  <span
                    className={`truncate text-sm ${
                      item.completed ? "text-[#6D8576] line-through" : "font-medium text-[#072415]"
                    }`}
                  >
                    {item.label}
                  </span>
                </div>
                {!item.completed ? (
                  <Link
                    href={item.href}
                    className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-[#237B14] hover:text-[#062B16] hover:underline"
                  >
                    Complete
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                ) : (
                  <span className="text-xs text-[#6D8576]">Done</span>
                )}
              </li>
            ))}
          </ul>
        </section>

        {/* Quick Actions */}
        <section className="rounded-xl border border-[#DCE6DA] bg-white p-6">
          <h2 className="font-display text-base font-semibold text-[#072415]">Quick actions</h2>
          <p className="mt-0.5 text-xs text-[#5A7566]">
            Common workspace tasks for your store.
          </p>

          <div className="mt-4 space-y-2">
            <Link
              href="/dashboard/storefront"
              className="flex items-center gap-3 rounded-xl border border-[#E4EDE3] px-3.5 py-2.5 text-sm font-medium text-[#072415] transition-colors hover:bg-[#F5F9F4]"
            >
              <Palette className="h-4 w-4 shrink-0 text-[#237B14]" />
              <span>Customize storefront</span>
            </Link>
            <Link
              href="/dashboard/store"
              className="flex items-center gap-3 rounded-xl border border-[#E4EDE3] px-3.5 py-2.5 text-sm font-medium text-[#072415] transition-colors hover:bg-[#F5F9F4]"
            >
              <Store className="h-4 w-4 shrink-0 text-[#237B14]" />
              <span>Manage store identity</span>
            </Link>
            <Link
              href="/dashboard/team"
              className="flex items-center gap-3 rounded-xl border border-[#E4EDE3] px-3.5 py-2.5 text-sm font-medium text-[#072415] transition-colors hover:bg-[#F5F9F4]"
            >
              <UserPlus className="h-4 w-4 shrink-0 text-[#237B14]" />
              <span>Invite team members</span>
            </Link>
            <Link
              href="/dashboard/settings"
              className="flex items-center gap-3 rounded-xl border border-[#E4EDE3] px-3.5 py-2.5 text-sm font-medium text-[#072415] transition-colors hover:bg-[#F5F9F4]"
            >
              <Settings className="h-4 w-4 shrink-0 text-[#237B14]" />
              <span>Logo &amp; business settings</span>
            </Link>
          </div>
        </section>
      </div>

      {/* Store Modules Grid */}
      <section className="rounded-xl border border-[#DCE6DA] bg-white p-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[#072415]">Store tools</h2>
            <p className="mt-0.5 text-xs text-[#5A7566]">
              Jump directly to any tool inside your merchant account.
            </p>
          </div>
          <Link
            href="/dashboard/settings/billing"
            className="text-xs font-semibold text-[#237B14] hover:text-[#062B16] hover:underline"
          >
            Manage plan &amp; billing
          </Link>
        </div>
        <div className="mt-4 grid gap-3 border-t border-[#EDF3EC] pt-4 sm:grid-cols-2 lg:grid-cols-4">
          {moduleLinks.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.label}
                href={mod.href}
                className="group flex items-center justify-between gap-3 rounded-xl border border-[#E4EDE3] bg-[#FAFDF9] p-4 transition-colors hover:border-[#237B14]/40 hover:bg-[#F2F8F0]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E8F2EA] text-[#062B16]">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#072415]">{mod.label}</p>
                    <p className="truncate text-xs tabular-nums text-[#5A7566]">{mod.value}</p>
                  </div>
                </div>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-[#7D9687] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#062B16]" />
              </Link>
            );
          })}
        </div>
      </section>

      {/* Recent Workspace Activity (Real Audit Logs) */}
      {canReadAudit ? (
        <section className="rounded-xl border border-[#DCE6DA] bg-white p-6">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-base font-semibold text-[#072415]">
              Recent workspace activity
            </h2>
            <span className="text-xs text-[#5A7566]">Audit log</span>
          </div>

          {auditRes.error ? (
            <p className="mt-4 text-sm text-[#5A7566]">{auditRes.error}</p>
          ) : auditRes.data.length === 0 ? (
            <p className="mt-4 text-sm text-[#5A7566]">
              No workspace activity recorded yet. Changes to your store, catalog, and team will
              appear here.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[#EDF3EC]">
              {auditRes.data.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-col justify-between gap-1 py-3 text-sm sm:flex-row sm:items-center"
                >
                  <span className="font-medium text-[#072415]">
                    {formatAuditAction(entry.action)}
                  </span>
                  <span className="text-xs tabular-nums text-[#5A7566]">
                    {new Date(entry.created_at).toLocaleString("en-NG", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
