import { NextResponse, type NextRequest } from "next/server";
import { getRootDomain, isSupabaseConfigured } from "@/config/env";
import { getPrimaryDomainRedirectUrl } from "@/lib/domains/display";
import {
  classifyHost,
  isAdminHostPathAllowed,
  isAdminPath,
  isInternalSitesPath,
  isSingleHostEnvironment,
  isStorefrontApiPathAllowed,
  normalizeHostname,
  stripInternalHeaders,
} from "@/lib/security/headers";
import { refreshSupabaseSession } from "@/lib/supabase/middleware";

const PROTECTED_DASHBOARD_PREFIXES = ["/dashboard", "/onboarding"];
const AUTH_ENTRY_PATHS = ["/login", "/register", "/forgot-password"];

interface ResolvedDomainRoute {
  tenant_key: string;
  canonical_hostname: string | null;
  availability: "live" | "paused" | "draft";
  is_custom_domain: boolean;
  is_primary: boolean;
}

/**
 * Edge-safe lookup of verified active domains using the public minimal
 * resolve_domain_route RPC. Fails closed (returns null) if unverified,
 * disconnected, unknown, or unreachable so unverified domains can never
 * serve a merchant storefront.
 */
async function lookupVerifiedDomainRoute(
  hostname: string,
): Promise<ResolvedDomainRoute | null> {
  if (!isSupabaseConfigured()) return null;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) return null;

  try {
    const endpoint = `${supabaseUrl.replace(/\/$/, "")}/rest/v1/rpc/resolve_domain_route`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_hostname: hostname }),
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
    });

    if (!res.ok) return null;
    const rows = (await res.json()) as unknown;
    if (!Array.isArray(rows) || rows.length === 0) return null;

    const first = rows[0] as Record<string, unknown>;
    const tenantKey = String(first.tenant_key ?? "").trim().toLowerCase();
    if (!tenantKey) return null;

    return {
      tenant_key: tenantKey,
      canonical_hostname: first.canonical_hostname ? String(first.canonical_hostname) : null,
      availability:
        first.availability === "live" || first.availability === "paused"
          ? first.availability
          : "draft",
      is_custom_domain: Boolean(first.is_custom_domain),
      is_primary: Boolean(first.is_primary),
    };
  } catch {
    return null;
  }
}

/**
 * Copies rotated Supabase Auth cookies onto redirect responses so refreshed
 * tokens are never dropped during middleware redirects (F8).
 */
function redirectWithCookies(url: URL, sourceResponse: NextResponse): NextResponse {
  const redirectRes = NextResponse.redirect(url);
  for (const cookie of sourceResponse.cookies.getAll()) {
    redirectRes.cookies.set(cookie);
  }
  return redirectRes;
}

function notFoundResponse(message = "Not Found"): NextResponse {
  return new NextResponse(message, {
    status: 404,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const rawHost = request.headers.get("host");
  const cleanHost = normalizeHostname(rawHost);
  const rootDomain = getRootDomain();
  const singleHost = isSingleHostEnvironment(rawHost);

  // Reject malformed/comma-separated Host headers immediately (prevents host-header injection).
  if (!cleanHost || rawHost?.includes(",")) {
    return notFoundResponse("Invalid host.");
  }

  // Strip any client-supplied internal x-bizstorerify-* headers immediately.
  const requestHeaders = stripInternalHeaders(request.headers);
  const route = classifyHost(rawHost, rootDomain);

  // 1. Public merchant storefront host (*.bizstorerify.com or custom BYO domain)
  if (route.kind === "storefront") {
    // Block direct access to internal platform routes on merchant hostnames.
    if (
      isInternalSitesPath(pathname) ||
      isAdminPath(pathname) ||
      pathname === "/superadminportal" ||
      pathname.startsWith("/superadminportal/") ||
      pathname.startsWith("/dashboard") ||
      pathname.startsWith("/onboarding")
    ) {
      return notFoundResponse();
    }

    const isApiRoute = pathname.startsWith("/api/");
    if (isApiRoute && !isStorefrontApiPathAllowed(pathname)) {
      return notFoundResponse();
    }

    const isCustomHostname = route.tenantKey.includes(".");
    const lookupHost = isCustomHostname ? cleanHost : `${route.tenantKey}.${normalizeHostname(rootDomain)}`;
    const isPreviewRequest = request.nextUrl.searchParams.has("preview");

    // Verify custom domains strictly server-side before routing.
    // Unverified, pending, failed, disconnected, or unknown custom domains NEVER serve a storefront.
    if (isCustomHostname) {
      const resolved = await lookupVerifiedDomainRoute(lookupHost);
      if (!resolved) {
        return notFoundResponse("Store domain not connected or pending verification.");
      }

      // Redirect secondary verified hosts cleanly to the store's primary canonical hostname.
      const redirectDest = getPrimaryDomainRedirectUrl({
        incomingHost: cleanHost,
        canonicalHostname: resolved.canonical_hostname,
        pathname,
        search,
        isPreview: isPreviewRequest,
        isApiRoute,
      });

      if (redirectDest) {
        return NextResponse.redirect(redirectDest, 308);
      }

      if (isApiRoute) {
        requestHeaders.set("x-bizstorerify-host-kind", "storefront");
        requestHeaders.set("x-bizstorerify-tenant-key", resolved.tenant_key);
        return NextResponse.next({ request: { headers: requestHeaders } });
      }

      const rewriteUrl = request.nextUrl.clone();
      rewriteUrl.pathname = `/sites/${encodeURIComponent(resolved.tenant_key)}${pathname === "/" ? "" : pathname}`;
      requestHeaders.set("x-bizstorerify-host-kind", "storefront");
      requestHeaders.set("x-bizstorerify-tenant-key", resolved.tenant_key);
      requestHeaders.set("x-bizstorerify-custom-domain", cleanHost);
      return NextResponse.rewrite(rewriteUrl, {
        request: { headers: requestHeaders },
      });
    }

    // Bizstorerify free subdomain (*.bizstorerify.com): redirect to verified custom primary domain when live.
    if (!isApiRoute && !isPreviewRequest && isSupabaseConfigured()) {
      const resolved = await lookupVerifiedDomainRoute(lookupHost);
      if (resolved && resolved.canonical_hostname && resolved.availability === "live") {
        const redirectDest = getPrimaryDomainRedirectUrl({
          incomingHost: cleanHost,
          canonicalHostname: resolved.canonical_hostname,
          pathname,
          search,
          isPreview: isPreviewRequest,
          isApiRoute,
        });
        if (redirectDest) {
          return NextResponse.redirect(redirectDest, 308);
        }
      }
    }

    if (isApiRoute) {
      requestHeaders.set("x-bizstorerify-host-kind", "storefront");
      requestHeaders.set("x-bizstorerify-tenant-key", route.tenantKey);
      return NextResponse.next({ request: { headers: requestHeaders } });
    }

    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = `/sites/${encodeURIComponent(route.tenantKey)}${pathname === "/" ? "" : pathname}`;
    requestHeaders.set("x-bizstorerify-host-kind", "storefront");
    requestHeaders.set("x-bizstorerify-tenant-key", route.tenantKey);
    return NextResponse.rewrite(rewriteUrl, {
      request: { headers: requestHeaders },
    });
  }

  // 2. Block direct browsing to internal /sites/* path on non-storefront hosts (except single-host dev/preview).
  if (isInternalSitesPath(pathname) && !singleHost) {
    return notFoundResponse();
  }

  // 3. Enforce strict hostname separation in multi-host production deployments (F5).
  if (!singleHost) {
    if (route.kind === "admin" && !isAdminHostPathAllowed(pathname)) {
      return notFoundResponse();
    }
    if (route.kind !== "admin" && isAdminPath(pathname)) {
      return notFoundResponse();
    }
  }

  requestHeaders.set("x-bizstorerify-host-kind", route.kind);

  // 4. Refresh Supabase Auth session & obtain server-verified user.
  const { response, user } = await refreshSupabaseSession(request, requestHeaders);

  const isServerAction = request.method === "POST" && request.headers.has("next-action");

  // 5. Enforce authentication on protected merchant routes.
  // Never issue an HTML 307 redirect for a Server Action POST — actions enforce
  // auth server-side and must return a valid RSC/x-action-redirect response.
  const isDashboardRoute = PROTECTED_DASHBOARD_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (isDashboardRoute && !user && !isServerAction) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = `?next=${encodeURIComponent(`${pathname}${search}`)}`;
    return redirectWithCookies(loginUrl, response);
  }

  // 6. Enforce authentication on admin routes (role + MFA aal2 verified server-side).
  if (isAdminPath(pathname) && !user && !isServerAction) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = `?next=${encodeURIComponent(`${pathname}${search}`)}`;
    return redirectWithCookies(loginUrl, response);
  }

  // 7. Redirect signed-in users away from auth entry pages.
  const isAuthEntry = AUTH_ENTRY_PATHS.some((p) => pathname === p);
  if (isAuthEntry && user && !isServerAction) {
    const targetUrl = request.nextUrl.clone();
    targetUrl.pathname = route.kind === "admin" ? "/admin" : "/dashboard";
    targetUrl.search = "";
    return redirectWithCookies(targetUrl, response);
  }

  // 8. On dedicated admin subdomain root, send directly to /admin.
  if (route.kind === "admin" && pathname === "/") {
    const adminUrl = request.nextUrl.clone();
    adminUrl.pathname = "/admin";
    return redirectWithCookies(adminUrl, response);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico)$).*)",
  ],
};
