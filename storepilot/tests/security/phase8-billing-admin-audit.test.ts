import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const rootDir = path.resolve(__dirname, "../..");
const migration10 = fs.readFileSync(
  path.join(rootDir, "supabase/migrations/20261230000010_phase8_subscriptions_billing_super_admin.sql"),
  "utf8",
);
const billingService = fs.readFileSync(path.join(rootDir, "src/modules/billing/service.ts"), "utf8");
const billingActions = fs.readFileSync(path.join(rootDir, "src/modules/billing/actions.ts"), "utf8");
const billingClient = fs.readFileSync(
  path.join(rootDir, "src/app/dashboard/settings/billing/billing-client.tsx"),
  "utf8",
);
const superAdminActions = fs.readFileSync(
  path.join(rootDir, "src/modules/super-admin/actions.ts"),
  "utf8",
);
const superAdminOverviewApi = fs.readFileSync(
  path.join(rootDir, "src/app/api/super-admin/overview/route.ts"),
  "utf8",
);
const superAdminCsvApi = fs.readFileSync(
  path.join(rootDir, "src/app/api/super-admin/financials/export/route.ts"),
  "utf8",
);
const platformWebhook = fs.readFileSync(
  path.join(rootDir, "src/app/api/webhooks/paystack-platform/route.ts"),
  "utf8",
);
const lifecycleCron = fs.readFileSync(
  path.join(rootDir, "src/app/api/cron/subscription-lifecycle/route.ts"),
  "utf8",
);
const invoicePdfApi = fs.readFileSync(
  path.join(rootDir, "src/app/api/billing/invoices/[invoiceId]/pdf/route.ts"),
  "utf8",
);
const headersLib = fs.readFileSync(path.join(rootDir, "src/lib/security/headers.ts"), "utf8");

describe("Phase 8 subscriptions, billing & Super Admin security audit", () => {
  it("enforces FORCE RLS, separate subscription tables, and immutable lifecycle logs", () => {
    expect(migration10).toContain("CREATE TABLE IF NOT EXISTS public.subscription_payments");
    expect(migration10).toContain("CREATE TABLE IF NOT EXISTS public.subscription_invoices");
    expect(migration10).toContain("CREATE TABLE IF NOT EXISTS public.subscription_lifecycle_events");
    expect(migration10).toContain("ALTER TABLE public.subscription_payments FORCE ROW LEVEL SECURITY;");
    expect(migration10).toContain("ALTER TABLE public.subscription_invoices FORCE ROW LEVEL SECURITY;");
    expect(migration10).toContain("ALTER TABLE public.subscription_lifecycle_events FORCE ROW LEVEL SECURITY;");
    expect(migration10).toContain("REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.subscription_payments");
    expect(migration10).toContain("trg_subscription_lifecycle_events_immutable");
    expect(migration10).toContain(
      "REVOKE ALL ON FUNCTION public.activate_verified_subscription_payment",
    );
  });

  it("never accepts browser-supplied amounts and validates Paystack webhook HMAC + idempotency", () => {
    expect(billingService).toContain('from("subscription_plans")');
    expect(billingService).toContain("verifyTransaction(params.reference)");
    expect(platformWebhook).toContain("await req.text()");
    expect(platformWebhook).toContain("verifyPlatformPaystackWebhookSignature");
    expect(platformWebhook).toContain("payment_webhook_events");
    expect(platformWebhook).toContain('insertErr.code === "23505"');
    expect(platformWebhook).toContain("Amount or currency mismatch");
  });

  it("protects Super Admin pages, actions, and APIs with separate role + MFA aal2", () => {
    expect(headersLib).toContain('pathname.startsWith("/super-admin/")');
    expect(headersLib).toContain('pathname.startsWith("/api/super-admin/")');
    expect(superAdminActions).toContain("requirePlatformAdmin");
    expect(superAdminOverviewApi).toContain('auth.aal !== "aal2"');
    expect(superAdminCsvApi).toContain('auth.aal !== "aal2"');
    expect(superAdminCsvApi).toContain("escapeCsvCell");
  });

  it("enforces RBAC, rate limits, tenant scoping on invoices, and cron auth", () => {
    expect(billingActions).toContain('roleHasPermission(membership.role, "billing.manage")');
    expect(billingActions).toContain('checkRateLimit("billing:checkout"');
    expect(invoicePdfApi).toContain('membership.role === "owner" || membership.role === "admin"');
    expect(lifecycleCron).toContain("CRON_SHARED_SECRET");
    expect(lifecycleCron).toContain("crypto.timingSafeEqual");
    expect(lifecycleCron).toContain("dedupeKey");
  });

  it("keeps secret keys and unsafe browser APIs out of merchant billing client", () => {
    expect(billingClient).not.toContain("PAYSTACK_SECRET_KEY");
    expect(billingClient).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(billingClient).not.toContain("window.confirm");
    expect(billingClient).not.toContain("dangerouslySetInnerHTML");
  });
});
