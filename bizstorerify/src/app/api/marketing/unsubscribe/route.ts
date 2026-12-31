import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/config/env";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw, "utf8").digest("hex");
}

function getClientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

function renderHtml(title: string, message: string): string {
  const safeTitle = title.replace(/[<>&]/g, "");
  const safeMsg = message.replace(/[<>&]/g, "");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${safeTitle}</title><style>body{font-family:system-ui,sans-serif;background:#f6f8f6;color:#10241d;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:16px}.card{max-width:420px;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:32px;text-align:center}h1{font-size:20px;margin:0 0 8px}p{font-size:14px;color:#475569;line-height:1.5;margin:0}</style></head><body><div class="card"><h1>${safeTitle}</h1><p>${safeMsg}</p></div></body></html>`;
}

export async function GET(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return new NextResponse(renderHtml("Unavailable", "Unsubscribe service is unavailable."), {
      status: 503,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  const rl = await checkRateLimit("marketing_unsub", getClientIp(req), 30, 60_000);
  if (!rl.allowed) {
    return new NextResponse(renderHtml("Too many requests", "Please wait a moment and try again."), {
      status: 429,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  const token = req.nextUrl.searchParams.get("token")?.trim() ?? "";
  if (token.length < 16) {
    return new NextResponse(renderHtml("Invalid link", "This unsubscribe link is not valid."), {
      status: 400,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  const admin = createSupabaseAdminClient();
  const { data: customer } = await admin
    .from("customers")
    .select("id")
    .eq("unsubscribe_token_hash", hashToken(token))
    .maybeSingle();

  if (!customer) {
    return new NextResponse(
      renderHtml("Link expired", "This unsubscribe link has already been used or is no longer valid."),
      { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  }

  await admin
    .from("customers")
    .update({
      marketing_opt_in: false,
      marketing_unsubscribed_at: new Date().toISOString(),
      unsubscribe_token_hash: null,
    })
    .eq("id", customer.id);

  return new NextResponse(
    renderHtml(
      "You have been unsubscribed",
      "You will no longer receive promotional marketing emails from this store. Order receipts will still be delivered.",
    ),
    { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}
