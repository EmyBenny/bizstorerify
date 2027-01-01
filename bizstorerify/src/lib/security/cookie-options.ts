import { headers } from "next/headers";
import { normalizeHostname } from "@/lib/security/headers";

export interface SessionCookieOptions {
  httpOnly: true;
  sameSite: "lax" | "none";
  secure: boolean;
  partitioned?: boolean;
  path: "/";
}

function isIframePreviewHost(rawHost: string | null | undefined): boolean {
  const host = normalizeHostname(rawHost);
  return host.endsWith(".run.app");
}

/**
 * Resolves secure host-only cookie attributes.
 * - On AI Studio HTTPS iframe previews (*.run.app), Chrome/Safari drop SameSite=Lax
 *   cookies inside third-party iframes, so we emit SameSite=None; Secure; Partitioned (CHIPS).
 * - On production Vercel / custom domains and local HTTP dev, strict SameSite=Lax applies.
 */
export function resolveCookieOptionsFromHeaders(hdrs: Headers): SessionCookieOptions {
  const rawHost = (hdrs.get("x-forwarded-host") || hdrs.get("host") || "").split(",")[0]?.trim();
  const origin = hdrs.get("origin") || "";
  const referer = hdrs.get("referer") || "";

  let originHost = "";
  for (const urlCandidate of [origin, referer]) {
    if (!urlCandidate) continue;
    try {
      originHost = new URL(urlCandidate).hostname;
      if (originHost) break;
    } catch {
      // Ignore malformed header
    }
  }

  if (isIframePreviewHost(rawHost) || isIframePreviewHost(originHost)) {
    return {
      httpOnly: true,
      sameSite: "none",
      secure: true,
      partitioned: true,
      path: "/",
    };
  }

  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
}

export async function getSessionCookieOptions(): Promise<SessionCookieOptions> {
  try {
    const hdrs = await headers();
    return resolveCookieOptionsFromHeaders(hdrs);
  } catch {
    return {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    };
  }
}
