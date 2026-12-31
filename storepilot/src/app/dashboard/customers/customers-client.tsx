"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, Search, UserCircle } from "lucide-react";
import { formatStorePrice } from "@/components/storefront/storefront-product-grid";
import type { CustomerSegment, EnrichedCustomerRecord } from "@/types/phase10";

interface CustomersDirectoryClientProps {
  businessName: string;
  customers: EnrichedCustomerRecord[];
  allTags: string[];
  initialQuery: string;
  initialSegment: CustomerSegment | "all" | "opted_in";
  initialTag: string;
  canExport: boolean;
  error: string | null;
}

const SEGMENTS: Array<{ value: CustomerSegment | "all" | "opted_in"; label: string }> = [
  { value: "all", label: "All" },
  { value: "new", label: "New" },
  { value: "returning", label: "Returning" },
  { value: "high_value", label: "High value" },
  { value: "frequent_buyer", label: "Frequent buyer" },
  { value: "inactive", label: "Inactive" },
  { value: "opted_in", label: "Opted in" },
];

const SEGMENT_BADGE: Record<CustomerSegment, string> = {
  new: "bg-sky-50 text-sky-700",
  returning: "bg-[#E3EFE8] text-[#13382C]",
  high_value: "bg-amber-50 text-amber-800",
  frequent_buyer: "bg-emerald-50 text-emerald-800",
  inactive: "bg-slate-100 text-slate-600",
};

export function CustomersDirectoryClient({
  businessName,
  customers,
  allTags,
  initialQuery,
  initialSegment,
  initialTag,
  canExport,
  error,
}: CustomersDirectoryClientProps) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);

  function pushFilters(patch: { q?: string; segment?: string; tag?: string }) {
    const qs = new URLSearchParams();
    const q = patch.q !== undefined ? patch.q : query;
    const seg = patch.segment !== undefined ? patch.segment : initialSegment;
    const tag = patch.tag !== undefined ? patch.tag : initialTag;
    if (q.trim()) qs.set("q", q.trim());
    if (seg && seg !== "all") qs.set("segment", seg);
    if (tag) qs.set("tag", tag);
    const str = qs.toString();
    router.push(str ? `/dashboard/customers?${str}` : "/dashboard/customers");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Customers
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Customer intelligence, retention segments, notes, tags, and marketing consent for {businessName}.
          </p>
        </div>

        {canExport ? (
          <a
            href={`/api/exports/customers?segment=${encodeURIComponent(initialSegment)}&tag=${encodeURIComponent(
              initialTag,
            )}&q=${encodeURIComponent(initialQuery)}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </a>
        ) : null}
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      ) : null}

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <form
            className="relative flex-1"
            onSubmit={(e) => {
              e.preventDefault();
              pushFilters({ q: query });
            }}
          >
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, email, phone, or tag..."
              className="w-full rounded-xl border border-slate-200 bg-[#F6F8F6] py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-[#13382C] focus:bg-white focus:outline-none"
            />
          </form>

          {allTags.length > 0 ? (
            <select
              aria-label="Filter by customer tag"
              value={initialTag}
              onChange={(e) => pushFilters({ tag: e.target.value })}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800"
            >
              <option value="">All tags</option>
              {allTags.map((t) => (
                <option key={t} value={t}>
                  #{t}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SEGMENTS.map((seg) => (
            <button
              key={seg.value}
              type="button"
              onClick={() => pushFilters({ segment: seg.value })}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                initialSegment === seg.value
                  ? "bg-[#13382C] text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {seg.label}
            </button>
          ))}
        </div>
      </section>

      {customers.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E3EFE8] text-[#13382C]">
            <UserCircle className="h-5 w-5" />
          </span>
          <h2 className="mt-4 text-base font-semibold text-slate-900">No customers found</h2>
          <p className="mt-1 text-xs text-slate-500">
            Adjust your search or segment filter, or wait for storefront orders to populate customer records.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-[#F6F8F6] font-medium text-slate-500">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Segments</th>
                <th className="px-4 py-3 text-right">Orders</th>
                <th className="px-4 py-3 text-right">Net spent</th>
                <th className="px-4 py-3 text-right">Avg order</th>
                <th className="px-4 py-3">Last purchase</th>
                <th className="px-4 py-3">Consent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-[#F6F8F6]/60">
                  <td className="px-4 py-3">
                    <Link
                      href={`/dashboard/customers/${c.id}`}
                      className="font-medium text-[#13382C] hover:underline"
                    >
                      {`${c.firstName} ${c.lastName}`.trim() || c.email}
                    </Link>
                    <p className="text-[11px] text-slate-500">{c.email}</p>
                    {c.tags.length > 0 ? (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {c.tags.slice(0, 3).map((t) => (
                          <span
                            key={t}
                            className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600"
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {c.segments.map((s) => (
                        <span
                          key={s}
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium capitalize ${SEGMENT_BADGE[s]}`}
                        >
                          {s.replace("_", " ")}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-medium tabular-nums">
                    {c.orderCount}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                    {formatStorePrice(c.totalSpentMinor, c.primaryCurrency)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                    {formatStorePrice(c.averageOrderValueMinor, c.primaryCurrency)}
                  </td>
                  <td className="px-4 py-3 text-slate-600 tabular-nums">
                    {c.lastPurchaseAt ? new Date(c.lastPurchaseAt).toLocaleDateString() : "—"}
                  </td>
                  <td className="px-4 py-3 text-[11px] text-slate-600">
                    {c.marketingOptIn ? "Email" : "—"}
                    {c.whatsappOptIn ? " · WA" : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
