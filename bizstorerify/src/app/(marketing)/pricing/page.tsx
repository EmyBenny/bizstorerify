import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { MarketingFooter } from "@/components/layouts/marketing-footer";
import { MarketingHeader } from "@/components/layouts/marketing-header";
import { PLAN_CATALOG } from "@/config/plans";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = {
  title: "Pricing — Bizstorerify",
  description:
    "Simple, transparent pricing for growing stores. Start free on your Bizstorerify subdomain and upgrade when you add products, team members, or custom domains.",
};

const PRICING_FAQS = [
  {
    question: "Can I start for free without a credit card?",
    answer:
      "Yes. Create your store on the Free plan with your own Bizstorerify subdomain, up to 25 products, and direct Paystack checkout.",
  },
  {
    question: "How does billing work when I upgrade?",
    answer:
      "Plans are billed in NGN monthly or annually. Annual billing gives you two months free compared to paying month by month.",
  },
  {
    question: "Does Bizstorerify take a cut of my sales?",
    answer:
      "Customer payments go directly into your own Paystack merchant account. Standard payment processor fees apply directly with your provider.",
  },
  {
    question: "Can I change my plan later?",
    answer:
      "You can upgrade as your catalog, media storage, or team grows — your products, customers, and active storefront theme stay untouched.",
  },
];

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-[#F6F8F5] text-[#072415]">
      <MarketingHeader />

      <main>
        {/* Page Hero */}
        <section className="relative overflow-hidden bg-[#031B0E] py-16 text-white md:py-22">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse 55% 60% at 85% 30%, rgba(84,199,32,0.28), transparent 68%), linear-gradient(125deg, #02140A 0%, #052814 55%, #041D0F 100%)",
            }}
          />
          <div className="relative mx-auto max-w-6xl px-6">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B8F22C]">
              Pricing Plans
            </p>
            <h1 className="mt-4 max-w-2xl font-display text-[clamp(2.2rem,4.4vw,3.6rem)] font-extrabold leading-[1.05] tracking-[-0.03em] text-white">
              Simple, transparent pricing
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#C9DACF] md:text-[17px]">
              Start free with your Bizstorerify subdomain. Upgrade when you add
              team members, larger catalogs, or custom domains.
            </p>
          </div>
        </section>

        {/* Plan Cards */}
        <section className="bg-white py-20">
          <div className="mx-auto max-w-6xl px-6">
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
              {PLAN_CATALOG.map((plan) => {
                const isFeatured = plan.code === "growth";
                return (
                  <div
                    key={plan.code}
                    className={`flex flex-col rounded-2xl border p-6 transition-transform duration-150 hover:-translate-y-0.5 ${
                      isFeatured
                        ? "border-[#062B16] bg-[#042010] text-white"
                        : "border-[#DFE8DF] bg-[#F9FBF8] text-[#072415]"
                    }`}
                  >
                    <h2
                      className={`font-display text-base font-bold ${
                        isFeatured ? "text-[#B8F22C]" : "text-[#072415]"
                      }`}
                    >
                      {plan.name}
                    </h2>
                    <p
                      className={`mt-1.5 text-xs leading-relaxed ${
                        isFeatured ? "text-[#C5D8CB]" : "text-[#516B5D]"
                      }`}
                    >
                      {plan.audience}
                    </p>

                    <p className="mt-5 font-mono text-2xl font-bold tabular-nums">
                      {plan.monthlyPriceMinor === 0n
                        ? "Free"
                        : formatMoney({
                            amountMinor: plan.monthlyPriceMinor,
                            currency: plan.currency,
                          })}
                    </p>
                    <p
                      className={`mt-1 text-xs ${
                        isFeatured ? "text-[#9AB5A4]" : "text-[#5A7566]"
                      }`}
                    >
                      {plan.monthlyPriceMinor === 0n
                        ? "No monthly fee"
                        : "per month"}
                    </p>
                    {plan.annualPriceMinor > 0n ? (
                      <p
                        className={`mt-1 font-mono text-[11px] tabular-nums ${
                          isFeatured ? "text-[#B8F22C]" : "text-[#237B14]"
                        }`}
                      >
                        Or{" "}
                        {formatMoney({
                          amountMinor: plan.annualPriceMinor,
                          currency: plan.currency,
                        })}{" "}
                        billed annually
                      </p>
                    ) : null}

                    <ul
                      className={`mt-6 flex-1 space-y-2.5 border-t pt-5 text-xs tabular-nums ${
                        isFeatured
                          ? "border-white/15 text-[#DCEAE0]"
                          : "border-[#E1EAE0] text-[#355242]"
                      }`}
                    >
                      <li className="flex items-start gap-2">
                        <Check
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                            isFeatured ? "text-[#B8F22C]" : "text-[#237B14]"
                          }`}
                        />
                        <span>
                          Up to {plan.limits.maxProducts.toLocaleString()} products
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                            isFeatured ? "text-[#B8F22C]" : "text-[#237B14]"
                          }`}
                        />
                        <span>
                          {plan.limits.maxStaff}{" "}
                          {plan.limits.maxStaff === 1
                            ? "staff account"
                            : "staff accounts"}
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                            isFeatured ? "text-[#B8F22C]" : "text-[#237B14]"
                          }`}
                        />
                        <span>
                          {plan.limits.customDomains === 0
                            ? "Bizstorerify subdomain only"
                            : `${plan.limits.customDomains} custom ${
                                plan.limits.customDomains === 1
                                  ? "domain"
                                  : "domains"
                              }`}
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                            isFeatured ? "text-[#B8F22C]" : "text-[#237B14]"
                          }`}
                        />
                        <span>
                          {plan.limits.storageMb.toLocaleString()} MB media storage
                        </span>
                      </li>
                    </ul>

                    <Link
                      href="/register"
                      className={`mt-6 inline-flex h-10 items-center justify-center rounded-full px-4 text-sm font-bold transition-colors whitespace-nowrap ${
                        isFeatured
                          ? "bg-[#B8F22C] text-[#031B0E] hover:bg-[#A7E31B]"
                          : "border border-[#C9D8C8] bg-white text-[#072415] hover:border-[#072415]"
                      }`}
                    >
                      Get started
                    </Link>
                  </div>
                );
              })}
            </div>

            {/* Clean Comparison Table */}
            <div className="mt-16 overflow-x-auto rounded-2xl border border-[#DCE6DA] bg-[#F9FBF8]">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-[#DCE6DA] bg-white text-xs font-semibold uppercase tracking-[0.08em] text-[#4A6556]">
                  <tr>
                    <th className="px-6 py-4">Plan limit</th>
                    {PLAN_CATALOG.map((plan) => (
                      <th key={plan.code} className="px-4 py-4">
                        {plan.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3ECE2] text-[#173524]">
                  <tr>
                    <td className="px-6 py-3.5 font-medium">Products</td>
                    {PLAN_CATALOG.map((plan) => (
                      <td
                        key={plan.code}
                        className="px-4 py-3.5 font-mono text-xs tabular-nums"
                      >
                        {plan.limits.maxProducts.toLocaleString()}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-6 py-3.5 font-medium">Staff accounts</td>
                    {PLAN_CATALOG.map((plan) => (
                      <td
                        key={plan.code}
                        className="px-4 py-3.5 font-mono text-xs tabular-nums"
                      >
                        {plan.limits.maxStaff}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-6 py-3.5 font-medium">Custom domains</td>
                    {PLAN_CATALOG.map((plan) => (
                      <td
                        key={plan.code}
                        className="px-4 py-3.5 font-mono text-xs tabular-nums"
                      >
                        {plan.limits.customDomains === 0
                          ? "Subdomain only"
                          : plan.limits.customDomains}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-6 py-3.5 font-medium">Media storage</td>
                    {PLAN_CATALOG.map((plan) => (
                      <td
                        key={plan.code}
                        className="px-4 py-3.5 font-mono text-xs tabular-nums"
                      >
                        {plan.limits.storageMb.toLocaleString()} MB
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-6 py-3.5 font-medium">
                      Direct Paystack checkout
                    </td>
                    {PLAN_CATALOG.map((plan) => (
                      <td key={plan.code} className="px-4 py-3.5 text-xs">
                        Included
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Pricing FAQ */}
        <section className="border-t border-[#E2EAE1] bg-[#F6F8F5] py-20">
          <div className="mx-auto max-w-6xl px-6">
            <div className="grid gap-10 lg:grid-cols-[0.75fr_1.25fr]">
              <div>
                <h2 className="font-display text-[clamp(1.75rem,2.8vw,2.3rem)] font-bold tracking-[-0.025em] text-[#072415]">
                  Common questions
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#486254]">
                  Clear answers on how Bizstorerify billing works for your
                  business.
                </p>
                <Link
                  href="/register"
                  className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-[#062B16] px-6 text-sm font-bold text-[#B8F22C] transition-colors hover:bg-[#0B3E21] whitespace-nowrap"
                >
                  <span>Start your free store</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
              <div className="divide-y divide-[#D7E2D6] border-y border-[#D7E2D6]">
                {PRICING_FAQS.map((item) => (
                  <div key={item.question} className="py-5">
                    <h3 className="font-display text-base font-bold text-[#072415]">
                      {item.question}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#486254]">
                      {item.answer}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
