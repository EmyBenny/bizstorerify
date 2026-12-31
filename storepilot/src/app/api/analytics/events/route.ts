import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/config/env";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { resolveStorefrontTenantByKey } from "@/modules/commerce/service";

const eventSchema = z.object({
  tenantKey: z.string().trim().min(1).max(255),
  eventType: z.enum(["product_view", "add_to_cart", "checkout_started", "campaign_visit"]),
  productId: z.string().uuid().optional(),
  dedupeKey: z.string().trim().max(120).optional(),
  utmSource: z.string().trim().max(64).optional(),
  utmMedium: z.string().trim().max(64).optional(),
  utmCampaign: z.string().trim().max(80).optional(),
  consent: z.boolean().optional().default(true),
});

function getClientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

/**
 * Privacy-safe storefront analytics event ingestion.
 * Never stores payment credentials, card data, passwords, or raw IP addresses.
 */
export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false }, { status: 202 });
  }

  const rl = await checkRateLimit("analytics_event", getClientIp(req), 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many events." }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  const parsed = eventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid event payload." }, { status: 400 });
  }

  if (!parsed.data.consent) {
    return NextResponse.json({ ok: true, skipped: "consent_declined" });
  }

  const tenant = await resolveStorefrontTenantByKey(parsed.data.tenantKey);
  if (!tenant || tenant.availability !== "live") {
    return NextResponse.json({ ok: false }, { status: 404 });
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("analytics_events").insert({
    tenant_id: tenant.tenantId,
    store_id: tenant.storeId,
    event_type: parsed.data.eventType,
    dedupe_key: parsed.data.dedupeKey || null,
    product_id: parsed.data.productId || null,
    utm_source: parsed.data.utmSource || null,
    utm_medium: parsed.data.utmMedium || null,
    utm_campaign: parsed.data.utmCampaign || null,
    metadata_json: {},
  });

  // Treat unique dedupe conflicts as clean idempotent success
  if (error && error.code !== "23505") {
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
