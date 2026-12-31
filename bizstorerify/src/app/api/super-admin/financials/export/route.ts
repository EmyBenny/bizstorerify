import { NextResponse } from "next/server";
import { escapeCsvCell } from "@/lib/billing/financials";
import { isAllowedPlatformAdminRole } from "@/lib/security/rbac";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { getAuthenticatedContext } from "@/modules/auth/service";
import { getSuperAdminFinancials } from "@/modules/super-admin/service";

export async function GET() {
  const auth = await getAuthenticatedContext();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (
    !auth.platformAdmin?.isActive ||
    !isAllowedPlatformAdminRole(auth.platformAdmin.role, ["super_admin", "finance"])
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (auth.platformAdmin.mfaRequired && auth.aal !== "aal2") {
    return NextResponse.json({ error: "Two-factor verification required." }, { status: 403 });
  }

  const rl = await checkRateLimit("super_admin:csv_export", auth.userId, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many export requests." }, { status: 429 });
  }

  const financials = await getSuperAdminFinancials();
  const header = [
    "Reference",
    "Merchant",
    "Plan",
    "Billing Interval",
    "Status",
    "Amount (Minor Units)",
    "Refunded (Minor Units)",
    "Currency",
    "Channel",
    "Paid At",
    "Created At",
  ];

  const rows = financials.payments.map((p) =>
    [
      p.provider_reference,
      p.tenant_name ?? p.tenant_id,
      p.plan_name ?? p.plan_code ?? p.plan_id,
      p.billing_interval,
      p.status,
      p.amount_minor,
      p.refunded_amount_minor,
      p.currency,
      p.channel ?? "",
      p.paid_at ?? "",
      p.created_at,
    ]
      .map(escapeCsvCell)
      .join(","),
  );

  const csv = [header.join(","), ...rows].join("\n");
  const stamp = new Date().toISOString().slice(0, 10);

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="bizstorerify-saas-financials-${stamp}.csv"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
