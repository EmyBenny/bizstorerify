import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/config/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Serves short-lived signed download URLs for digital products ONLY after verified payment.
 * Never exposes permanent public URLs for private digital product files.
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }

  const { token } = await context.params;
  const cleanToken = token?.trim();
  if (!cleanToken || cleanToken.length < 16) {
    return NextResponse.json({ error: "Invalid download token." }, { status: 400 });
  }

  const tokenHash = crypto.createHash("sha256").update(cleanToken, "utf8").digest("hex");
  const admin = createSupabaseAdminClient();

  const { data: rows, error: rpcErr } = await admin.rpc("consume_digital_download", {
    p_token_hash: tokenHash,
  });

  if (rpcErr) {
    return NextResponse.json({ error: "Could not verify download link." }, { status: 500 });
  }

  const result = (Array.isArray(rows) ? rows[0] : rows) as {
    status?: string;
    entitlement_id?: string | null;
    storage_path?: string | null;
    file_name?: string | null;
    download_count?: number;
  } | null;

  if (!result || result.status === "not_found") {
    return NextResponse.json({ error: "Download link not found." }, { status: 404 });
  }
  if (result.status === "unpaid") {
    return NextResponse.json({ error: "Order payment is not verified." }, { status: 403 });
  }
  if (result.status === "revoked") {
    return NextResponse.json({ error: "This download entitlement has been revoked." }, { status: 403 });
  }
  if (result.status === "expired") {
    return NextResponse.json({ error: "This download link has expired." }, { status: 410 });
  }
  if (result.status === "limit_reached") {
    return NextResponse.json({ error: "Download limit reached." }, { status: 403 });
  }
  if (result.status !== "ok" || !result.storage_path) {
    return NextResponse.json({ error: "Digital file unavailable." }, { status: 404 });
  }

  const { data: signed, error: signErr } = await admin.storage
    .from("store-private")
    .createSignedUrl(result.storage_path, 60, { download: result.file_name || true });

  if (signErr || !signed?.signedUrl) {
    if (result.entitlement_id) {
      await admin
        .from("digital_entitlements")
        .update({ download_count: Math.max(0, Number(result.download_count ?? 1) - 1) })
        .eq("id", result.entitlement_id);
    }
    return NextResponse.json({ error: "Could not generate download link." }, { status: 500 });
  }

  return NextResponse.redirect(signed.signedUrl, { status: 302 });
}
