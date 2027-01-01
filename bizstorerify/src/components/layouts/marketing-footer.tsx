import Link from "next/link";
import { BizstorerifyLogo } from "@/components/brand/bizstorerify-logo";

export function MarketingFooter() {
  return (
    <footer className="border-t border-white/10 bg-[#02140A] py-10 text-[#9FB8A8]">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-6 text-sm sm:flex-row sm:items-center">
        <div className="flex flex-col gap-1.5">
          <BizstorerifyLogo tone="dark" size="sm" />
          <p className="text-xs text-[#7E9C89]">
            Operated by Benny Digital Access
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-6 text-xs font-medium">
          <Link href="/capabilities" className="transition-colors hover:text-[#B8F22C]">
            Capabilities
          </Link>
          <Link href="/industries" className="transition-colors hover:text-[#B8F22C]">
            Industries
          </Link>
          <Link href="/pricing" className="transition-colors hover:text-[#B8F22C]">
            Pricing
          </Link>
          <Link href="/login" className="transition-colors hover:text-[#B8F22C]">
            Sign in
          </Link>
          <Link href="/register" className="transition-colors hover:text-[#B8F22C]">
            Create account
          </Link>
        </div>
      </div>
    </footer>
  );
}
