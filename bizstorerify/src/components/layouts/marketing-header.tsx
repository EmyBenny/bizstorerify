"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { BizstorerifyLogo } from "@/components/brand/bizstorerify-logo";

const NAV_ITEMS = [
  { href: "/capabilities", label: "Capabilities" },
  { href: "/industries", label: "Industries" },
  { href: "/pricing", label: "Pricing" },
];

export function MarketingHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#031B0E]/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-6">
        <Link
          href="/"
          className="focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#B8F22C] rounded-md"
          onClick={() => setMenuOpen(false)}
        >
          <BizstorerifyLogo tone="dark" />
        </Link>

        <nav className="hidden items-center gap-7 text-sm font-medium text-[#D5E4DA] md:flex">
          {NAV_ITEMS.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`relative whitespace-nowrap shrink-0 py-1 transition-colors hover:text-[#B8F22C] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#B8F22C] ${
                  isActive ? "text-[#B8F22C] font-semibold" : ""
                }`}
              >
                {item.label}
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[2px] h-[2px] rounded-full bg-[#B8F22C]"
                  />
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <Link
            href="/login"
            className="inline-flex h-10 items-center justify-center rounded-full border border-white/30 bg-white/5 px-5 text-sm font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:border-[#B8F22C] hover:text-[#B8F22C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8F22C]"
          >
            Log in
          </Link>

          <button
            type="button"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#B8F22C]/60 bg-[#062B16] text-[#B8F22C] transition-colors hover:bg-[#B8F22C] hover:text-[#031B0E] md:hidden"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {menuOpen ? (
        <nav className="border-t border-white/10 bg-[#042111] px-6 py-4 md:hidden">
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setMenuOpen(false)}
                  className={`rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#B8F22C]/15 text-[#B8F22C]"
                      : "text-[#E5F0E8] hover:bg-white/10 hover:text-[#B8F22C]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <div className="mt-3 border-t border-white/10 pt-3">
              <Link
                href="/register"
                onClick={() => setMenuOpen(false)}
                className="inline-flex h-11 w-full items-center justify-center rounded-full bg-[#B8F22C] px-5 text-sm font-bold text-[#031B0E] transition-colors hover:bg-[#A7E31B]"
              >
                Start your free store
              </Link>
            </div>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
