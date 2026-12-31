import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

describe("Phase 10 security & RLS static audit", () => {
  it("enables and forces RLS on all new Phase 10 tables and sets search_path on RPCs", () => {
    const sql = read("supabase/migrations/20261230000012_phase10_analytics_marketing_retention.sql");
    for (const table of [
      "discount_redemptions",
      "marketing_settings",
      "marketing_campaigns",
      "marketing_campaign_recipients",
      "analytics_events",
    ]) {
      expect(sql).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
      expect(sql).toContain(`ALTER TABLE public.${table} FORCE ROW LEVEL SECURITY;`);
    }

    expect(sql).toContain("REVOKE SELECT (encrypted_whatsapp_token) ON public.marketing_settings FROM authenticated, anon;");
    expect(sql).toContain("SET search_path = ''");
    expect(sql).toContain("consume_discount_code_v2");
    expect(sql).toContain("mark_cart_recovered");
  });

  it("enforces server-side RBAC and subscription entitlements on exports and dashboard pages", () => {
    const exportsRoute = read("src/app/api/exports/[reportType]/route.ts");
    expect(exportsRoute).toContain('roleHasPermission(activeTenant.role, "customers.export")');
    expect(exportsRoute).toContain('canUseFeature(entitlements, "advancedAnalytics")');
    expect(exportsRoute).toContain('canUseFeature(entitlements, "marketingTools")');
    expect(exportsRoute).toContain("escapeCsvCell");

    const analyticsPage = read("src/app/dashboard/analytics/page.tsx");
    expect(analyticsPage).toContain('canUseFeature(entitlements, "advancedAnalytics")');

    const marketingPage = read("src/app/dashboard/marketing/page.tsx");
    expect(marketingPage).toContain('canUseFeature(entitlements, "marketingTools")');
  });

  it("uses hashed opaque tokens for cart recovery and unsubscribe and avoids unsafe HTML injection", () => {
    const recoverRoute = read("src/app/api/storefront/[tenantKey]/cart/recover/route.ts");
    expect(recoverRoute).toContain("hashCartToken");
    expect(recoverRoute).toContain("checkRateLimit");
    expect(recoverRoute).toContain("httpOnly: true");

    const unsubRoute = read("src/app/api/marketing/unsubscribe/route.ts");
    expect(unsubRoute).toContain("unsubscribe_token_hash");
    expect(unsubRoute).toContain("checkRateLimit");

    const marketingService = read("src/modules/marketing/service.ts");
    expect(marketingService).not.toMatch(/select\([\s\S]*encrypted_whatsapp_token/);

    for (const rel of [
      "src/app/dashboard/analytics/analytics-client.tsx",
      "src/app/dashboard/customers/customers-client.tsx",
      "src/app/dashboard/customers/[customerId]/customer-detail-client.tsx",
      "src/app/dashboard/marketing/marketing-client.tsx",
      "src/app/dashboard/marketing/coupons/coupons-client.tsx",
      "src/app/dashboard/marketing/abandoned-carts/abandoned-carts-client.tsx",
    ]) {
      expect(read(rel)).not.toContain("dangerouslySetInnerHTML");
    }
  });
});
