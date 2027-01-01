"use client";

import { useActionState, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, Mail, MessageSquare, Search } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { submitSupportRequestAction } from "@/modules/tenants/actions";

interface SupportCenterClientProps {
  tenantId: string | null;
  storeName: string | null;
  email: string;
}

const FAQS = [
  {
    q: "How do I preview and share my storefront link?",
    a: "Go to My Store in your sidebar. You can click Preview storefront to open your store in a new tab immediately, or click Copy store link to share it with customers. Remember to click Publish in Storefront Builder when you want theme updates visible to public visitors.",
    href: "/dashboard/store",
    linkLabel: "Open My Store",
  },
  {
    q: "How do I add my logo and update my business address or currency?",
    a: "Open Business Settings to upload your PNG, JPG, WebP, or AVIF logo (up to 5 MB), update your business name, description, contact email, phone, address, country, currency, and order prefix.",
    href: "/dashboard/settings",
    linkLabel: "Open Business Settings",
  },
  {
    q: "How do I edit my personal name, phone number, or locale?",
    a: "Click your profile menu at the bottom of the sidebar or top-right header and choose Account Profile. Changes save directly to your login profile.",
    href: "/dashboard/settings/profile",
    linkLabel: "Open Account Profile",
  },
  {
    q: "How do I add products and manage stock?",
    a: "Head to Products → Add product to set prices, images, categories, and stock quantities. Published products automatically appear on your storefront.",
    href: "/dashboard/products/new",
    linkLabel: "Add a product",
  },
  {
    q: "How do I connect Paystack to accept customer payments?",
    a: "Visit Commerce & Paystack under Management to configure your payment provider and checkout rules. Merchant store sales are strictly separated from your Bizstorerify subscription billing.",
    href: "/dashboard/settings/commerce",
    linkLabel: "Open Commerce & Paystack",
  },
  {
    q: "Can I connect my own custom domain?",
    a: "Yes. Your free Bizstorerify subdomain stays active permanently, and you can connect and verify a custom domain from Domains & Email on eligible plans.",
    href: "/dashboard/settings/domains",
    linkLabel: "Open Domains & Email",
  },
  {
    q: "How do I invite team members and control permissions?",
    a: "Store owners can invite admins, managers, and staff from Team & Staff. Invitation links are single-use and match the invited email address.",
    href: "/dashboard/team",
    linkLabel: "Open Team & Staff",
  },
];

export function SupportCenterClient({ tenantId, storeName, email }: SupportCenterClientProps) {
  const [state, formAction, pending] = useActionState(submitSupportRequestAction, null);
  const [query, setQuery] = useState("");
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const filteredFaqs = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return FAQS;
    return FAQS.filter(
      (f) => f.q.toLowerCase().includes(needle) || f.a.toLowerCase().includes(needle),
    );
  }, [query]);

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Searchable FAQ */}
      <section className="space-y-4 rounded-xl border border-[#DCE6DA] bg-white p-6 lg:col-span-7">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#072415]">
              Frequently asked questions
            </h2>
            <p className="mt-0.5 text-xs text-[#5A7566]">
              Quick guides for running {storeName ?? "your Bizstorerify store"}.
            </p>
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7D9687]" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search help topics (logo, domain, Paystack, preview...)"
            className="pl-9"
          />
        </div>

        <div className="divide-y divide-[#EDF3EC] rounded-xl border border-[#E4EDE3]">
          {filteredFaqs.length === 0 ? (
            <p className="p-4 text-sm text-[#5A7566]">
              No matching help articles found. Send us a message on the right and we will assist
              you directly.
            </p>
          ) : (
            filteredFaqs.map((faq, idx) => {
              const isOpen = openIndex === idx;
              return (
                <div key={faq.q} className="bg-white first:rounded-t-xl last:rounded-b-xl">
                  <button
                    type="button"
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left text-sm font-semibold text-[#072415] hover:bg-[#FAFDF9]"
                    aria-expanded={isOpen}
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#5A7566] transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen ? (
                    <div className="border-t border-[#EDF3EC] bg-[#FAFDF9] px-4 py-3 text-xs leading-relaxed text-[#4D695A]">
                      <p>{faq.a}</p>
                      <Link
                        href={faq.href}
                        className="mt-2 inline-flex font-semibold text-[#237B14] hover:underline"
                      >
                        {faq.linkLabel} →
                      </Link>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Right: Submit Support Request */}
      <section className="rounded-xl border border-[#DCE6DA] bg-white p-6 lg:col-span-5">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#237B14]" />
          <h2 className="font-display text-base font-semibold text-[#072415]">
            Contact support
          </h2>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-[#5A7566]">
          Send a request straight to the Benny Digital Access support team. We will follow up at{" "}
          <span className="font-medium text-[#072415]">{email}</span>.
        </p>

        <form action={formAction} className="mt-5 space-y-4">
          {tenantId ? <input type="hidden" name="tenantId" value={tenantId} /> : null}

          {state?.message ? (
            <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>
          ) : null}

          <div>
            <Label htmlFor="support-topic">Topic</Label>
            <select
              id="support-topic"
              name="topic"
              defaultValue="store_setup"
              className="mt-1.5 h-10 w-full rounded-lg border border-[#DCE6DA] bg-white px-3 text-sm text-[#072415] focus:border-[#237B14] focus:outline-none focus:ring-2 focus:ring-[#237B14]/20"
            >
              <option value="store_setup">Store setup &amp; preview</option>
              <option value="account_profile">Account &amp; login</option>
              <option value="products_orders">Products &amp; orders</option>
              <option value="payments_billing">Payments &amp; billing</option>
              <option value="domains_email">Custom domain &amp; email</option>
              <option value="general">Other question</option>
            </select>
          </div>

          <div>
            <Label htmlFor="support-subject">Subject</Label>
            <Input
              id="support-subject"
              name="subject"
              required
              maxLength={140}
              placeholder="e.g. Help connecting my custom domain"
              className="mt-1.5"
            />
            {state?.fieldErrors?.subject ? (
              <p className="mt-1 text-xs text-red-700">{state.fieldErrors.subject[0]}</p>
            ) : null}
          </div>

          <div>
            <Label htmlFor="support-message">Message</Label>
            <textarea
              id="support-message"
              name="message"
              required
              rows={4}
              maxLength={2000}
              placeholder="Tell us what you are trying to do and any error message you saw."
              className="mt-1.5 w-full rounded-lg border border-[#DCE6DA] bg-white px-3 py-2 text-sm text-[#072415] placeholder:text-[#8BA093] focus:border-[#237B14] focus:outline-none focus:ring-2 focus:ring-[#237B14]/20"
            />
            {state?.fieldErrors?.message ? (
              <p className="mt-1 text-xs text-red-700">{state.fieldErrors.message[0]}</p>
            ) : null}
          </div>

          <Button type="submit" disabled={pending} className="w-full">
            {pending ? "Sending request..." : "Send support request"}
          </Button>
        </form>

        <div className="mt-5 border-t border-[#EDF3EC] pt-4 text-xs text-[#5A7566]">
          <p className="flex items-center gap-1.5">
            <Mail className="h-3.5 w-3.5 text-[#237B14]" />
            Or email us directly at{" "}
            <a
              href="mailto:support@bizstorerify.com"
              className="font-semibold text-[#237B14] hover:underline"
            >
              support@bizstorerify.com
            </a>
          </p>
        </div>
      </section>
    </div>
  );
}
