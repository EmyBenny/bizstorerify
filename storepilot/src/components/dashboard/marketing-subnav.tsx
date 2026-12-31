"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/dashboard/marketing", label: "Campaigns & Integrations" },
  { href: "/dashboard/marketing/coupons", label: "Coupons & Discounts" },
  { href: "/dashboard/marketing/abandoned-carts", label: "Abandoned Carts" },
];

export function MarketingSubnav() {
  const pathname = usePathname();
  return (
    <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
      {TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`rounded-xl px-3.5 py-2 text-xs font-medium transition-colors ${
              active
                ? "bg-[#13382C] text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
