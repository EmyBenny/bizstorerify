import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/config/env";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  getCartCookieName,
  hashCartToken,
  resolveStorefrontTenantByKey,
} from "@/modules/commerce/service";

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw).trim().toLowerCase();
  } catch {
    return "";
  }
}

function getClientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

/**
 * Validates an opaque cart recovery token strictly by SHA-256 hash,
 * binds a fresh HttpOnly cart cookie without exposing guest PII, and redirects to cart.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ tenantKey: string }> },
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }

  const rl = await checkRateLimit("cart_recover", getClientIp(req), 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many recovery attempts." }, { status: 429 });
  }

  const { tenantKey } = await context.params;
  const decodedKey = safeDecode(tenantKey);
  const rawToken = req.nextUrl.searchParams.get("token")?.trim() ?? "";

  if (!decodedKey || rawToken.length < 16) {
    return NextResponse.redirect(new URL(`/sites/${encodeURIComponent(decodedKey)}/cart`, req.url));
  }

  const tenant = await resolveStorefrontTenantByKey(decodedKey);
  if (!tenant) {
    return NextResponse.json({ error: "Store not found." }, { status: 404 });
  }

  const admin = createSupabaseAdminClient();
  const tokenHash = hashCartToken(rawToken);
  const { data: cart } = await admin
    .from("carts")
    .select("id, recovery_status")
    .eq("tenant_id", tenant.tenantId)
    .eq("recovery_token_hash", tokenHash)
    .maybeSingle();

  if (!cart || cart.recovery_status === "recovered" || cart.recovery_status === "expired") {
    return NextResponse.redirect(
      new URL(`/sites/${encodeURIComponent(decodedKey)}/cart?recovery=invalid`, req.url),
    );
  }

  // Rotate session token hash securely so the shopper resumes this exact cart
  const newSessionRaw = crypto.randomBytes(24).toString("base64url");
  const newSessionHash = hashCartToken(newSessionRaw);
  await admin
    .from("carts")
    .update({
      session_token_hash: newSessionHash,
      last_activity_at: new Date().toISOString(),
    })
    .eq("id", cart.id)
    .eq("tenant_id", tenant.tenantId);

  const redirectRes = NextResponse.redirect(
    new URL(`/sites/${encodeURIComponent(decodedKey)}/cart?recovered=1`, req.url),
  );
  redirectRes.cookies.set(getCartCookieName(decodedKey), newSessionRaw, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
  return redirectRes;
}
