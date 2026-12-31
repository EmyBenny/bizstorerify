import "server-only";
import { getRootDomain, isSupabaseConfigured } from "@/config/env";
import { PLAN_CATALOG } from "@/config/plans";
import {
  inspectEmailDnsSafety,
  verifyOwnershipTxtRecord,
  verifyRoutingDnsRecords,
} from "@/lib/domains/dns-inspector";
import { buildRequiredDnsRecords } from "@/lib/domains/instructions";
import {
  generateVerificationToken,
  getDomainCnameTarget,
  getDomainTargetIp,
  toMerchantDomainDisplayStatus,
  validateCustomDomainInput,
} from "@/lib/domains/validation";
import { isVercelDomainApiConfigured, vercelDomainProvider } from "@/lib/domains/vercel";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { DnsRecordSnapshot } from "@/lib/domains/interfaces";
import type { DomainStatus, DomainType } from "@/types/database";
import type {
  DomainVerificationAttemptRecord,
  EmailDnsProtectionSnapshot,
  SslStatus,
  StoreDomainRecord,
  TenantDomainsOverview,
} from "@/types/domains";

const DOMAIN_COLUMNS =
  "id, tenant_id, store_id, hostname, type, is_root_domain, is_primary, status, ssl_status, verification_token, verification_txt_host, hosting_provider, hosting_provider_ref, dns_records_json, email_dns_snapshot_json, email_provider_detected, verification_attempts, last_checked_at, ssl_checked_at, verified_at, disconnected_at, last_error, created_at, updated_at";

function mapDomainRow(
  row: Record<string, unknown>,
  attemptsByDomain?: Map<string, DomainVerificationAttemptRecord[]>,
): StoreDomainRecord {
  const status = (String(row.status ?? "draft") as DomainStatus);
  const sslStatus = (String(row.ssl_status ?? "none") as SslStatus);
  const id = String(row.id);

  return {
    id,
    tenant_id: String(row.tenant_id),
    store_id: String(row.store_id),
    hostname: String(row.hostname),
    type: String(row.type ?? "custom_external") as DomainType,
    is_root_domain: Boolean(row.is_root_domain),
    is_primary: Boolean(row.is_primary),
    status,
    display_status: toMerchantDomainDisplayStatus(status, sslStatus),
    ssl_status: sslStatus,
    verification_token: row.verification_token ? String(row.verification_token) : null,
    verification_txt_host: row.verification_txt_host ? String(row.verification_txt_host) : null,
    hosting_provider: row.hosting_provider ? String(row.hosting_provider) : null,
    hosting_provider_ref: row.hosting_provider_ref ? String(row.hosting_provider_ref) : null,
    dns_records_json: Array.isArray(row.dns_records_json)
      ? (row.dns_records_json as DnsRecordSnapshot[])
      : [],
    email_dns_snapshot_json:
      row.email_dns_snapshot_json && typeof row.email_dns_snapshot_json === "object"
        ? (row.email_dns_snapshot_json as Partial<EmailDnsProtectionSnapshot>)
        : {},
    email_provider_detected: row.email_provider_detected
      ? (String(row.email_provider_detected) as EmailDnsProtectionSnapshot["detectedProvider"])
      : null,
    verification_attempts: Number(row.verification_attempts ?? 0),
    last_checked_at: row.last_checked_at ? String(row.last_checked_at) : null,
    ssl_checked_at: row.ssl_checked_at ? String(row.ssl_checked_at) : null,
    verified_at: row.verified_at ? String(row.verified_at) : null,
    disconnected_at: row.disconnected_at ? String(row.disconnected_at) : null,
    last_error: row.last_error ? String(row.last_error) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    recent_attempts: attemptsByDomain?.get(id) ?? [],
  };
}

async function resolveTenantCustomDomainLimit(tenantId: string): Promise<{
  planCode: string;
  planName: string;
  customDomainLimit: number;
}> {
  const defaultFree = PLAN_CATALOG[0]!;
  if (!isSupabaseConfigured()) {
    return {
      planCode: defaultFree.code,
      planName: defaultFree.name,
      customDomainLimit: defaultFree.limits.customDomains,
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("subscriptions")
    .select("subscription_plans(code, name, limits_json)")
    .eq("tenant_id", tenantId)
    .maybeSingle();

  const planRaw = data?.subscription_plans;
  const plan = Array.isArray(planRaw) ? planRaw[0] : planRaw;
  if (!plan || typeof plan !== "object") {
    return {
      planCode: defaultFree.code,
      planName: defaultFree.name,
      customDomainLimit: defaultFree.limits.customDomains,
    };
  }

  const p = plan as { code?: string; name?: string; limits_json?: Record<string, unknown> };
  const code = String(p.code ?? "free");
  const catalogFallback = PLAN_CATALOG.find((c) => c.code === code) ?? defaultFree;
  const rawLimit =
    p.limits_json?.custom_domains ??
    p.limits_json?.customDomains ??
    catalogFallback.limits.customDomains;
  const numericLimit = Number(rawLimit);

  return {
    planCode: code,
    planName: String(p.name ?? catalogFallback.name),
    customDomainLimit: Number.isFinite(numericLimit) && numericLimit >= 0 ? numericLimit : 0,
  };
}

export async function getTenantDomainsOverview(
  tenantId: string,
  storeId: string | null,
): Promise<{ data: TenantDomainsOverview; error: string | null }> {
  const rootDomain = getRootDomain();
  const targetIp = getDomainTargetIp();
  const cnameTarget = getDomainCnameTarget();
  const vercelConfigured = isVercelDomainApiConfigured();

  const emptyOverview: TenantDomainsOverview = {
    subdomainRecord: null,
    customDomains: [],
    customDomainLimit: 0,
    planName: "Free",
    planCode: "free",
    vercelConfigured,
    rootDomain,
    targetIp,
    cnameTarget,
  };

  if (!isSupabaseConfigured() || !storeId) {
    return { data: emptyOverview, error: null };
  }

  const supabase = await createSupabaseServerClient();
  const [domainsRes, planInfo, attemptsRes] = await Promise.all([
    supabase
      .from("domains")
      .select(DOMAIN_COLUMNS)
      .eq("tenant_id", tenantId)
      .eq("store_id", storeId)
      .order("is_primary", { ascending: false })
      .order("created_at", { ascending: true }),
    resolveTenantCustomDomainLimit(tenantId),
    supabase
      .from("domain_verification_attempts")
      .select("id, domain_id, check_type, result, details_json, error_message, created_at")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  if (domainsRes.error) {
    return { data: { ...emptyOverview, ...planInfo }, error: "Could not load store domains." };
  }

  const attemptsByDomain = new Map<string, DomainVerificationAttemptRecord[]>();
  if (!attemptsRes.error && Array.isArray(attemptsRes.data)) {
    for (const a of attemptsRes.data) {
      const domId = String(a.domain_id);
      const list = attemptsByDomain.get(domId) ?? [];
      if (list.length < 10) {
        list.push({
          id: String(a.id),
          domain_id: domId,
          check_type: String(a.check_type) as DomainVerificationAttemptRecord["check_type"],
          result: String(a.result) as DomainVerificationAttemptRecord["result"],
          details_json:
            a.details_json && typeof a.details_json === "object"
              ? (a.details_json as Record<string, unknown>)
              : {},
          error_message: a.error_message ? String(a.error_message) : null,
          created_at: String(a.created_at),
        });
        attemptsByDomain.set(domId, list);
      }
    }
  }

  const mapped = (domainsRes.data ?? []).map((r) =>
    mapDomainRow(r as Record<string, unknown>, attemptsByDomain),
  );

  return {
    data: {
      subdomainRecord: mapped.find((d) => d.type === "subdomain") ?? null,
      customDomains: mapped.filter((d) => d.type !== "subdomain"),
      customDomainLimit: planInfo.customDomainLimit,
      planName: planInfo.planName,
      planCode: planInfo.planCode,
      vercelConfigured,
      rootDomain,
      targetIp,
      cnameTarget,
    },
    error: null,
  };
}

export async function addCustomDomainForTenant(params: {
  tenantId: string;
  storeId: string;
  actorUserId: string;
  rawHostname: string;
}): Promise<{ ok: boolean; message: string; domain?: StoreDomainRecord }> {
  const rl = await checkRateLimit("domains:add", `${params.tenantId}:${params.actorUserId}`, 10, 60 * 60 * 1000);
  if (!rl.allowed) {
    return {
      ok: false,
      message: "Too many domain registration requests. Please wait before trying again.",
    };
  }

  const validation = validateCustomDomainInput(params.rawHostname, getRootDomain());
  if (!validation.ok) {
    return { ok: false, message: validation.error };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, message: "Supabase is not configured in this environment." };
  }

  const parsed = validation.value;
  const admin = createSupabaseAdminClient();

  // Check duplicate hostname globally without leaking which tenant owns it
  const { data: existing } = await admin
    .from("domains")
    .select("id, tenant_id, status")
    .eq("hostname", parsed.hostname)
    .maybeSingle();

  if (existing) {
    if (existing.tenant_id === params.tenantId) {
      return {
        ok: false,
        message: "This domain is already added to your store.",
      };
    }
    return {
      ok: false,
      message: "This domain is already connected or pending verification on Bizstorerify.",
    };
  }

  // Enforce plan custom-domain quota (allowing testing/preview override when needed is NOT done silently;
  // check actual active/pending custom domains against the plan limit).
  const planInfo = await resolveTenantCustomDomainLimit(params.tenantId);
  const { count: currentCount } = await admin
    .from("domains")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", params.tenantId)
    .eq("store_id", params.storeId)
    .neq("type", "subdomain")
    .neq("status", "released");

  const activeOrPendingCount = currentCount ?? 0;
  if (planInfo.customDomainLimit <= 0) {
    return {
      ok: false,
      message: `Your current ${planInfo.planName} plan includes your free Bizstorerify subdomain only. Upgrade to Starter or higher to connect a custom domain.`,
    };
  }
  if (activeOrPendingCount >= planInfo.customDomainLimit) {
    return {
      ok: false,
      message: `You have reached the ${planInfo.customDomainLimit} custom domain limit on your ${planInfo.planName} plan.`,
    };
  }

  const verificationToken = generateVerificationToken();
  const targetIp = getDomainTargetIp();
  const cnameTarget = getDomainCnameTarget();
  const requiredRecords = buildRequiredDnsRecords({
    hostname: parsed.hostname,
    isRootDomain: parsed.isRootDomain,
    verificationToken,
    verificationTxtHost: parsed.verificationTxtHost,
    targetIp,
    cnameTarget,
  });

  // Read-only email DNS safety inspection BEFORE merchant makes any DNS edits
  const emailSnapshot = await inspectEmailDnsSafety(parsed.hostname);

  // Best-effort Vercel registration if API credentials are configured
  let hostingProvider: string | null = null;
  let hostingProviderRef: string | null = null;
  let attachNote: string | null = null;

  if (isVercelDomainApiConfigured()) {
    try {
      const vercelResult = await vercelDomainProvider.attachHostname(parsed.hostname);
      hostingProvider = "vercel";
      hostingProviderRef = vercelResult.providerRef || parsed.hostname;
    } catch (err) {
      attachNote =
        err instanceof Error
          ? err.message
          : "Could not register domain with Vercel automatically; manual retry available on verify.";
    }
  }

  const { data: inserted, error: insertError } = await admin
    .from("domains")
    .insert({
      tenant_id: params.tenantId,
      store_id: params.storeId,
      hostname: parsed.hostname,
      type: "custom_external",
      is_root_domain: parsed.isRootDomain,
      is_primary: false,
      status: "pending_dns",
      ssl_status: "none",
      verification_token: verificationToken,
      verification_txt_host: parsed.verificationTxtHost,
      hosting_provider: hostingProvider,
      hosting_provider_ref: hostingProviderRef,
      dns_records_json: requiredRecords,
      email_dns_snapshot_json: emailSnapshot,
      email_provider_detected: emailSnapshot.detectedProvider,
      verification_attempts: 0,
      last_error: attachNote,
    })
    .select(DOMAIN_COLUMNS)
    .single();

  if (insertError || !inserted) {
    if (insertError?.code === "23505") {
      return {
        ok: false,
        message: "This domain is already connected or pending verification on Bizstorerify.",
      };
    }
    return {
      ok: false,
      message: "Could not save custom domain. Please try again.",
    };
  }

  // Append initial email safety scan attempt & immutable audit log
  await Promise.all([
    admin.from("domain_verification_attempts").insert({
      tenant_id: params.tenantId,
      domain_id: inserted.id,
      requested_by: params.actorUserId,
      check_type: "email_safety",
      result: "verified",
      details_json: {
        detected_provider: emailSnapshot.detectedProvider,
        protected_count: emailSnapshot.protectedRecords.length,
      },
    }),
    admin.from("audit_logs").insert({
      tenant_id: params.tenantId,
      actor_type: "merchant_user",
      actor_id: params.actorUserId,
      action: "domain.added",
      resource_type: "domain",
      resource_id: String(inserted.id),
      after_json: {
        hostname: parsed.hostname,
        is_root_domain: parsed.isRootDomain,
        email_provider_detected: emailSnapshot.detectedProvider,
        vercel_attached: Boolean(hostingProviderRef),
      },
    }),
  ]);

  return {
    ok: true,
    message: attachNote
      ? `Domain added as pending verification. Note: ${attachNote}`
      : "Domain added. Follow the DNS instructions below to verify ownership without changing your email records.",
    domain: mapDomainRow(inserted as Record<string, unknown>),
  };
}

export async function verifyCustomDomainForTenant(params: {
  tenantId: string;
  domainId: string;
  actorUserId: string;
}): Promise<{ ok: boolean; message: string; domain?: StoreDomainRecord }> {
  const rl = await checkRateLimit("domains:verify", `${params.tenantId}:${params.domainId}`, 12, 10 * 60 * 1000);
  if (!rl.allowed) {
    return {
      ok: false,
      message: "Verification checks are rate-limited. Wait a few minutes for DNS propagation and try again.",
    };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, message: "Supabase is not configured in this environment." };
  }

  const admin = createSupabaseAdminClient();
  const { data: row, error } = await admin
    .from("domains")
    .select(DOMAIN_COLUMNS)
    .eq("id", params.domainId)
    .eq("tenant_id", params.tenantId)
    .maybeSingle();

  if (error || !row) {
    return { ok: false, message: "Domain not found for this business." };
  }

  if (row.type === "subdomain") {
    return { ok: true, message: "Your free Bizstorerify subdomain is always verified and active." };
  }

  if (!row.verification_token) {
    return { ok: false, message: "Missing verification token for this domain. Remove and re-add it." };
  }

  const hostname = String(row.hostname);
  const isRootDomain = Boolean(row.is_root_domain);
  const validation = validateCustomDomainInput(hostname, getRootDomain());
  if (!validation.ok) {
    return { ok: false, message: validation.error };
  }

  const nowIso = new Date().toISOString();
  const nextAttemptCount = Number(row.verification_attempts ?? 0) + 1;

  // Mark briefly as verifying
  await admin
    .from("domains")
    .update({ status: "verifying", last_checked_at: nowIso })
    .eq("id", row.id)
    .eq("tenant_id", params.tenantId);

  // 1. Server-side DNS ownership TXT verification + routing check + email safety re-check
  const [ownershipRes, routingRes, emailSnapshot] = await Promise.all([
    verifyOwnershipTxtRecord(validation.value.verificationTxtFqdn, String(row.verification_token)),
    verifyRoutingDnsRecords(hostname, isRootDomain),
    inspectEmailDnsSafety(hostname),
  ]);

  let nextStatus: DomainStatus = "pending_dns";
  let nextSslStatus: SslStatus = (row.ssl_status as SslStatus) || "none";
  let verifiedAt: string | null = row.verified_at ? String(row.verified_at) : null;
  let lastError: string | null = null;
  let hostingProvider = row.hosting_provider ? String(row.hosting_provider) : null;
  let hostingProviderRef = row.hosting_provider_ref ? String(row.hosting_provider_ref) : null;
  let message = "";

  const attemptsToInsert: Array<{
    tenant_id: string;
    domain_id: string;
    requested_by: string;
    check_type: "dns_ownership" | "dns_routing" | "vercel_status" | "email_safety";
    result: "verified" | "pending" | "failed" | "error";
    details_json: Record<string, unknown>;
    error_message: string | null;
  }> = [
    {
      tenant_id: params.tenantId,
      domain_id: String(row.id),
      requested_by: params.actorUserId,
      check_type: "dns_ownership",
      result: ownershipRes.verified ? "verified" : ownershipRes.transientError ? "error" : "pending",
      details_json: {
        txt_host: validation.value.verificationTxtFqdn,
        observed_count: ownershipRes.observedValues.length,
      },
      error_message: ownershipRes.verified ? null : ownershipRes.message,
    },
    {
      tenant_id: params.tenantId,
      domain_id: String(row.id),
      requested_by: params.actorUserId,
      check_type: "dns_routing",
      result: routingRes.configured ? "verified" : routingRes.transientError ? "error" : "pending",
      details_json: {
        is_root_domain: isRootDomain,
        observed_records: routingRes.observedRecords,
      },
      error_message: routingRes.configured ? null : routingRes.message,
    },
    {
      tenant_id: params.tenantId,
      domain_id: String(row.id),
      requested_by: params.actorUserId,
      check_type: "email_safety",
      result: "verified",
      details_json: {
        detected_provider: emailSnapshot.detectedProvider,
        protected_count: emailSnapshot.protectedRecords.length,
      },
      error_message: null,
    },
  ];

  if (!ownershipRes.verified) {
    nextStatus = ownershipRes.transientError ? "failed" : "pending_dns";
    nextSslStatus = "none";
    lastError = ownershipRes.message;
    message = ownershipRes.message;
  } else {
    // Ownership verified!
    verifiedAt = verifiedAt || nowIso;

    if (!routingRes.configured) {
      nextStatus = routingRes.transientError ? "failed" : "dns_verified";
      nextSslStatus = "none";
      lastError = routingRes.message;
      message = `Domain ownership verified! Next step: ${routingRes.message}`;
    } else if (isVercelDomainApiConfigured()) {
      // Trigger / check real Vercel provisioning & SSL state
      if (!hostingProviderRef) {
        try {
          const attached = await vercelDomainProvider.attachHostname(hostname);
          hostingProvider = "vercel";
          hostingProviderRef = attached.providerRef || hostname;
        } catch (err) {
          const attachErr = err instanceof Error ? err.message : "Could not attach domain to Vercel.";
          attemptsToInsert.push({
            tenant_id: params.tenantId,
            domain_id: String(row.id),
            requested_by: params.actorUserId,
            check_type: "vercel_status",
            result: "error",
            details_json: {},
            error_message: attachErr,
          });
          nextStatus = "failed";
          nextSslStatus = "failed";
          lastError = attachErr;
          message = attachErr;
        }
      }

      if (hostingProviderRef && !lastError) {
        const vercelStatus = await vercelDomainProvider.triggerVerification(hostname);
        attemptsToInsert.push({
          tenant_id: params.tenantId,
          domain_id: String(row.id),
          requested_by: params.actorUserId,
          check_type: "vercel_status",
          result:
            vercelStatus.verified && !vercelStatus.misconfigured
              ? "verified"
              : vercelStatus.sslStatus === "failed"
                ? "failed"
                : "pending",
          details_json: {
            verified: vercelStatus.verified,
            misconfigured: vercelStatus.misconfigured,
            ssl_status: vercelStatus.sslStatus,
          },
          error_message: vercelStatus.error ?? null,
        });

        if (vercelStatus.verified && !vercelStatus.misconfigured) {
          nextStatus = "active";
          nextSslStatus = "active";
          lastError = null;
          message = `${hostname} is verified, connected, and SSL is active.`;
        } else if (vercelStatus.verified && vercelStatus.misconfigured) {
          nextStatus = "ssl_provisioning";
          nextSslStatus = "pending";
          lastError = vercelStatus.error ?? "Waiting for Vercel DNS confirmation and SSL certificate provisioning.";
          message = `Ownership and DNS records look good. Vercel is still provisioning SSL for ${hostname}.`;
        } else {
          nextStatus = "ssl_provisioning";
          nextSslStatus = "pending";
          lastError = vercelStatus.error ?? "Waiting for Vercel domain verification.";
          message = vercelStatus.error ?? "Domain ownership verified; awaiting Vercel verification and SSL.";
        }
      }
    } else {
      // Honest manual mode when Vercel API credentials are unavailable:
      // Ownership + DNS routing verified, but NEVER claim SSL is active without Vercel API confirmation!
      nextStatus = "ssl_provisioning";
      nextSslStatus = "pending";
      lastError =
        "DNS ownership and routing records are verified. Automatic SSL verification requires Vercel API credentials (VERCEL_API_TOKEN & VERCEL_PROJECT_ID) — add this domain in your Vercel project settings to finish SSL provisioning.";
      message = lastError;
    }
  }

  const { data: updated, error: updateError } = await admin
    .from("domains")
    .update({
      status: nextStatus,
      ssl_status: nextSslStatus,
      verified_at: verifiedAt,
      last_checked_at: nowIso,
      ssl_checked_at: isVercelDomainApiConfigured() ? nowIso : row.ssl_checked_at,
      disconnected_at: nextStatus === "active" ? null : row.disconnected_at,
      last_error: lastError,
      verification_attempts: nextAttemptCount,
      hosting_provider: hostingProvider,
      hosting_provider_ref: hostingProviderRef,
      email_dns_snapshot_json: emailSnapshot,
      email_provider_detected: emailSnapshot.detectedProvider,
    })
    .eq("id", row.id)
    .eq("tenant_id", params.tenantId)
    .select(DOMAIN_COLUMNS)
    .single();

  if (updateError || !updated) {
    return { ok: false, message: "Could not save verification result. Please try again." };
  }

  await Promise.all([
    admin.from("domain_verification_attempts").insert(attemptsToInsert),
    admin.from("audit_logs").insert({
      tenant_id: params.tenantId,
      actor_type: "merchant_user",
      actor_id: params.actorUserId,
      action:
        nextStatus === "active" ? "domain.verified_connected" : "domain.verification_checked",
      resource_type: "domain",
      resource_id: String(row.id),
      after_json: {
        hostname,
        status: nextStatus,
        ssl_status: nextSslStatus,
        ownership_verified: ownershipRes.verified,
        routing_configured: routingRes.configured,
        attempt: nextAttemptCount,
      },
    }),
  ]);

  return {
    ok: nextStatus === "active" || nextStatus === "ssl_provisioning" || ownershipRes.verified,
    message,
    domain: mapDomainRow(updated as Record<string, unknown>),
  };
}

export async function removeCustomDomainForTenant(params: {
  tenantId: string;
  domainId: string;
  actorUserId: string;
}): Promise<{ ok: boolean; message: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, message: "Supabase is not configured in this environment." };
  }

  const admin = createSupabaseAdminClient();
  const { data: row, error } = await admin
    .from("domains")
    .select("id, tenant_id, store_id, hostname, type, is_primary, hosting_provider, hosting_provider_ref")
    .eq("id", params.domainId)
    .eq("tenant_id", params.tenantId)
    .maybeSingle();

  if (error || !row) {
    return { ok: false, message: "Domain not found for this business." };
  }

  if (row.type === "subdomain") {
    return { ok: false, message: "Your free Bizstorerify subdomain cannot be removed." };
  }

  const hostname = String(row.hostname);

  // Best-effort cleanup on Vercel if configured and attached
  if (isVercelDomainApiConfigured() && row.hosting_provider === "vercel") {
    try {
      await vercelDomainProvider.removeHostname(hostname);
    } catch {
      // Do not block merchant cleanup if Vercel already removed the hostname
    }
  }

  // If this was the primary domain, restore the store's free subdomain as primary first
  if (row.is_primary) {
    await admin
      .from("domains")
      .update({ is_primary: false })
      .eq("id", row.id)
      .eq("tenant_id", params.tenantId);

    await admin
      .from("domains")
      .update({ is_primary: true })
      .eq("store_id", row.store_id)
      .eq("tenant_id", params.tenantId)
      .eq("type", "subdomain");
  }

  const { error: deleteErr } = await admin
    .from("domains")
    .delete()
    .eq("id", row.id)
    .eq("tenant_id", params.tenantId)
    .neq("type", "subdomain");

  if (deleteErr) {
    return { ok: false, message: "Could not remove this domain. Please try again." };
  }

  await admin.from("audit_logs").insert({
    tenant_id: params.tenantId,
    actor_type: "merchant_user",
    actor_id: params.actorUserId,
    action: "domain.removed",
    resource_type: "domain",
    resource_id: String(row.id),
    after_json: {
      hostname,
      was_primary: Boolean(row.is_primary),
    },
  });

  return {
    ok: true,
    message: `${hostname} has been removed from your store. Your email DNS records were not touched.`,
  };
}
