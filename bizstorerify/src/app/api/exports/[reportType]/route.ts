import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/config/env";
import { resolveDateRange } from "@/lib/analytics/calculations";
import { canUseFeature } from "@/lib/billing/entitlements";
import { readActiveTenantCookie, resolveActiveTenant } from "@/lib/security/active-tenant";
import { roleHasPermission } from "@/lib/security/rbac";
import { getAuthenticatedContext } from "@/modules/auth/service";
import {
  getTenantAdvancedAnalytics,
  getTenantEnrichedCustomers,
  getTenantEntitlements,
} from "@/modules/analytics/service";
import { escapeCsvCell } from "@/modules/commerce/service";
import {
  getTenantAbandonedCarts,
  getTenantExtendedCoupons,
  getTenantMarketingCampaigns,
} from "@/modules/marketing/service";
import type { CustomerSegment } from "@/types/phase10";

const ALLOWED_TYPES = new Set([
  "sales",
  "products",
  "customers",
  "coupons",
  "abandoned-carts",
  "campaigns",
]);

function csvResponse(filename: string, header: string[], rows: Array<Array<string | number | null>>) {
  const csv = [
    header.map(escapeCsvCell).join(","),
    ...rows.map((r) => r.map(escapeCsvCell).join(",")),
  ].join("\n");

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename.replace(/[^a-zA-Z0-9._-]/g, "_")}"`,
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ reportType: string }> },
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }

  const { reportType } = await context.params;
  if (!ALLOWED_TYPES.has(reportType)) {
    return NextResponse.json({ error: "Unsupported report type." }, { status: 404 });
  }

  const auth = await getAuthenticatedContext();
  if (!auth) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const requestedTenant = await readActiveTenantCookie();
  const activeTenant = resolveActiveTenant(auth.memberships, requestedTenant);
  if (!activeTenant) {
    return NextResponse.json({ error: "No active business workspace." }, { status: 403 });
  }

  if (!roleHasPermission(activeTenant.role, "customers.export")) {
    return NextResponse.json(
      { error: "You do not have permission to export reports." },
      { status: 403 },
    );
  }

  const { entitlements } = await getTenantEntitlements(activeTenant.id);
  const sp = req.nextUrl.searchParams;

  if (reportType === "sales" || reportType === "products") {
    if (!canUseFeature(entitlements, "advancedAnalytics")) {
      return NextResponse.json(
        { error: "Upgrade your plan to export analytics reports." },
        { status: 403 },
      );
    }

    const window = resolveDateRange(sp.get("range"), sp.get("from"), sp.get("to"));
    const bundle = await getTenantAdvancedAnalytics({
      tenantId: activeTenant.id,
      baseCurrency: activeTenant.base_currency,
      window,
      selectedCurrency: sp.get("currency"),
    });

    if (reportType === "sales") {
      return csvResponse(
        `bizstorerify-sales-${activeTenant.slug}-${window.fromIso}-${window.toIso}.csv`,
        ["Date", "Currency", "Paid Orders", "Gross Sales (minor)", "Net Sales (minor)", "Refunds (minor)"],
        bundle.trend.map((pt) => [
          pt.date,
          bundle.activeCurrency,
          pt.paidOrders,
          pt.grossSalesMinor,
          pt.netSalesMinor,
          pt.refundsMinor,
        ]),
      );
    }

    return csvResponse(
      `bizstorerify-products-${activeTenant.slug}-${window.fromIso}-${window.toIso}.csv`,
      ["Product", "SKU", "Category", "Currency", "Units Sold", "Orders", "Revenue (minor)", "Stock", "Turnover %"],
      bundle.products.map((p) => [
        p.name,
        p.sku ?? "",
        p.categoryName,
        p.currency,
        p.unitsSold,
        p.orderCount,
        p.revenueMinor,
        p.stockLevel ?? "",
        p.inventoryTurnoverPct ?? "",
      ]),
    );
  }

  if (reportType === "customers") {
    const seg = sp.get("segment") as CustomerSegment | "all" | "opted_in" | null;
    const { data, error } = await getTenantEnrichedCustomers({
      tenantId: activeTenant.id,
      baseCurrency: activeTenant.base_currency,
      search: sp.get("q") ?? "",
      segment: seg ?? "all",
      tag: sp.get("tag") ?? "",
    });
    if (error) return NextResponse.json({ error }, { status: 500 });

    return csvResponse(
      `bizstorerify-customers-${activeTenant.slug}.csv`,
      [
        "First Name",
        "Last Name",
        "Email",
        "Phone",
        "Segments",
        "Tags",
        "Paid Orders",
        "Currency",
        "Net Spent (minor)",
        "Avg Order Value (minor)",
        "First Purchase",
        "Last Purchase",
        "Email Opt-in",
        "WhatsApp Opt-in",
      ],
      data.map((c) => [
        c.firstName,
        c.lastName,
        c.email,
        c.phone ?? "",
        c.segments.join("|"),
        c.tags.join("|"),
        c.orderCount,
        c.primaryCurrency,
        c.totalSpentMinor,
        c.averageOrderValueMinor,
        c.firstPurchaseAt ?? "",
        c.lastPurchaseAt ?? "",
        c.marketingOptIn ? "yes" : "no",
        c.whatsappOptIn ? "yes" : "no",
      ]),
    );
  }

  if (reportType === "coupons") {
    const { data, error } = await getTenantExtendedCoupons(activeTenant.id);
    if (error) return NextResponse.json({ error }, { status: 500 });

    return csvResponse(
      `bizstorerify-coupons-${activeTenant.slug}.csv`,
      ["Code", "Type", "Value", "Currency", "Scope", "Used", "Max Uses", "Discount Given (minor)", "Attributed Revenue (minor)", "Active"],
      data.map((c) => [
        c.code,
        c.discountType,
        c.valueAmount,
        c.currency,
        c.appliesTo,
        c.usedCount,
        c.maxUses ?? "",
        c.totalDiscountGivenMinor,
        c.attributedRevenueMinor,
        c.isActive ? "yes" : "no",
      ]),
    );
  }

  if (!canUseFeature(entitlements, "marketingTools")) {
    return NextResponse.json(
      { error: "Upgrade your plan to export marketing reports." },
      { status: 403 },
    );
  }

  if (reportType === "abandoned-carts") {
    const { data, error } = await getTenantAbandonedCarts(
      activeTenant.id,
      activeTenant.base_currency,
    );
    if (error) return NextResponse.json({ error }, { status: 500 });

    return csvResponse(
      `bizstorerify-abandoned-carts-${activeTenant.slug}.csv`,
      ["Customer Email", "Items", "Currency", "Estimated Subtotal (minor)", "Status", "Last Activity", "Recovered Order"],
      data.map((c) => [
        c.customerEmail ?? "",
        c.itemCount,
        c.currency,
        c.estimatedSubtotalMinor,
        c.recoveryStatus,
        c.lastActivityAt,
        c.recoveredOrderNumber ?? "",
      ]),
    );
  }

  const { data, error } = await getTenantMarketingCampaigns(activeTenant.id);
  if (error) return NextResponse.json({ error }, { status: 500 });

  return csvResponse(
    `bizstorerify-campaigns-${activeTenant.slug}.csv`,
    ["Campaign", "Channel", "Type", "Segment", "Status", "Recipients", "Delivered", "Failed", "Sent At"],
    data.map((c) => [
      c.name,
      c.channel,
      c.campaignType,
      c.audienceSegment,
      c.status,
      c.recipientCount,
      c.deliveredCount,
      c.failedCount,
      c.sentAt ?? "",
    ]),
  );
}
