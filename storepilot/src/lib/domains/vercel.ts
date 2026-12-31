import "server-only";
import type {
  DnsRecordSnapshot,
  HostingDomainProvider,
  HostingDomainResult,
} from "@/lib/domains/interfaces";
import { getDomainCnameTarget, getDomainTargetIp } from "@/lib/domains/validation";

const VERCEL_API_BASE = "https://api.vercel.com";
const REQUEST_TIMEOUT_MS = 10_000;

interface VercelDomainApiResponse {
  name?: string;
  apexName?: string;
  verified?: boolean;
  verification?: Array<{
    type?: string;
    domain?: string;
    value?: string;
    reason?: string;
  }>;
  error?: { code?: string; message?: string };
}

interface VercelConfigApiResponse {
  configuredBy?: string | null;
  misconfigured?: boolean;
  acceptedChallenges?: string[];
  error?: { code?: string; message?: string };
}

export interface VercelDomainStatusDetail extends HostingDomainResult {
  configured: boolean;
  misconfigured: boolean;
  error?: string;
}

export function isVercelDomainApiConfigured(): boolean {
  return Boolean(
    process.env.VERCEL_API_TOKEN?.trim() && process.env.VERCEL_PROJECT_ID?.trim(),
  );
}

function getVercelConfig() {
  const token = process.env.VERCEL_API_TOKEN?.trim() ?? "";
  const projectId = process.env.VERCEL_PROJECT_ID?.trim() ?? "";
  const teamId = process.env.VERCEL_TEAM_ID?.trim() || null;
  return { token, projectId, teamId };
}

function buildVercelUrl(path: string, teamId: string | null): string {
  const url = new URL(`${VERCEL_API_BASE}${path}`);
  if (teamId) {
    url.searchParams.set("teamId", teamId);
  }
  return url.toString();
}

function mapVerificationRecords(
  hostname: string,
  verification?: VercelDomainApiResponse["verification"],
): DnsRecordSnapshot[] {
  if (!Array.isArray(verification) || verification.length === 0) return [];
  const records: DnsRecordSnapshot[] = [];
  for (const item of verification) {
    const rawType = String(item.type ?? "").toUpperCase();
    if (
      rawType === "TXT" ||
      rawType === "CNAME" ||
      rawType === "A" ||
      rawType === "AAAA"
    ) {
      records.push({
        type: rawType,
        name: item.domain || hostname,
        value: item.value || "",
      });
    }
  }
  return records;
}

async function vercelFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
  const { token, teamId } = getVercelConfig();
  if (!token) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: "Vercel API credentials are not configured.",
    };
  }

  let lastError = "Vercel API request failed.";
  // Retry once on transient 5xx/network errors
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(buildVercelUrl(path, teamId), {
        ...init,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          ...(init.headers ?? {}),
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        cache: "no-store",
      });

      let json: T | null = null;
      try {
        json = (await res.json()) as T;
      } catch {
        json = null;
      }

      if (res.ok) {
        return { ok: true, status: res.status, data: json };
      }

      const apiErr = (json as { error?: { message?: string } } | null)?.error?.message;
      lastError = apiErr || `Vercel API returned HTTP ${res.status}.`;

      if (res.status < 500 || attempt === 1) {
        return { ok: false, status: res.status, data: json, error: lastError };
      }
    } catch (err) {
      lastError =
        err instanceof Error && err.name === "TimeoutError"
          ? "Vercel API request timed out."
          : "Could not reach Vercel API.";
      if (attempt === 1) {
        return { ok: false, status: 0, data: null, error: lastError };
      }
    }
  }

  return { ok: false, status: 0, data: null, error: lastError };
}

export class VercelHostingDomainProvider implements HostingDomainProvider {
  async attachHostname(hostname: string): Promise<HostingDomainResult> {
    if (!isVercelDomainApiConfigured()) {
      return {
        providerRef: "",
        hostname,
        verified: false,
        sslStatus: "none",
        requiredRecords: [
          {
            type: "A",
            name: "@",
            value: getDomainTargetIp(),
          },
          {
            type: "CNAME",
            name: "www",
            value: getDomainCnameTarget(),
          },
        ],
      };
    }

    const { projectId } = getVercelConfig();
    const res = await vercelFetch<VercelDomainApiResponse>(
      `/v10/projects/${encodeURIComponent(projectId)}/domains`,
      {
        method: "POST",
        body: JSON.stringify({ name: hostname }),
      },
    );

    if (!res.ok) {
      // 409 means the domain is already attached to this project or another — inspect state honestly
      if (res.status === 409) {
        return this.getHostnameStatus(hostname);
      }
      throw new Error(res.error || "Could not add domain to Vercel project.");
    }

    const verified = Boolean(res.data?.verified);
    return {
      providerRef: res.data?.name || hostname,
      hostname,
      verified,
      // Never report SSL active before real config check confirms it
      sslStatus: verified ? "pending" : "none",
      requiredRecords: mapVerificationRecords(hostname, res.data?.verification),
    };
  }

  async getHostnameStatus(hostname: string): Promise<HostingDomainResult> {
    const detailed = await this.getDetailedStatus(hostname);
    return {
      providerRef: detailed.providerRef,
      hostname: detailed.hostname,
      verified: detailed.verified,
      sslStatus: detailed.sslStatus,
      requiredRecords: detailed.requiredRecords,
    };
  }

  async getDetailedStatus(hostname: string): Promise<VercelDomainStatusDetail> {
    if (!isVercelDomainApiConfigured()) {
      return {
        configured: false,
        misconfigured: true,
        providerRef: "",
        hostname,
        verified: false,
        sslStatus: "none",
        requiredRecords: [],
        error: "Vercel API credentials are not configured; manual DNS setup mode is active.",
      };
    }

    const { projectId } = getVercelConfig();
    const [domainRes, configRes] = await Promise.all([
      vercelFetch<VercelDomainApiResponse>(
        `/v9/projects/${encodeURIComponent(projectId)}/domains/${encodeURIComponent(hostname)}`,
      ),
      vercelFetch<VercelConfigApiResponse>(
        `/v6/domains/${encodeURIComponent(hostname)}/config`,
      ),
    ]);

    if (!domainRes.ok) {
      return {
        configured: true,
        misconfigured: true,
        providerRef: hostname,
        hostname,
        verified: false,
        sslStatus: "failed",
        requiredRecords: [],
        error: domainRes.error || "Domain is not attached to the configured Vercel project.",
      };
    }

    const verified = Boolean(domainRes.data?.verified);
    const misconfigured = configRes.ok ? Boolean(configRes.data?.misconfigured) : true;
    const sslStatus: HostingDomainResult["sslStatus"] =
      verified && !misconfigured ? "active" : verified ? "pending" : "none";

    return {
      configured: true,
      misconfigured,
      providerRef: domainRes.data?.name || hostname,
      hostname,
      verified,
      sslStatus,
      requiredRecords: mapVerificationRecords(hostname, domainRes.data?.verification),
      error: misconfigured ? "DNS is not yet pointed correctly to Vercel." : undefined,
    };
  }

  async triggerVerification(hostname: string): Promise<VercelDomainStatusDetail> {
    if (!isVercelDomainApiConfigured()) {
      return this.getDetailedStatus(hostname);
    }

    const { projectId } = getVercelConfig();
    const res = await vercelFetch<VercelDomainApiResponse>(
      `/v9/projects/${encodeURIComponent(projectId)}/domains/${encodeURIComponent(hostname)}/verify`,
      { method: "POST" },
    );

    if (!res.ok) {
      return {
        configured: true,
        misconfigured: true,
        providerRef: hostname,
        hostname,
        verified: false,
        sslStatus: "pending",
        requiredRecords: mapVerificationRecords(hostname, res.data?.verification),
        error: res.error || "Vercel domain verification is still pending DNS propagation.",
      };
    }

    return this.getDetailedStatus(hostname);
  }

  async removeHostname(hostname: string): Promise<void> {
    if (!isVercelDomainApiConfigured()) return;
    const { projectId } = getVercelConfig();
    await vercelFetch(
      `/v9/projects/${encodeURIComponent(projectId)}/domains/${encodeURIComponent(hostname)}`,
      { method: "DELETE" },
    );
  }
}

export const vercelDomainProvider = new VercelHostingDomainProvider();
