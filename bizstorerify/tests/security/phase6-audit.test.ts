import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const rootDir = path.resolve(__dirname, "../..");

function read(relPath: string): string {
  return fs.readFileSync(path.join(rootDir, relPath), "utf8");
}

describe("Phase 6 security & isolation audit", () => {
  const migration = read("supabase/migrations/20261230000008_phase6_commerce_orders_paystack.sql");

  it("enables and forces RLS on all 15 Phase 6 tables", () => {
    const tables = [
      "merchant_payment_settings",
      "tax_settings",
      "shipping_methods",
      "discount_codes",
      "customers",
      "carts",
      "cart_items",
      "orders",
      "order_items",
      "order_events",
      "payments",
      "payment_refunds",
      "payment_webhook_events",
      "digital_entitlements",
      "inventory_reservations",
    ];
    for (const t of tables) {
      expect(migration).toContain(`ALTER TABLE public.${t} ENABLE ROW LEVEL SECURITY;`);
      expect(migration).toContain(`ALTER TABLE public.${t} FORCE ROW LEVEL SECURITY;`);
    }
  });

  it("uses private.is_tenant_member (not undefined helpers) and valid audit actor_type", () => {
    expect(migration).not.toContain("public.has_tenant_role(");
    expect(migration).not.toContain("public.is_tenant_member(");
    expect(migration).toContain("private.is_tenant_member(");
    expect(migration).toContain("'merchant_user'");
  });

  it("enforces immutability, webhook isolation, and idempotent payment commit", () => {
    expect(migration).toContain("REVOKE UPDATE, DELETE, TRUNCATE ON public.order_items FROM anon, authenticated;");
    expect(migration).toContain("REVOKE UPDATE, DELETE, TRUNCATE ON public.order_events FROM anon, authenticated;");
    expect(migration).toContain("REVOKE ALL ON public.payment_webhook_events FROM anon, authenticated;");
    expect(migration).toContain("REVOKE ALL ON public.carts FROM anon, authenticated;");
    expect(migration).toContain("REVOKE ALL ON public.cart_items FROM anon, authenticated;");
    expect(migration).toContain("FOR UPDATE");
    expect(migration).toContain("Amount or currency mismatch on verified payment");
    expect(migration).toContain("AND o.lookup_token_hash = p_lookup_token_hash");
  });

  it("never returns encrypted or decrypted payment secrets to dashboard UI", () => {
    const service = read("src/modules/commerce/service.ts");
    expect(service).toContain("has_secret_key: Boolean(pay.encrypted_secret_key)");
    const settingsClient = read("src/app/dashboard/settings/commerce/commerce-settings-client.tsx");
    expect(settingsClient).not.toContain("encrypted_secret_key");
  });

  it("validates raw webhook signature and never exposes permanent public digital URLs", () => {
    const webhook = read("src/app/api/webhooks/paystack/route.ts");
    expect(webhook).toContain("await req.text()");
    expect(webhook).toContain("verifyPaystackSignature");
    expect(webhook).toContain("payment_webhook_events");

    const digital = read("src/app/api/digital/[token]/route.ts");
    expect(digital).toContain('from("store-private")');
    expect(digital).toContain("createSignedUrl");
    expect(digital).toContain("consume_digital_download");
    expect(digital).not.toContain("getPublicUrl");
  });

  it("defines hardened atomic Phase 6 RPCs in Migration 0011", () => {
    const fixMigration = read("supabase/migrations/20261230000011_phase6_fixes.sql");
    expect(fixMigration).toContain("public.consume_discount_code(");
    expect(fixMigration).toContain("public.release_discount_code_usage(");
    expect(fixMigration).toContain("public.consume_digital_download(");
    expect(fixMigration).toContain("public.record_order_refund(");
    expect(fixMigration).toContain("public.release_expired_order_reservations()");
    expect(fixMigration).toContain("FOR UPDATE");
    expect(fixMigration).toContain("SET search_path = ''");
    expect(fixMigration).toContain("REVOKE ALL ON FUNCTION public.consume_discount_code(UUID, UUID) FROM PUBLIC, anon, authenticated;");
    expect(fixMigration).toContain("REVOKE ALL ON FUNCTION public.consume_digital_download(TEXT) FROM PUBLIC, anon, authenticated;");
    expect(fixMigration).toContain("REVOKE ALL ON FUNCTION public.record_order_refund(UUID, UUID, UUID, TEXT, BIGINT, TEXT, TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;");
    expect(fixMigration).toContain("'shipping.method_deleted'");
    expect(fixMigration).toContain("'discount.deleted'");
  });

  it("enforces RBAC export checks, atomic checkout/refunds, email escaping, and cron GET support", () => {
    const exportRoute = read("src/app/api/orders/export/route.ts");
    expect(exportRoute).toContain('roleHasPermission(activeTenant.role, "customers.export")');
    expect(exportRoute).toContain("fromDate:");
    expect(exportRoute).toContain("toDate:");

    const checkoutRoute = read("src/app/api/storefront/[tenantKey]/checkout/route.ts");
    expect(checkoutRoute).toMatch(/admin\.rpc\("consume_discount_code(_v2)?"/);
    expect(checkoutRoute).toContain('admin.rpc("release_discount_code_usage"');
    expect(checkoutRoute).toContain("isSingleHostEnvironment(rawHost)");

    const verifyRoute = read("src/app/api/storefront/[tenantKey]/payments/verify/route.ts");
    expect(verifyRoute).toContain("escapeHtml(");
    expect(verifyRoute).toContain('.neq("payment_status", "paid")');

    const digitalLinkRoute = read("src/app/api/storefront/[tenantKey]/digital-link/route.ts");
    expect(digitalLinkRoute).toContain("checkRateLimit(");
    expect(digitalLinkRoute).toContain("timingSafeEqual");

    const webhookRoute = read("src/app/api/webhooks/paystack/route.ts");
    expect(webhookRoute).toContain("if (commitErr)");
    expect(webhookRoute).toContain("if (paymentStatus !== \"paid\")");
    expect(webhookRoute).toContain("PAYSTACK_PLATFORM_SECRET_KEY");

    const cronRoute = read("src/app/api/cron/release-reservations/route.ts");
    expect(cronRoute).toContain("export async function GET(");
    expect(cronRoute).toContain("export async function POST(");

    const vercelConfig = read("vercel.json");
    expect(vercelConfig).toContain("/api/cron/release-reservations");

    const commerceActions = read("src/modules/commerce/actions.ts");
    expect(commerceActions).toContain('admin.rpc("record_order_refund"');
    expect(commerceActions).toContain("Discount start date must be before the expiry date.");
  });
});
