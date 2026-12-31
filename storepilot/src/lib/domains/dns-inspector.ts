import "server-only";
import dns from "node:dns/promises";
import type {
  DnsInspectorProvider,
  DnsRecordSnapshot,
  EmailProviderDetection,
} from "@/lib/domains/interfaces";
import {
  extractRootDomain,
  getDomainCnameTarget,
  getDomainTargetIp,
  matchesVerificationToken,
} from "@/lib/domains/validation";
import type { EmailDnsProtectionSnapshot } from "@/types/domains";

const COMMON_DKIM_SELECTORS = [
  "google",
  "selector1",
  "selector2",
  "zmail",
  "default",
  "k1",
  "s1",
  "mail",
] as const;

const TRANSIENT_DNS_CODES = new Set(["ETIMEOUT", "EAI_AGAIN", "ESERVFAIL", "EREFUSED", "ECONNREFUSED"]);
const NOT_FOUND_DNS_CODES = new Set(["ENOTFOUND", "ENODATA", "NXDOMAIN"]);

function getDnsErrorCode(err: unknown): string {
  if (err && typeof err === "object" && "code" in err) {
    return String((err as { code?: unknown }).code ?? "");
  }
  return "";
}

function classifyDnsFailure(err: unknown): { transient: boolean; message: string } {
  const code = getDnsErrorCode(err);
  if (NOT_FOUND_DNS_CODES.has(code)) {
    return {
      transient: false,
      message: "DNS record was not found yet. Changes can take up to 24–48 hours to propagate.",
    };
  }
  if (TRANSIENT_DNS_CODES.has(code)) {
    return {
      transient: true,
      message: "DNS lookup timed out or returned a temporary server error. Please retry in a few minutes.",
    };
  }
  return {
    transient: true,
    message: "Unable to complete DNS lookup right now. Please try again shortly.",
  };
}

/**
 * Pure email provider classifier from MX record values.
 * Never mutates or deletes any record.
 */
export function detectEmailProviderFromRecords(
  records: DnsRecordSnapshot[],
): EmailProviderDetection {
  const mxRecords = records.filter((r) => r.type === "MX");
  const spfRecords = records.filter(
    (r) => r.type === "TXT" && r.value.toLowerCase().includes("v=spf1"),
  );
  const dmarcRecords = records.filter(
    (r) => r.type === "TXT" && r.value.toLowerCase().includes("v=dmarc1"),
  );
  const dkimRecords = records.filter(
    (r) =>
      r.type === "TXT" &&
      (r.name.toLowerCase().includes("._domainkey") || r.value.toLowerCase().includes("v=dkim1")),
  );

  const protectedRecords = [...mxRecords, ...spfRecords, ...dkimRecords, ...dmarcRecords];
  if (mxRecords.length === 0) {
    return { provider: "none", protectedRecords };
  }

  const joined = mxRecords.map((m) => m.value.toLowerCase()).join(" ");
  if (
    joined.includes("aspmx.l.google.com") ||
    joined.includes(".google.com") ||
    joined.includes("googlemail.com")
  ) {
    return { provider: "google_workspace", protectedRecords };
  }

  if (joined.includes("protection.outlook.com") || joined.includes("mail.eo.outlook.com")) {
    return { provider: "microsoft_365", protectedRecords };
  }

  if (joined.includes("zoho.com") || joined.includes("zoho.eu") || joined.includes("zoho.in")) {
    return { provider: "zoho_mail", protectedRecords };
  }

  return { provider: "custom_mx", protectedRecords };
}

export class NodeDnsInspector implements DnsInspectorProvider {
  async lookupRecords(
    hostname: string,
    types: Array<DnsRecordSnapshot["type"]>,
  ): Promise<DnsRecordSnapshot[]> {
    const out: DnsRecordSnapshot[] = [];

    for (const type of types) {
      try {
        if (type === "A") {
          const ips = await dns.resolve4(hostname);
          for (const ip of ips) out.push({ type: "A", name: hostname, value: ip });
        } else if (type === "AAAA") {
          const ips = await dns.resolve6(hostname);
          for (const ip of ips) out.push({ type: "AAAA", name: hostname, value: ip });
        } else if (type === "CNAME") {
          const targets = await dns.resolveCname(hostname);
          for (const target of targets) {
            out.push({ type: "CNAME", name: hostname, value: target.replace(/\.$/, "").toLowerCase() });
          }
        } else if (type === "MX") {
          const mxs = await dns.resolveMx(hostname);
          for (const mx of mxs) {
            out.push({
              type: "MX",
              name: hostname,
              value: mx.exchange.replace(/\.$/, "").toLowerCase(),
              priority: mx.priority,
            });
          }
        } else if (type === "TXT") {
          const txts = await dns.resolveTxt(hostname);
          for (const chunks of txts) {
            out.push({ type: "TXT", name: hostname, value: chunks.join("") });
          }
        } else if (type === "NS") {
          const nss = await dns.resolveNs(hostname);
          for (const ns of nss) out.push({ type: "NS", name: hostname, value: ns.replace(/\.$/, "").toLowerCase() });
        }
      } catch {
        // Individual record type absence is normal; callers interpret empty lists explicitly.
      }
    }

    return out;
  }

  detectEmailProvider(records: DnsRecordSnapshot[]): EmailProviderDetection {
    return detectEmailProviderFromRecords(records);
  }
}

export interface OwnershipVerificationResult {
  verified: boolean;
  transientError: boolean;
  observedValues: string[];
  message: string;
}

export async function verifyOwnershipTxtRecord(
  verificationTxtFqdn: string,
  expectedToken: string,
): Promise<OwnershipVerificationResult> {
  try {
    const chunksList = await dns.resolveTxt(verificationTxtFqdn);
    const values = chunksList.map((chunks) => chunks.join("").trim()).filter(Boolean);
    const matched = values.some((val) => matchesVerificationToken(val, expectedToken));

    if (matched) {
      return {
        verified: true,
        transientError: false,
        observedValues: values,
        message: "Domain ownership TXT record verified.",
      };
    }

    return {
      verified: false,
      transientError: false,
      observedValues: values,
      message:
        values.length > 0
          ? "A TXT record was found, but its value does not match your Bizstorerify verification token yet. Wait for DNS propagation and try again."
          : "Verification TXT record not found yet. Add the TXT record and allow time for DNS propagation.",
    };
  } catch (err) {
    const info = classifyDnsFailure(err);
    return {
      verified: false,
      transientError: info.transient,
      observedValues: [],
      message: info.message,
    };
  }
}

export interface RoutingCheckResult {
  configured: boolean;
  transientError: boolean;
  observedRecords: DnsRecordSnapshot[];
  message: string;
}

export async function verifyRoutingDnsRecords(
  hostname: string,
  isRootDomain: boolean,
): Promise<RoutingCheckResult> {
  const targetIp = getDomainTargetIp();
  const cnameTarget = getDomainCnameTarget();
  const observed: DnsRecordSnapshot[] = [];

  try {
    if (isRootDomain) {
      const ips = await dns.resolve4(hostname);
      for (const ip of ips) observed.push({ type: "A", name: hostname, value: ip });
      if (ips.includes(targetIp)) {
        return {
          configured: true,
          transientError: false,
          observedRecords: observed,
          message: `Root A record correctly points to ${targetIp}.`,
        };
      }
      return {
        configured: false,
        transientError: false,
        observedRecords: observed,
        message:
          ips.length > 0
            ? `Current A record points to ${ips.join(", ")}. Update it to ${targetIp} (or keep your email MX/TXT records untouched).`
            : `No A record found yet. Point @ to ${targetIp}.`,
      };
    }

    // Subdomain (e.g. www.example.com) — prefer CNAME, also accept direct A to target IP (flattened CNAME / Cloudflare proxy-free)
    try {
      const cnames = await dns.resolveCname(hostname);
      for (const target of cnames) {
        const clean = target.replace(/\.$/, "").toLowerCase();
        observed.push({ type: "CNAME", name: hostname, value: clean });
      }
      if (observed.some((r) => r.value === cnameTarget || r.value.endsWith(".vercel-dns.com"))) {
        return {
          configured: true,
          transientError: false,
          observedRecords: observed,
          message: `CNAME record correctly points to ${cnameTarget}.`,
        };
      }
    } catch {
      // Fall through to check flattened A records (common on Cloudflare CNAME flattening)
    }

    const ips = await dns.resolve4(hostname);
    for (const ip of ips) observed.push({ type: "A", name: hostname, value: ip });
    if (ips.includes(targetIp)) {
      return {
        configured: true,
        transientError: false,
        observedRecords: observed,
        message: `Flattened DNS resolves to ${targetIp}.`,
      };
    }

    return {
      configured: false,
      transientError: false,
      observedRecords: observed,
      message:
        observed.length > 0
          ? `Found DNS target ${observed.map((r) => r.value).join(", ")}, expected CNAME ${cnameTarget}.`
          : `No CNAME record found yet. Add a CNAME pointing to ${cnameTarget}.`,
    };
  } catch (err) {
    const info = classifyDnsFailure(err);
    return {
      configured: false,
      transientError: info.transient,
      observedRecords: observed,
      message: info.message,
    };
  }
}

/**
 * Performs a read-only inspection of existing business email DNS records
 * (MX, SPF, DMARC, and common DKIM selectors) so Bizstorerify can display and
 * protect them before any DNS changes are suggested.
 */
export async function inspectEmailDnsSafety(
  hostname: string,
): Promise<EmailDnsProtectionSnapshot> {
  const rootDomain = extractRootDomain(hostname);
  const inspector = new NodeDnsInspector();

  const [rootRecords, dmarcRecordsRaw] = await Promise.all([
    inspector.lookupRecords(rootDomain, ["MX", "TXT"]),
    inspector.lookupRecords(`_dmarc.${rootDomain}`, ["TXT"]),
  ]);

  const dkimLookups = await Promise.all(
    COMMON_DKIM_SELECTORS.map((selector) =>
      inspector.lookupRecords(`${selector}._domainkey.${rootDomain}`, ["TXT", "CNAME"]),
    ),
  );

  const mxRecords = rootRecords.filter((r) => r.type === "MX");
  const spfRecords = rootRecords.filter(
    (r) => r.type === "TXT" && r.value.toLowerCase().includes("v=spf1"),
  );
  const dmarcRecords = dmarcRecordsRaw.filter(
    (r) => r.type === "TXT" && r.value.toLowerCase().includes("v=dmarc1"),
  );
  const dkimRecords = dkimLookups.flat().filter((r) => r.value.length > 0);

  const allEmailRecords = [...mxRecords, ...spfRecords, ...dkimRecords, ...dmarcRecords];
  const detection = detectEmailProviderFromRecords(allEmailRecords);

  const warnings: string[] = [];
  if (mxRecords.length > 0) {
    warnings.push(
      "Existing MX records detected. Do NOT delete or modify MX records when connecting your storefront — only update the A or CNAME record for web traffic.",
    );
  }
  if (spfRecords.length > 0) {
    warnings.push(
      "Existing SPF TXT record detected. Keep this record intact so outgoing business email continues to pass sender verification.",
    );
  }
  if (dkimRecords.length > 0) {
    warnings.push(
      "Existing DKIM records detected. Do not remove any _domainkey records.",
    );
  }
  if (dmarcRecords.length > 0) {
    warnings.push(
      "Existing DMARC policy record detected at _dmarc. Leave it unchanged.",
    );
  }
  if (mxRecords.length > 0 && spfRecords.length === 0) {
    warnings.push(
      "No SPF record was detected alongside your MX records. Adding your email provider's SPF record can improve deliverability (Bizstorerify never changes email records automatically).",
    );
  }

  return {
    detectedProvider: detection.provider,
    checkedAt: new Date().toISOString(),
    mxRecords,
    spfRecords,
    dkimRecords,
    dmarcRecords,
    protectedRecords: allEmailRecords,
    warnings,
  };
}

export function formatEmailProviderLabel(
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
      return "No email records detected";
    default:
      return "Not scanned yet";
  }
}
