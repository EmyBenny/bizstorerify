import crypto from "node:crypto";
import { normalizeHostname } from "@/lib/security/headers";
import type { DomainStatus } from "@/types/database";
import type { MerchantDomainDisplayStatus, SslStatus } from "@/types/domains";

export const DEFAULT_DOMAIN_TARGET_IP = "76.76.21.21";
export const DEFAULT_DOMAIN_CNAME_TARGET = "cname.vercel-dns.com";
export const VERIFICATION_TXT_PREFIX = "_bizstorerify-verify";
export const VERIFICATION_TOKEN_PREFIX = "bizstorerify-verify=";

const IPV4_REGEX = /^(?:\d{1,3}\.){3}\d{1,3}$/;
const IPV6_REGEX = /^[0-9a-f:]+$/i;
const DOMAIN_LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const TLD_REGEX = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/;

const MULTI_PART_PUBLIC_SUFFIXES = new Set<string>([
  "co.uk",
  "org.uk",
  "ac.uk",
  "gov.uk",
  "com.ng",
  "org.ng",
  "gov.ng",
  "edu.ng",
  "net.ng",
  "com.au",
  "net.au",
  "org.au",
  "co.za",
  "org.za",
  "com.gh",
  "co.ke",
  "com.br",
  "co.in",
  "co.jp",
]);

const BLOCKED_EXACT_HOSTNAMES = new Set<string>([
  "localhost",
  "localhost.localdomain",
  "example.com",
  "example.org",
  "example.net",
  "invalid",
  "local",
  "bizstorerify.com",
  "bizstorerify.app",
  "vercel.app",
  "supabase.co",
]);

export interface ParsedCustomDomain {
  hostname: string;
  rootDomain: string;
  isRootDomain: boolean;
  isWwwSubdomain: boolean;
  subLabel: string | null;
  verificationTxtHost: string;
  verificationTxtFqdn: string;
}

export type DomainValidationResult =
  | { ok: true; value: ParsedCustomDomain }
  | { ok: false; error: string };

/**
 * Computes the registrable apex/root domain for common single-part and
 * multi-part public suffixes (e.g., shop.co.uk -> shop.co.uk, www.shop.com.ng -> shop.com.ng).
 */
export function extractRootDomain(hostname: string): string {
  const labels = hostname.split(".").filter(Boolean);
  if (labels.length <= 2) return hostname;

  const lastTwo = labels.slice(-2).join(".");
  if (MULTI_PART_PUBLIC_SUFFIXES.has(lastTwo) && labels.length >= 3) {
    return labels.slice(-3).join(".");
  }

  return lastTwo;
}

/**
 * Validates and normalizes a merchant-supplied custom domain.
 * Strictly blocks schemes, paths, ports, wildcards, IP addresses, localhost,
 * reserved Bizstorerify domains, and malformed DNS labels.
 */
export function validateCustomDomainInput(
  rawInput: string,
  platformRootDomain = "bizstorerify.com",
): DomainValidationResult {
  if (typeof rawInput !== "string") {
    return { ok: false, error: "Enter a valid domain name." };
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: "Domain name is required." };
  }

  if (/\s/.test(trimmed)) {
    return { ok: false, error: "Domain names cannot contain spaces." };
  }

  if (trimmed.includes("://") || trimmed.includes("/") || trimmed.includes("?") || trimmed.includes("#")) {
    return {
      ok: false,
      error: "Enter only the domain name (for example, yourstore.com or www.yourstore.com) without https:// or paths.",
    };
  }

  if (trimmed.includes("*")) {
    return { ok: false, error: "Wildcard domains are not supported." };
  }

  if (trimmed.includes("@")) {
    return { ok: false, error: "Enter a domain name, not an email address." };
  }

  if (/:\d+$/.test(trimmed)) {
    return { ok: false, error: "Do not include a port number in the domain name." };
  }

  const hostname = normalizeHostname(trimmed);
  if (!hostname || hostname.length > 253) {
    return { ok: false, error: "Domain name must be between 4 and 253 characters." };
  }

  if (hostname.includes("..")) {
    return { ok: false, error: "Domain name cannot contain consecutive dots." };
  }

  if (IPV4_REGEX.test(hostname) || (hostname.includes(":") && IPV6_REGEX.test(hostname))) {
    return { ok: false, error: "IP addresses cannot be connected as custom domains." };
  }

  const labels = hostname.split(".");
  if (labels.length < 2) {
    return { ok: false, error: "Include a domain extension such as .com, .ng, or .co.uk." };
  }

  for (const label of labels) {
    if (!DOMAIN_LABEL_REGEX.test(label)) {
      return {
        ok: false,
        error: "Each part of the domain may only contain letters, numbers, and hyphens (not starting or ending with a hyphen).",
      };
    }
  }

  const tld = labels[labels.length - 1] ?? "";
  if (!TLD_REGEX.test(tld)) {
    return { ok: false, error: "Enter a valid top-level domain extension." };
  }

  const normalizedPlatformRoot = normalizeHostname(platformRootDomain);
  if (
    BLOCKED_EXACT_HOSTNAMES.has(hostname) ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".bizstorerify.com") ||
    hostname.endsWith(".bizstorerify.app") ||
    hostname.endsWith(".vercel.app") ||
    hostname.endsWith(".supabase.co") ||
    (normalizedPlatformRoot &&
      normalizedPlatformRoot !== "localhost" &&
      (hostname === normalizedPlatformRoot || hostname.endsWith(`.${normalizedPlatformRoot}`)))
  ) {
    return {
      ok: false,
      error: "Bizstorerify platform domains and reserved hosts cannot be added as custom domains.",
    };
  }

  const rootDomain = extractRootDomain(hostname);
  const isRootDomain = hostname === rootDomain;
  const subLabel = isRootDomain ? null : hostname.slice(0, -(rootDomain.length + 1));

  // Allow root domains and single-level subdomains (including www.)
  if (subLabel && subLabel.includes(".")) {
    return {
      ok: false,
      error: "Only root domains (e.g. yourstore.com) and single-level subdomains (e.g. www.yourstore.com or shop.yourstore.com) are supported.",
    };
  }

  const verificationTxtHost = subLabel
    ? `${VERIFICATION_TXT_PREFIX}.${subLabel}`
    : VERIFICATION_TXT_PREFIX;
  const verificationTxtFqdn = `${verificationTxtHost}.${rootDomain}`;

  return {
    ok: true,
    value: {
      hostname,
      rootDomain,
      isRootDomain,
      isWwwSubdomain: subLabel === "www",
      subLabel,
      verificationTxtHost,
      verificationTxtFqdn,
    },
  };
}

/**
 * Generates a unique, cryptographically random ownership verification token.
 */
export function generateVerificationToken(): string {
  return `${VERIFICATION_TOKEN_PREFIX}${crypto.randomBytes(24).toString("base64url")}`;
}

/**
 * Constant-time token comparison against a normalized TXT record value.
 */
export function matchesVerificationToken(
  candidateTxtValue: string,
  expectedToken: string,
): boolean {
  const cleanCandidate = candidateTxtValue.trim();
  const cleanExpected = expectedToken.trim();
  if (!cleanCandidate || !cleanExpected) return false;

  const bufA = Buffer.from(cleanCandidate, "utf8");
  const bufB = Buffer.from(cleanExpected, "utf8");
  if (bufA.length !== bufB.length) return false;

  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Maps persisted database domain_status + ssl_status onto the 8 merchant-facing
 * Phase 7 UI lifecycle states.
 */
export function toMerchantDomainDisplayStatus(
  status: DomainStatus,
  sslStatus: SslStatus,
): MerchantDomainDisplayStatus {
  switch (status) {
    case "active":
      return sslStatus === "pending" ? "ssl_provisioning" : "connected";
    case "ssl_provisioning":
      return "ssl_provisioning";
    case "verifying":
      return "verifying";
    case "dns_verified":
      return "dns_configuration_required";
    case "pending_dns":
      return "pending_verification";
    case "draft":
      return "not_connected";
    case "disconnected":
    case "released":
    case "suspended":
      return "disconnected";
    case "misconfigured":
    case "failed":
    case "expired":
      return "failed";
    default:
      return "pending_verification";
  }
}

export function getDisplayStatusMeta(status: MerchantDomainDisplayStatus): {
  label: string;
  tone: "emerald" | "amber" | "sky" | "rose" | "slate";
} {
  switch (status) {
    case "connected":
      return { label: "Connected", tone: "emerald" };
    case "ssl_provisioning":
      return { label: "SSL provisioning", tone: "sky" };
    case "verifying":
      return { label: "Verifying", tone: "sky" };
    case "dns_configuration_required":
      return { label: "DNS configuration required", tone: "amber" };
    case "pending_verification":
      return { label: "Pending verification", tone: "amber" };
    case "not_connected":
      return { label: "Not connected", tone: "slate" };
    case "failed":
      return { label: "Failed", tone: "rose" };
    case "disconnected":
      return { label: "Disconnected", tone: "slate" };
  }
}

export function getDomainTargetIp(): string {
  const configured = process.env.BIZSTORERIFY_DOMAIN_TARGET_IP?.trim();
  if (configured && IPV4_REGEX.test(configured)) {
    return configured;
  }
  return DEFAULT_DOMAIN_TARGET_IP;
}

export function getDomainCnameTarget(): string {
  const configured = process.env.BIZSTORERIFY_DOMAIN_CNAME_TARGET?.trim();
  if (configured) {
    const clean = normalizeHostname(configured);
    if (clean && clean.includes(".") && !clean.includes("/")) {
      return clean;
    }
  }
  return DEFAULT_DOMAIN_CNAME_TARGET;
}

export {
  getPrimaryDomainRedirectUrl,
  isSafeRedirectHostname,
} from "@/lib/domains/display";
