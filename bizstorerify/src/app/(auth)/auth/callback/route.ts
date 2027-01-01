import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicEnv, isSupabaseConfigured } from "@/config/env";
import { resolveCookieOptionsFromHeaders } from "@/lib/security/cookie-options";
import { sanitizeNextPath } from "@/lib/security/redirect";

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

function resolveRedirectOrigin(request: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "");
  if (configured && !/^https?:\/\/localhost(:\d+)?$/i.test(configured)) {
    try {
      return new URL(configured).origin;
    } catch {
      // Fall through to forwarded headers / request origin
    }
  }

  const forwardedHost = (
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    ""
  )
    .split(",")[0]
    ?.trim();

  if (forwardedHost && /^[a-z0-9.-]+(:\d{1,5})?$/i.test(forwardedHost)) {
    const isLocal =
      /^localhost(:\d+)?$/i.test(forwardedHost) || /^127\.0\.0\.1(:\d+)?$/.test(forwardedHost);
    return `${isLocal ? "http" : "https"}://${forwardedHost.toLowerCase()}`;
  }

  return request.nextUrl.origin;
}

function isPkceVerifierError(error: { code?: string; message?: string }): boolean {
  const code = (error.code ?? "").toLowerCase();
  const msg = (error.message ?? "").toLowerCase();
  return (
    code === "pkce_code_verifier_not_found" ||
    msg.includes("code verifier") ||
    msg.includes("pkce")
  );
}

/**
 * Handles email verification and password recovery redirects from Supabase Auth.
 * Supports both PKCE authorization codes (`?code=`) and cross-device OTP token
 * hashes (`?token_hash=&type=`), guaranteeing session cookies are copied onto the
 * redirect response.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const redirectOrigin = resolveRedirectOrigin(request);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const rawType = searchParams.get("type") as EmailOtpType | null;
  const upstreamError = searchParams.get("error");
  const upstreamErrorCode = (searchParams.get("error_code") ?? "").toLowerCase();

  const defaultNext = rawType === "signup" ? "/onboarding?verified=1" : "/dashboard";
  const next = sanitizeNextPath(searchParams.get("next"), defaultNext);

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(`${redirectOrigin}/login?error=not_configured`);
  }

  if (upstreamError) {
    if (upstreamErrorCode === "otp_expired" || upstreamError === "access_denied") {
      return NextResponse.redirect(`${redirectOrigin}/login?error=link_expired`);
    }
    return NextResponse.redirect(`${redirectOrigin}/login?error=invalid_callback`);
  }

  const env = getPublicEnv();
  const cookiesToApply: Array<{ name: string; value: string; options: CookieOptions }> = [];

  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
          cookiesToSet.forEach((cookie) => {
            cookiesToApply.push(cookie);
          });
        },
      },
    },
  );

  const baseCookieOptions = resolveCookieOptionsFromHeaders(request.headers);
  const buildRedirect = (pathWithQuery: string) => {
    const response = NextResponse.redirect(`${redirectOrigin}${pathWithQuery}`);
    for (const { name, value, options } of cookiesToApply) {
      response.cookies.set(name, value, {
        ...options,
        ...baseCookieOptions,
      });
    }
    return response;
  };

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return buildRedirect(next);
    }

    // Cross-device / email-app clicks often lack the browser PKCE verifier cookie
    // even after Supabase has already confirmed the user's email address.
    if (isPkceVerifierError(error)) {
      return NextResponse.redirect(`${redirectOrigin}/login?verified=check`);
    }

    return NextResponse.redirect(`${redirectOrigin}/login?error=link_expired`);
  }

  if (tokenHash && rawType && ALLOWED_OTP_TYPES.has(rawType)) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: rawType,
    });
    if (!error) {
      return buildRedirect(next);
    }
    return NextResponse.redirect(`${redirectOrigin}/login?error=link_expired`);
  }

  return NextResponse.redirect(`${redirectOrigin}/login?error=invalid_callback`);
}
