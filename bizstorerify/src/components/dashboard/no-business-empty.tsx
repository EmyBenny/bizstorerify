import Link from "next/link";
import { Store } from "lucide-react";

interface NoBusinessEmptyStateProps {
  title?: string;
  description?: string;
}

export function NoBusinessEmptyState({
  title = "Create your first business workspace",
  description = "Set up a business account to unlock store management, team invitations, and workspace settings.",
}: NoBusinessEmptyStateProps) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-8 sm:p-10">
      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F2EA] text-[#062B16]">
        <Store className="h-5 w-5" />
      </span>
      <h2 className="mt-4 font-display text-lg font-semibold text-[#072415]">{title}</h2>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#4D695A]">{description}</p>
      <Link
        href="/onboarding"
        className="mt-6 inline-flex h-10 items-center justify-center rounded-full bg-[#B8F22C] px-6 text-sm font-bold text-[#031B0E] hover:bg-[#A7E31B] transition-colors"
      >
        Set up your store
      </Link>
    </section>
  );
}
