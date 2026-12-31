import Link from "next/link";
import {
  ArrowLeft,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  Store,
  TrendingUp,
} from "lucide-react";
import { logoutAction } from "@/modules/auth/actions";
import type { AuthenticatedContext } from "@/types/auth";

interface SuperAdminShellProps {
  context: AuthenticatedContext;
  activePath:
    | "/super-admin"
    | "/super-admin/merchants"
    | "/super-admin/subscriptions"
    | "/super-admin/financials"
    | "/super-admin/settings";
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { label: "Overview", href: "/super-admin", icon: LayoutDashboard },
  { label: "Merchants", href: "/super-admin/merchants", icon: Store },
  { label: "Plans & Subs", href: "/super-admin/subscriptions", icon: CreditCard },
  { label: "Financials", href: "/super-admin/financials", icon: TrendingUp },
  { label: "Settings", href: "/super-admin/settings", icon: Settings },
] as const;

export function SuperAdminShell({ context, activePath, children }: SuperAdminShellProps) {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 lg:flex">
      <aside className="flex flex-col border-b border-slate-800 bg-slate-900 lg:fixed lg:inset-y-0 lg:left-0 lg:w-64 lg:border-b-0 lg:border-r">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-800 px-5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-semibold text-white">
              Bizstorerify Super Admin
            </p>
            <p className="truncate text-[10px] text-slate-400">Benny Digital Access</p>
          </div>
        </div>

        <nav className="flex gap-1 overflow-x-auto p-3 lg:flex-1 lg:flex-col lg:space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePath === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="hidden border-t border-slate-800 p-3 lg:block">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Merchant workspace
          </Link>
          <form action={logoutAction} className="mt-1">
            <button
              type="submit"
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/60 px-6 py-3 text-xs text-slate-400">
          <div>
            Signed in as <span className="font-medium text-slate-200">{context.email}</span>
            <span className="mx-2">·</span>
            Role: <span className="font-mono text-emerald-300">{context.platformAdmin?.role}</span>
            <span className="mx-2">·</span>
            MFA: <span className="text-slate-200">{context.aal === "aal2" ? "Verified (aal2)" : "aal1"}</span>
          </div>
          <Link href="/dashboard" className="text-slate-300 hover:text-white lg:hidden">
            Merchant view
          </Link>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-6 md:p-8">{children}</main>
      </div>
    </div>
  );
}
