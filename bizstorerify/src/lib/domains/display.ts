import type { EmailProviderDetection } from "@/lib/domains/interfaces";
import type { DnsRecordSnapshot } from "@/lib/domains/interfaces";
import { normalizeHostname } from "@/lib/security/headers";
import type { DomainStatus } from "@/types/database";
import type {
  DnsProviderGuide,
  DnsProviderGuideId,
  MerchantDomainDisplayStatus,
  SslStatus,
} from "@/types/domains";

const MULTI_PART_SUFFIXES = new Set<string>([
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

function extractApexBrowserSafe(hostname: string): string {
  const labels = hostname.split(".").filter(Boolean);
  if (labels.length <= 2) return hostname;
  const lastTwo = labels.slice(-2).join(".");
  if (MULTI_PART_SUFFIXES.has(lastTwo) && labels.length >= 3) {
    return labels.slice(-3).join(".");
  }
  return lastTwo;
}

export function getDisplayStatusMeta(status: MerchantDomainDisplayStatus): {
  label: string;
  badgeClass: string;
} {
  switch (status) {
    case "connected":
      return {
        label: "Connected",
        badgeClass: "bg-[#E3EFE8] text-[#13382C]",
      };
    case "ssl_provisioning":
      return {
        label: "SSL provisioning",
        badgeClass: "bg-sky-50 text-sky-800 border border-sky-200",
      };
    case "verifying":
      return {
        label: "Verifying",
        badgeClass: "bg-sky-50 text-sky-800 border border-sky-200",
      };
    case "dns_configuration_required":
      return {
        label: "DNS configuration required",
        badgeClass: "bg-amber-50 text-amber-800 border border-amber-200",
      };
    case "pending_verification":
      return {
        label: "Pending verification",
        badgeClass: "bg-amber-50 text-amber-800 border border-amber-200",
      };
    case "failed":
      return {
        label: "Failed",
        badgeClass: "bg-rose-50 text-rose-800 border border-rose-200",
      };
    case "disconnected":
      return {
        label: "Disconnected",
        badgeClass: "bg-slate-100 text-slate-600 border border-slate-200",
      };
    case "not_connected":
    default:
      return {
        label: "Not connected",
        badgeClass: "bg-slate-100 text-slate-600 border border-slate-200",
      };
  }
}

export function getSslStatusMeta(status: SslStatus): {
  label: string;
  textClass: string;
} {
  switch (status) {
    case "active":
      return { label: "SSL active", textClass: "text-emerald-700" };
    case "pending":
      return { label: "SSL provisioning", textClass: "text-sky-700" };
    case "failed":
      return { label: "SSL failed", textClass: "text-rose-700" };
    case "none":
    default:
      return { label: "SSL not issued yet", textClass: "text-slate-500" };
  }
}

export function formatEmailProviderName(
  provider: EmailProviderDetection["provider"] | null | undefined,
): string {
  switch (provider) {
    case "google_workspace":
      return "Google Workspace";
    case "microsoft_365":
      return "Microsoft 365";
    case "zoho_mail":
      return "Zoho Mail";
    case "custom_mx":
      return "Custom MX provider";
    case "none":
      return "No existing email records detected";
    default:
      return "Not scanned yet";
  }
}

export function buildClientDnsGuides(params: {
  hostname: string;
  isRootDomain: boolean;
  verificationToken: string;
  verificationTxtHost: string | null;
  targetIp: string;
  cnameTarget: string;
}): DnsProviderGuide[] {
  const rootDomain = extractApexBrowserSafe(params.hostname);
  const subLabel = params.isRootDomain
    ? null
    : params.hostname.slice(0, -(rootDomain.length + 1));
  const txtHost =
    params.verificationTxtHost ||
    (subLabel ? `_bizstorerify-verify.${subLabel}` : "_bizstorerify-verify");
  const routingType: "A" | "CNAME" = params.isRootDomain ? "A" : "CNAME";
  const routingHost = params.isRootDomain ? "@" : subLabel || "www";
  const routingValue = params.isRootDomain ? params.targetIp : params.cnameTarget;

  const baseWarning =
    "Keep all existing MX, SPF (TXT v=spf1), DKIM (_domainkey), and DMARC (_dmarc) records unchanged. Do NOT replace your nameservers.";

  const providers: Array<{
    id: DnsProviderGuideId;
    label: string;
    summary: string;
    routingHostLabel: string;
    proxyNote?: string;
    warning: string;
    steps: string[];
  }> = [
    {
      id: "cloudflare",
      label: "Cloudflare",
      summary: "Keep Proxy status on DNS only (grey cloud) while verifying and issuing SSL.",
      routingHostLabel: routingHost,
      proxyNote: "Proxy status: DNS only (grey cloud) — do not enable orange-cloud proxy during setup.",
      warning: `${baseWarning} Confirm MX records remain unproxied in Cloudflare DNS.`,
      steps: [
        `Sign in to Cloudflare and open ${rootDomain}.`,
        "Go to DNS → Records.",
        `Add a TXT record with Name "${txtHost}" and Content set to your verification token.`,
        `Add or edit only the web ${routingType} record (${routingHost} → ${routingValue}) with Proxy status set to DNS only.`,
        "Wait 2–10 minutes for propagation, then click Verify DNS.",
      ],
    },
    {
      id: "godaddy",
      label: "GoDaddy",
      summary: "GoDaddy uses @ for root records and relative host names without your domain suffix.",
      routingHostLabel: routingHost,
      warning: `${baseWarning} Disable web forwarding on the root domain without removing Microsoft 365 / Google MX records.`,
      steps: [
        `Sign in to GoDaddy Portfolio → ${rootDomain} → DNS Records.`,
        `Click Add New Record → Type: TXT, Name: ${txtHost}, Value: your Bizstorerify token.`,
        `Add or update only the ${routingType} record with Name "${routingHost}" and Value "${routingValue}".`,
        "Leave MX, SPF, autodiscover, and _domainkey records untouched.",
        "Save and click Verify DNS after 10–30 minutes.",
      ],
    },
    {
      id: "namecheap",
      label: "Namecheap",
      summary: "Use relative Host values inside Advanced DNS and keep Mail Settings unchanged.",
      routingHostLabel: routingHost,
      warning: `${baseWarning} Do not change the Mail Settings dropdown in Namecheap.`,
      steps: [
        `Log in to Namecheap → Domain List → Manage (${rootDomain}) → Advanced DNS.`,
        `Add a TXT Record with Host "${txtHost}" and Value set to your verification token.`,
        `Add or edit only the ${routingType} Record (${routingHost} → ${routingValue}).`,
        "Confirm Mail Settings remains on your existing email provider.",
        "Click Verify DNS once DNS propagates.",
      ],
    },
    {
      id: "hostinger",
      label: "Hostinger",
      summary: "Edit DNS records inside hPanel DNS Zone Editor using @ for root or the subdomain label.",
      routingHostLabel: routingHost,
      warning: `${baseWarning} Keep all Hostinger or external email records intact.`,
      steps: [
        `Open Hostinger hPanel → Domains → ${rootDomain} → DNS / Nameservers.`,
        `Add a TXT record with Name "${txtHost}" and TXT value set to your Bizstorerify token.`,
        `Replace only any existing parking ${routingType} record for "${routingHost}" with "${routingValue}".`,
        "Do not remove MX, SPF, DKIM, or DMARC entries.",
        "Wait 5–30 minutes and click Verify DNS.",
      ],
    },
    {
      id: "standard",
      label: "Other / Standard DNS",
      summary: "Standard instructions for any registrar or custom DNS provider.",
      routingHostLabel: params.isRootDomain ? "@ (or blank / root domain)" : subLabel || "www",
      warning: baseWarning,
      steps: [
        `Open the DNS zone editor for ${rootDomain}.`,
        `Add a TXT record for "${txtHost}" (or "${txtHost}.${rootDomain}" if your DNS provider requires FQDN) containing your verification token.`,
        `Add or update ONLY the web ${routingType} record pointing to "${routingValue}".`,
        "Verify MX, SPF, DKIM, and DMARC records remain unchanged.",
        "Allow 5–60 minutes (up to 48 hours globally) for propagation, then click Verify DNS.",
      ],
    },
  ];

  return providers.map((p) => ({
    id: p.id,
    label: p.label,
    summary: p.summary,
    emailWarning: p.warning,
    steps: p.steps,
    records: [
      {
        provider: p.id,
        providerLabel: p.label,
        recordType: "TXT",
        hostLabel: txtHost,
        value: params.verificationToken,
        ttl: "300 (or Auto)",
        purpose: "Proves domain ownership (required)",
      },
      {
        provider: p.id,
        providerLabel: p.label,
        recordType: routingType,
        hostLabel: p.routingHostLabel,
        value: routingValue,
        ttl: "300 (or Auto)",
        purpose: params.isRootDomain
          ? "Routes root domain traffic to Bizstorerify"
          : "Routes subdomain traffic to Bizstorerify",
        proxyNote: p.proxyNote,
      },
    ],
  }));
}

export function formatRecordSummary(record: DnsRecordSnapshot): string {
  const priority = typeof record.priority === "number" ? ` (priority ${record.priority})` : "";
  return `${record.type} ${record.name} → ${record.value}${priority}`;
}

export function isDomainEligibleForPrimary(status: DomainStatus): boolean {
  return status === "active";
}

const SAFE_REDIRECT_LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/**
 * Validates that a hostname is safe to construct an HTTPS canonical redirect URL
 * (prevents open redirects, header injection, and protocol smuggling).
 * Safe for Edge middleware and browser bundles (zero Node.js built-ins).
 */
export function isSafeRedirectHostname(rawHost: string | null | undefined): boolean {
  const clean = normalizeHostname(rawHost);
  if (!clean || clean.length > 253) return false;
  if (clean.includes("/") || clean.includes("\\") || clean.includes("@") || clean.includes(",")) {
    return false;
  }
  if (clean.includes("..")) return false;
  const labels = clean.split(".");
  if (labels.length < 2) return false;
  return labels.every((l) => SAFE_REDIRECT_LABEL_REGEX.test(l));
}

/**
 * Computes a safe canonical redirect destination when a visitor opens a
 * secondary verified hostname (e.g. free subdomain or non-primary alias)
 * while the store has a different verified primary hostname.
 * Returns null if no redirect should occur (including loop prevention).
 */
export function getPrimaryDomainRedirectUrl(params: {
  incomingHost: string | null | undefined;
  canonicalHostname: string | null | undefined;
  pathname: string;
  search: string;
  isPreview: boolean;
  isApiRoute: boolean;
}): string | null {
  if (params.isPreview || params.isApiRoute) return null;

  const incoming = normalizeHostname(params.incomingHost);
  const canonical = normalizeHostname(params.canonicalHostname);

  if (!incoming || !canonical) return null;
  if (incoming === canonical) return null;
  if (!isSafeRedirectHostname(canonical)) return null;

  const safePath =
    params.pathname.startsWith("/") && !params.pathname.startsWith("//")
      ? params.pathname
      : "/";
  const safeSearch = params.search && params.search.startsWith("?") ? params.search : "";

  return `https://${canonical}${safePath}${safeSearch}`;
}
