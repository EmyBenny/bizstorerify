import type { DnsRecordSnapshot, EmailProviderDetection } from "@/lib/domains/interfaces";
import type { DomainStatus, DomainType } from "@/types/database";

export type SslStatus = "none" | "pending" | "active" | "failed";

/**
 * The 8 merchant-facing domain lifecycle statuses required in Phase 7.
 */
export type MerchantDomainDisplayStatus =
  | "not_connected"
  | "pending_verification"
  | "dns_configuration_required"
  | "verifying"
  | "ssl_provisioning"
  | "connected"
  | "failed"
  | "disconnected";

export type DnsProviderGuideId =
  | "cloudflare"
  | "godaddy"
  | "namecheap"
  | "hostinger"
  | "standard";

export interface EmailDnsProtectionSnapshot {
  detectedProvider: EmailProviderDetection["provider"];
  checkedAt: string;
  mxRecords: DnsRecordSnapshot[];
  spfRecords: DnsRecordSnapshot[];
  dkimRecords: DnsRecordSnapshot[];
  dmarcRecords: DnsRecordSnapshot[];
  protectedRecords: DnsRecordSnapshot[];
  warnings: string[];
}

export interface DomainVerificationAttemptRecord {
  id: string;
  domain_id: string;
  check_type: "dns_ownership" | "dns_routing" | "vercel_status" | "email_safety";
  result: "verified" | "pending" | "failed" | "error";
  details_json: Record<string, unknown>;
  error_message: string | null;
  created_at: string;
}

export interface StoreDomainRecord {
  id: string;
  tenant_id: string;
  store_id: string;
  hostname: string;
  type: DomainType;
  is_root_domain: boolean;
  is_primary: boolean;
  status: DomainStatus;
  display_status: MerchantDomainDisplayStatus;
  ssl_status: SslStatus;
  verification_token: string | null;
  verification_txt_host: string | null;
  hosting_provider: string | null;
  hosting_provider_ref: string | null;
  dns_records_json: DnsRecordSnapshot[];
  email_dns_snapshot_json: Partial<EmailDnsProtectionSnapshot>;
  email_provider_detected: EmailProviderDetection["provider"] | null;
  verification_attempts: number;
  last_checked_at: string | null;
  ssl_checked_at: string | null;
  verified_at: string | null;
  disconnected_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
  recent_attempts?: DomainVerificationAttemptRecord[];
}

export interface DnsProviderInstructionStep {
  provider: DnsProviderGuideId;
  providerLabel: string;
  recordType: "TXT" | "A" | "CNAME";
  hostLabel: string;
  value: string;
  ttl: string;
  purpose: string;
  proxyNote?: string;
}

export interface DnsProviderGuide {
  id: DnsProviderGuideId;
  label: string;
  summary: string;
  emailWarning: string;
  steps: string[];
  records: DnsProviderInstructionStep[];
}

export interface TenantDomainsOverview {
  subdomainRecord: StoreDomainRecord | null;
  customDomains: StoreDomainRecord[];
  customDomainLimit: number;
  planName: string;
  planCode: string;
  vercelConfigured: boolean;
  rootDomain: string;
  targetIp: string;
  cnameTarget: string;
}

export interface DomainActionResult<T = unknown> {
  ok: boolean;
  message: string;
  data?: T;
  fieldErrors?: Record<string, string[]>;
}
