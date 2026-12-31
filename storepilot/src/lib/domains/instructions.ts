import type { DnsRecordSnapshot } from "@/lib/domains/interfaces";
import {
  DEFAULT_DOMAIN_CNAME_TARGET,
  DEFAULT_DOMAIN_TARGET_IP,
  VERIFICATION_TXT_PREFIX,
  extractRootDomain,
} from "@/lib/domains/validation";
import type { DnsProviderGuide, DnsProviderGuideId } from "@/types/domains";

export interface BuildDnsGuidesInput {
  hostname: string;
  isRootDomain: boolean;
  verificationToken: string;
  verificationTxtHost?: string | null;
  targetIp?: string;
  cnameTarget?: string;
}

export function buildRequiredDnsRecords(input: BuildDnsGuidesInput): DnsRecordSnapshot[] {
  const rootDomain = extractRootDomain(input.hostname);
  const subLabel = input.isRootDomain
    ? null
    : input.hostname.slice(0, -(rootDomain.length + 1));
  const txtHost =
    input.verificationTxtHost ||
    (subLabel ? `${VERIFICATION_TXT_PREFIX}.${subLabel}` : VERIFICATION_TXT_PREFIX);
  const targetIp = input.targetIp || DEFAULT_DOMAIN_TARGET_IP;
  const cnameTarget = input.cnameTarget || DEFAULT_DOMAIN_CNAME_TARGET;

  const records: DnsRecordSnapshot[] = [
    {
      type: "TXT",
      name: txtHost,
      value: input.verificationToken,
      ttl: 300,
    },
  ];

  if (input.isRootDomain) {
    records.push({
      type: "A",
      name: "@",
      value: targetIp,
      ttl: 300,
    });
  } else {
    records.push({
      type: "CNAME",
      name: subLabel || "www",
      value: cnameTarget,
      ttl: 300,
    });
  }

  return records;
}

/**
 * Generates provider-specific DNS setup instructions for Cloudflare, GoDaddy,
 * Namecheap, Hostinger, and standard DNS hosts without assuming identical UIs.
 */
export function buildDnsProviderGuides(input: BuildDnsGuidesInput): DnsProviderGuide[] {
  const rootDomain = extractRootDomain(input.hostname);
  const subLabel = input.isRootDomain
    ? null
    : input.hostname.slice(0, -(rootDomain.length + 1));
  const txtHost =
    input.verificationTxtHost ||
    (subLabel ? `${VERIFICATION_TXT_PREFIX}.${subLabel}` : VERIFICATION_TXT_PREFIX);
  const targetIp = input.targetIp || DEFAULT_DOMAIN_TARGET_IP;
  const cnameTarget = input.cnameTarget || DEFAULT_DOMAIN_CNAME_TARGET;
  const routingType = input.isRootDomain ? "A" : "CNAME";
  const routingHost = input.isRootDomain ? "@" : subLabel || "www";
  const routingValue = input.isRootDomain ? targetIp : cnameTarget;

  const emailWarning =
    "Important: Keep all existing MX, SPF (TXT v=spf1), DKIM (_domainkey), and DMARC (_dmarc) records unchanged. Do NOT switch your nameservers away from your email host.";

  const providerMeta: Array<{
    id: DnsProviderGuideId;
    label: string;
    summary: string;
    steps: string[];
    routingHostOverride: string;
    proxyNote?: string;
    extraEmailWarning?: string;
  }> = [
    {
      id: "cloudflare",
      label: "Cloudflare",
      summary:
        "Use DNS only (grey cloud) for the Bizstorerify routing record while verification and SSL provisioning complete.",
      routingHostOverride: input.isRootDomain ? "@" : subLabel || "www",
      proxyNote: "Proxy status: DNS only (grey cloud) — do NOT enable orange-cloud proxy during setup.",
      extraEmailWarning:
        "In Cloudflare DNS, confirm all MX records remain unproxied and keep TXT SPF/DKIM/DMARC records untouched.",
      steps: [
        `Sign in to Cloudflare and select ${rootDomain}.`,
        "Open DNS -> Records from the left sidebar.",
        `Click Add record, choose TXT, set Name to ${txtHost}, paste the exact verification token into Content, and click Save.`,
        `Add or edit only the web ${routingType} record (${routingHost} -> ${routingValue}) with Proxy status set to DNS only (grey cloud).`,
        "Wait 2–10 minutes for propagation, then click Verify DNS in Bizstorerify.",
      ],
    },
    {
      id: "godaddy",
      label: "GoDaddy",
      summary:
        "GoDaddy uses @ for the root domain and expects relative host names without repeating your domain.",
      routingHostOverride: input.isRootDomain ? "@" : subLabel || "www",
      extraEmailWarning:
        "If GoDaddy shows forwarding enabled on your root domain, remove forwarding ONLY for web traffic while keeping your Microsoft 365 / Google Workspace MX records.",
      steps: [
        `Sign in to GoDaddy Portfolio, select ${rootDomain}, and open DNS Records.`,
        `Click Add New Record -> Type: TXT, Name: ${txtHost}, Value: paste your Bizstorerify verification token, TTL: 1/2 Hour or Default.`,
        `Add (or update the single existing) ${routingType} record with Name: ${routingHost} and Value: ${routingValue}.`,
        "Do NOT touch MX, TXT SPF, CNAME autodiscover, or _domainkey records.",
        "Save your changes and click Verify DNS after 10–30 minutes.",
      ],
    },
    {
      id: "namecheap",
      label: "Namecheap",
      summary:
        "Enter relative Host values in Namecheap Advanced DNS — do not append the root domain name.",
      routingHostOverride: input.isRootDomain ? "@" : subLabel || "www",
      extraEmailWarning:
        "Do not change the Mail Settings dropdown in Namecheap (keep your Custom MX, Google Workspace, or Private Email setting).",
      steps: [
        `Log in to Namecheap -> Domain List -> Manage next to ${rootDomain}.`,
        "Switch to the Advanced DNS tab.",
        `Under Host Records, add a TXT Record with Host: ${txtHost}, Value: your verification token, TTL: Automatic.`,
        `Add or update ONLY the ${routingType} Record with Host: ${routingHost} and Value: ${routingValue}.`,
        "Check Mail Settings remains unchanged, then click Verify DNS once propagated.",
      ],
    },
    {
      id: "hostinger",
      label: "Hostinger",
      summary:
        "Manage records inside hPanel DNS Zone Editor using @ for root or the subdomain label.",
      routingHostOverride: input.isRootDomain ? "@" : subLabel || "www",
      extraEmailWarning:
        "Leave all MX, TXT SPF, _dmarc, and _domainkey records untouched in the Hostinger DNS Zone.",
      steps: [
        `Open Hostinger hPanel -> Domains -> ${rootDomain} -> DNS / Nameservers.`,
        `In Manage DNS records, add Type: TXT, Name: ${txtHost}, TXT value: your Bizstorerify verification token.`,
        `If an older parking ${routingType} record exists for ${routingHost}, edit it to ${routingValue}; otherwise add a new ${routingType} record.`,
        "Leave all email records unchanged.",
        "Click Verify DNS after propagation (usually 5–30 minutes).",
      ],
    },
    {
      id: "standard",
      label: "Other / Standard DNS",
      summary:
        "Standard RFC-compliant DNS instructions suitable for any registrar or managed DNS provider.",
      routingHostOverride: input.isRootDomain ? "@ (or blank / root domain)" : subLabel || "www",
      steps: [
        `Open the DNS zone editor at your domain registrar or DNS provider for ${rootDomain}.`,
        `Create a TXT record for host ${txtHost} (or full name ${txtHost}.${rootDomain} if your provider requires FQDN) with your Bizstorerify token.`,
        `Create or update ONLY the web ${routingType} record (${routingHost} -> ${routingValue}).`,
        "Verify you have NOT removed or modified any MX, SPF, DKIM, or DMARC records.",
        "Wait for DNS propagation (typically 5–60 minutes, up to 48 hours globally), then click Verify DNS.",
      ],
    },
  ];

  return providerMeta.map((p) => ({
    id: p.id,
    label: p.label,
    summary: p.summary,
    emailWarning: p.extraEmailWarning ? `${emailWarning} ${p.extraEmailWarning}` : emailWarning,
    steps: p.steps,
    records: [
      {
        provider: p.id,
        providerLabel: p.label,
        recordType: "TXT",
        hostLabel: txtHost,
        value: input.verificationToken,
        ttl: "300 (or Auto)",
        purpose: "Domain ownership verification (required before connecting)",
      },
      {
        provider: p.id,
        providerLabel: p.label,
        recordType: routingType,
        hostLabel: p.routingHostOverride,
        value: routingValue,
        ttl: "300 (or Auto)",
        purpose: input.isRootDomain
          ? "Routes root domain web traffic to Bizstorerify"
          : "Routes subdomain web traffic to Bizstorerify",
        proxyNote: p.proxyNote,
      },
    ],
  }));
}
