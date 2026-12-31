import { NextResponse, type NextRequest } from "next/server";
import { generateInvoicePdfBuffer } from "@/lib/billing/pdf-invoice";
import { isAllowedPlatformAdminRole } from "@/lib/security/rbac";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedContext } from "@/modules/auth/service";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ invoiceId: string }> },
) {
  const auth = await getAuthenticatedContext();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { invoiceId } = await context.params;
  if (!UUID_REGEX.test(invoiceId)) {
    return NextResponse.json({ error: "Invalid invoice ID" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: invoice, error } = await admin
    .from("subscription_invoices")
    .select(
      "id, tenant_id, invoice_number, plan_name_snapshot, billing_interval, billing_period_start, billing_period_end, merchant_name_snapshot, merchant_email_snapshot, merchant_address_snapshot, amount_minor, currency, status, provider_reference, issued_at",
    )
    .eq("id", invoiceId)
    .maybeSingle();

  if (error || !invoice) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  const isPlatformAdmin =
    Boolean(auth.platformAdmin?.isActive) &&
    isAllowedPlatformAdminRole(auth.platformAdmin?.role, [
      "super_admin",
      "finance",
      "ops",
      "support",
    ]) &&
    (!auth.platformAdmin?.mfaRequired || auth.aal === "aal2");

  const membership = auth.memberships.find((m) => m.id === String(invoice.tenant_id));
  const isAuthorizedTenantMember =
    membership && (membership.role === "owner" || membership.role === "admin");

  if (!isAuthorizedTenantMember && !isPlatformAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data: settingsRows } = await admin
    .from("platform_settings")
    .select("key, value_json")
    .in("key", ["platform_name", "platform_owner", "support_email"]);

  const settingsMap = new Map<string, string>();
  for (const r of settingsRows ?? []) {
    if (typeof r.value_json === "string") {
      settingsMap.set(String(r.key), r.value_json);
    }
  }

  const addrObj =
    invoice.merchant_address_snapshot && typeof invoice.merchant_address_snapshot === "object"
      ? (invoice.merchant_address_snapshot as Record<string, unknown>)
      : {};
  const addressParts = [addrObj.line1, addrObj.city, addrObj.state, addrObj.country]
    .filter((v) => typeof v === "string" && v.trim().length > 0)
    .map((v) => String(v).trim());

  const pdfBuffer = generateInvoicePdfBuffer({
    invoiceNumber: String(invoice.invoice_number),
    issuedAt: String(invoice.issued_at),
    status: String(invoice.status),
    providerReference: String(invoice.provider_reference),
    platformName: settingsMap.get("platform_name") || "Bizstorerify",
    platformOwner: settingsMap.get("platform_owner") || "Benny Digital Access",
    supportEmail: settingsMap.get("support_email") || "support@bizstorerify.com",
    merchantName: String(invoice.merchant_name_snapshot),
    merchantEmail: invoice.merchant_email_snapshot ? String(invoice.merchant_email_snapshot) : null,
    merchantAddress: addressParts.length > 0 ? addressParts.join(", ") : null,
    planName: String(invoice.plan_name_snapshot),
    billingInterval: invoice.billing_interval === "annual" ? "annual" : "monthly",
    periodStart: String(invoice.billing_period_start),
    periodEnd: String(invoice.billing_period_end),
    amountMinor: String(invoice.amount_minor ?? 0),
    currency: String(invoice.currency ?? "NGN").toUpperCase(),
  });

  const safeFilename = String(invoice.invoice_number).replace(/[^A-Za-z0-9_-]/g, "");
  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${safeFilename}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
