"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Globe,
  History,
  Info,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  Star,
  Trash2,
  Unplug,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  buildClientDnsGuides,
  formatEmailProviderName,
  formatRecordSummary,
  getDisplayStatusMeta,
  getSslStatusMeta,
  isDomainEligibleForPrimary,
} from "@/lib/domains/display";
import {
  addCustomDomainAction,
  disconnectDomainAction,
  removeCustomDomainAction,
  setPrimaryDomainAction,
  verifyCustomDomainAction,
} from "@/modules/domains/actions";
import type {
  DnsProviderGuideId,
  StoreDomainRecord,
  TenantDomainsOverview,
} from "@/types/domains";

interface DomainsClientProps {
  tenantId: string;
  storeName: string;
  subdomain: string | null;
  canManage: boolean;
  overview: TenantDomainsOverview;
  loadError: string | null;
}

export function DomainsClient({
  tenantId,
  storeName,
  subdomain,
  canManage,
  overview,
  loadError,
}: DomainsClientProps) {
  const router = useRouter();
  const [hostnameInput, setHostnameInput] = useState("");
  const [feedback, setFeedback] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);
  const [expandedDomainId, setExpandedDomainId] = useState<string | null>(
    overview.customDomains[0]?.id ?? null,
  );
  const [selectedProvider, setSelectedProvider] = useState<DnsProviderGuideId>("cloudflare");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [confirmDisconnectId, setConfirmDisconnectId] = useState<string | null>(null);
  const [activeDomainId, setActiveDomainId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const freeSubdomainRecord = overview.subdomainRecord;
  const freeHostname =
    freeSubdomainRecord?.hostname ||
    (subdomain ? `${subdomain}.${overview.rootDomain}` : null);
  const previewPath = subdomain ? `/sites/${subdomain}` : null;
  const customCount = overview.customDomains.filter((d) => d.status !== "released").length;
  const atLimit = overview.customDomainLimit > 0 && customCount >= overview.customDomainLimit;

  function copyValue(key: string, value: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(value).catch(() => {});
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    }
  }

  function handleAddDomain(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);
    const fd = new FormData();
    fd.set("tenantId", tenantId);
    fd.set("hostname", hostnameInput);

    startTransition(async () => {
      const result = await addCustomDomainAction(fd);
      setFeedback({
        tone: result.ok ? "success" : "error",
        text: result.message,
      });
      if (result.ok) {
        setHostnameInput("");
        if (result.data?.id) {
          setExpandedDomainId(result.data.id);
        }
        router.refresh();
      }
    });
  }

  function runDomainMutation(
    domainId: string,
    action: (fd: FormData) => Promise<{ ok: boolean; message: string }>,
    onDone?: () => void,
  ) {
    setFeedback(null);
    setActiveDomainId(domainId);
    const fd = new FormData();
    fd.set("tenantId", tenantId);
    fd.set("domainId", domainId);

    startTransition(async () => {
      const result = await action(fd);
      setFeedback({
        tone: result.ok ? "success" : "error",
        text: result.message,
      });
      setActiveDomainId(null);
      if (onDone) onDone();
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {loadError ? <Alert tone="error">{loadError}</Alert> : null}
      {feedback ? <Alert tone={feedback.tone}>{feedback.text}</Alert> : null}

      {/* Email Preservation Guarantee Banner */}
      <section className="rounded-2xl border border-[#13382C]/15 bg-[#EEF4F1] p-5">
        <div className="flex items-start gap-3">
          <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#13382C]" />
          <div className="space-y-1 text-xs leading-relaxed text-[#10241D]">
            <p className="text-sm font-semibold">
              Your existing business email is protected
            </p>
            <p className="text-slate-700">
              Connecting a custom domain for <strong>{storeName}</strong> only uses web routing
              records (<code className="font-mono">A</code> / <code className="font-mono">CNAME</code>)
              and a dedicated ownership <code className="font-mono">TXT</code> record. Bizstorerify
              never deletes, overwrites, or modifies your <code className="font-mono">MX</code>,{" "}
              <code className="font-mono">SPF</code>, <code className="font-mono">DKIM</code>, or{" "}
              <code className="font-mono">DMARC</code> records for addresses like{" "}
              <code className="font-mono">info@yourbusiness.com</code>.
            </p>
          </div>
        </div>
      </section>

      {/* Free Bizstorerify Subdomain Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Free Bizstorerify Subdomain
              </p>
              <span className="inline-flex rounded-md bg-[#E3EFE8] px-2 py-0.5 text-[11px] font-medium text-[#13382C]">
                Connected
              </span>
              {freeSubdomainRecord?.is_primary ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-[#13382C] px-2 py-0.5 text-[11px] font-medium text-white">
                  <Star className="h-3 w-3" /> Primary
                </span>
              ) : null}
            </div>
            <p className="mt-2 truncate font-mono text-base font-semibold text-[#10241D]">
              {freeHostname ?? "Not assigned"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Always active and protected by SSL. Even if you disconnect a custom domain, your
              storefront stays reachable here.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {freeHostname ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => copyValue("subdomain", `https://${freeHostname}`)}
              >
                {copiedKey === "subdomain" ? (
                  <>
                    <Check className="mr-1.5 h-3.5 w-3.5" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="mr-1.5 h-3.5 w-3.5" /> Copy URL
                  </>
                )}
              </Button>
            ) : null}

            {canManage && freeSubdomainRecord && !freeSubdomainRecord.is_primary ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isPending && activeDomainId === freeSubdomainRecord.id}
                onClick={() =>
                  runDomainMutation(freeSubdomainRecord.id, setPrimaryDomainAction)
                }
              >
                Set as primary
              </Button>
            ) : null}

            {previewPath ? (
              <Link
                href={previewPath}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                View store <ExternalLink className="h-3 w-3 text-slate-400" />
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      {/* Vercel Provisioning Mode Notice */}
      <section
        className={`flex items-start gap-3 rounded-2xl border p-4 text-xs ${
          overview.vercelConfigured
            ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
            : "border-amber-200 bg-amber-50/70 text-amber-950"
        }`}
      >
        {overview.vercelConfigured ? (
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
        ) : (
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        )}
        <div>
          <p className="font-semibold">
            {overview.vercelConfigured
              ? "Automatic hosting & SSL verification enabled"
              : "Manual DNS & SSL provisioning mode"}
          </p>
          <p className="mt-0.5 leading-relaxed opacity-85">
            {overview.vercelConfigured
              ? "When you verify DNS ownership, Bizstorerify confirms routing and SSL certificate status directly through Vercel before marking a domain Connected."
              : "Automated hosting provisioning credentials are not configured in this environment. You can still register domains, inspect email DNS records, and verify DNS ownership, while final SSL status stays in SSL provisioning until confirmed via Vercel."}
          </p>
        </div>
      </section>

      {/* Add Custom Domain Form */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#10241D]">
              Connect an existing custom domain
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Supports root domains (e.g. <code className="font-mono">yourbusiness.com</code>) and
              subdomains (e.g. <code className="font-mono">www.yourbusiness.com</code>). Bizstorerify
              does not resell domains or host mailboxes in this phase.
            </p>
          </div>
          <span className="rounded-lg border border-slate-200 bg-[#F6F8F6] px-2.5 py-1 text-xs font-medium text-slate-700 tabular-nums">
            Plan: {overview.planName} · {customCount} / {overview.customDomainLimit} custom domains
          </span>
        </div>

        {!canManage ? (
          <Alert tone="info" className="mt-4">
            Only business owners and admins can add, verify, switch, or remove custom domains.
          </Alert>
        ) : overview.customDomainLimit <= 0 ? (
          <Alert tone="info" className="mt-4">
            Your current <strong>{overview.planName}</strong> plan includes the free Bizstorerify
            subdomain only.{" "}
            <Link href="/dashboard/billing" className="font-semibold underline">
              View plan details
            </Link>{" "}
            to connect custom domains.
          </Alert>
        ) : (
          <form onSubmit={handleAddDomain} className="mt-4 space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Label htmlFor="custom-domain-input">Domain name</Label>
                <Input
                  id="custom-domain-input"
                  name="hostname"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  disabled={isPending || atLimit}
                  value={hostnameInput}
                  onChange={(e) => setHostnameInput(e.target.value)}
                  placeholder="yourbusiness.com or www.yourbusiness.com"
                  className="mt-1.5 font-mono text-sm"
                  required
                />
              </div>
              <Button
                type="submit"
                disabled={isPending || atLimit || !hostnameInput.trim()}
                className="bg-[#13382C] hover:bg-[#1b4b3b] sm:h-10"
              >
                {isPending && !activeDomainId ? "Adding..." : "Add domain"}
              </Button>
            </div>
            {atLimit ? (
              <p className="text-xs text-amber-800">
                You have reached your {overview.planName} plan limit of{" "}
                {overview.customDomainLimit} custom{" "}
                {overview.customDomainLimit === 1 ? "domain" : "domains"}. Remove an unused domain
                or upgrade your plan to add another.
              </p>
            ) : (
              <p className="text-[11px] text-slate-500">
                Before adding, Bizstorerify scans existing MX/SPF/DKIM/DMARC records in read-only
                mode so you can confirm nothing affecting email is changed.
              </p>
            )}
          </form>
        )}
      </section>

      {/* Connected & Pending Custom Domains */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-[#10241D]">
            Custom domains ({overview.customDomains.length})
          </h2>
        </div>

        {overview.customDomains.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E3EFE8] text-[#13382C]">
              <Globe className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-[#10241D]">
              No custom domains connected yet
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
              Add a domain you already own above to generate ownership verification records and
              step-by-step instructions for Cloudflare, GoDaddy, Namecheap, or Hostinger.
            </p>
          </div>
        ) : (
          overview.customDomains.map((domain) => (
            <DomainCard
              key={domain.id}
              domain={domain}
              overview={overview}
              canManage={canManage}
              isExpanded={expandedDomainId === domain.id}
              selectedProvider={selectedProvider}
              copiedKey={copiedKey}
              isBusy={isPending && activeDomainId === domain.id}
              confirmRemove={confirmRemoveId === domain.id}
              confirmDisconnect={confirmDisconnectId === domain.id}
              onToggleExpand={() =>
                setExpandedDomainId((prev) => (prev === domain.id ? null : domain.id))
              }
              onSelectProvider={setSelectedProvider}
              onCopy={copyValue}
              onVerify={() => runDomainMutation(domain.id, verifyCustomDomainAction)}
              onSetPrimary={() => runDomainMutation(domain.id, setPrimaryDomainAction)}
              onRequestDisconnect={() => {
                setConfirmRemoveId(null);
                setConfirmDisconnectId(domain.id);
              }}
              onCancelDisconnect={() => setConfirmDisconnectId(null)}
              onConfirmDisconnect={() =>
                runDomainMutation(domain.id, disconnectDomainAction, () =>
                  setConfirmDisconnectId(null),
                )
              }
              onRequestRemove={() => {
                setConfirmDisconnectId(null);
                setConfirmRemoveId(domain.id);
              }}
              onCancelRemove={() => setConfirmRemoveId(null)}
              onConfirmRemove={() =>
                runDomainMutation(domain.id, removeCustomDomainAction, () =>
                  setConfirmRemoveId(null),
                )
              }
            />
          ))
        )}
      </section>
    </div>
  );
}

interface DomainCardProps {
  domain: StoreDomainRecord;
  overview: TenantDomainsOverview;
  canManage: boolean;
  isExpanded: boolean;
  selectedProvider: DnsProviderGuideId;
  copiedKey: string | null;
  isBusy: boolean;
  confirmRemove: boolean;
  confirmDisconnect: boolean;
  onToggleExpand: () => void;
  onSelectProvider: (id: DnsProviderGuideId) => void;
  onCopy: (key: string, value: string) => void;
  onVerify: () => void;
  onSetPrimary: () => void;
  onRequestDisconnect: () => void;
  onCancelDisconnect: () => void;
  onConfirmDisconnect: () => void;
  onRequestRemove: () => void;
  onCancelRemove: () => void;
  onConfirmRemove: () => void;
}

function DomainCard({
  domain,
  overview,
  canManage,
  isExpanded,
  selectedProvider,
  copiedKey,
  isBusy,
  confirmRemove,
  confirmDisconnect,
  onToggleExpand,
  onSelectProvider,
  onCopy,
  onVerify,
  onSetPrimary,
  onRequestDisconnect,
  onCancelDisconnect,
  onConfirmDisconnect,
  onRequestRemove,
  onCancelRemove,
  onConfirmRemove,
}: DomainCardProps) {
  const statusMeta = getDisplayStatusMeta(domain.display_status);
  const sslMeta = getSslStatusMeta(domain.ssl_status);
  const guides = domain.verification_token
    ? buildClientDnsGuides({
        hostname: domain.hostname,
        isRootDomain: domain.is_root_domain,
        verificationToken: domain.verification_token,
        verificationTxtHost: domain.verification_txt_host,
        targetIp: overview.targetIp,
        cnameTarget: overview.cnameTarget,
      })
    : [];
  const activeGuide = guides.find((g) => g.id === selectedProvider) ?? guides[0] ?? null;
  const emailSnapshot = domain.email_dns_snapshot_json ?? {};
  const protectedEmailRecords = Array.isArray(emailSnapshot.protectedRecords)
    ? emailSnapshot.protectedRecords
    : [];
  const emailWarnings = Array.isArray(emailSnapshot.warnings) ? emailSnapshot.warnings : [];
  const eligiblePrimary = isDomainEligibleForPrimary(domain.status) && !domain.is_primary;

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate font-mono text-base font-semibold text-[#10241D]">
                {domain.hostname}
              </span>
              <span
                className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
              >
                {statusMeta.label}
              </span>
              {domain.is_primary ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-[#13382C] px-2 py-0.5 text-[11px] font-medium text-white">
                  <Star className="h-3 w-3" /> Primary
                </span>
              ) : null}
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                {domain.is_root_domain ? "Root domain" : "Subdomain"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
              <span className={`font-medium ${sslMeta.textClass}`}>{sslMeta.label}</span>
              <span className="tabular-nums">
                Attempts: {domain.verification_attempts}
              </span>
              {domain.last_checked_at ? (
                <span className="tabular-nums">
                  Last checked: {new Date(domain.last_checked_at).toLocaleString()}
                </span>
              ) : null}
              <span>
                Email: {formatEmailProviderName(domain.email_provider_detected)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManage ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  disabled={isBusy}
                  onClick={onVerify}
                  className="bg-[#13382C] hover:bg-[#1b4b3b]"
                >
                  <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isBusy ? "animate-spin" : ""}`} />
                  {isBusy ? "Checking..." : "Verify DNS"}
                </Button>

                {eligiblePrimary ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isBusy}
                    onClick={onSetPrimary}
                  >
                    <Star className="mr-1.5 h-3.5 w-3.5" /> Set primary
                  </Button>
                ) : null}

                {domain.status !== "disconnected" ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isBusy}
                    onClick={onRequestDisconnect}
                  >
                    <Unplug className="mr-1.5 h-3.5 w-3.5" /> Disconnect
                  </Button>
                ) : null}

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isBusy}
                  onClick={onRequestRemove}
                  className="text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Remove
                </Button>
              </>
            ) : null}

            <button
              type="button"
              onClick={onToggleExpand}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {isExpanded ? (
                <>
                  Hide setup <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  DNS setup <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        </div>

        {/* Inline confirmation dialogs (no browser confirm dialog) */}
        {confirmDisconnect ? (
          <div className="mt-4 flex flex-col justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <p>
                Disconnect <strong>{domain.hostname}</strong>? Visitors will no longer reach your
                store through this domain until it is verified again. If it was primary, your free
                Bizstorerify subdomain becomes primary automatically. Your email records are never
                affected.
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={onCancelDisconnect}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={isBusy}
                onClick={onConfirmDisconnect}
                className="bg-amber-700 hover:bg-amber-800"
              >
                Confirm disconnect
              </Button>
            </div>
          </div>
        ) : null}

        {confirmRemove ? (
          <div className="mt-4 flex flex-col justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-950 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
              <p>
                Permanently remove <strong>{domain.hostname}</strong> from Bizstorerify? Remove any
                Bizstorerify TXT/A/CNAME records at your DNS host afterwards if no longer needed, but{" "}
                <strong>keep your MX, SPF, DKIM, and DMARC email records intact</strong>.
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={onCancelRemove}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={isBusy}
                onClick={onConfirmRemove}
                className="bg-rose-700 hover:bg-rose-800"
              >
                Confirm remove
              </Button>
            </div>
          </div>
        ) : null}

        {/* Error / Troubleshooting notice */}
        {domain.last_error ? (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
            <p className="font-semibold">Status note &amp; troubleshooting</p>
            <p className="mt-1 leading-relaxed">{domain.last_error}</p>
            <ul className="mt-2 list-disc space-y-0.5 pl-4 text-amber-900/90">
              <li>DNS changes usually propagate within 5–60 minutes, though global propagation can take up to 48 hours.</li>
              <li>On Cloudflare, make sure the Bizstorerify web record is set to DNS only (grey cloud) while verifying.</li>
              <li>Double-check that your provider did not duplicate the root domain name (e.g. <code className="font-mono">_bizstorerify-verify.{domain.hostname}.{domain.hostname}</code>).</li>
            </ul>
          </div>
        ) : null}
      </div>

      {/* Expandable DNS Instructions, Email Preservation & History */}
      {isExpanded ? (
        <div className="space-y-6 border-t border-slate-200 bg-[#F6F8F6]/70 p-5 sm:p-6">
          {/* Provider-specific DNS Guides */}
          {activeGuide ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-[#10241D]">
                  DNS configuration instructions
                </h3>
                <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="DNS provider">
                  {guides.map((guide) => {
                    const active = guide.id === activeGuide.id;
                    return (
                      <button
                        key={guide.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => onSelectProvider(guide.id)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                          active
                            ? "bg-[#13382C] text-white"
                            : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {guide.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <p className="text-xs text-slate-600">{activeGuide.summary}</p>

              {/* Required DNS Records Table */}
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full min-w-[620px] text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-medium text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5">Host / Name</th>
                      <th className="px-4 py-2.5">Value</th>
                      <th className="px-4 py-2.5">TTL</th>
                      <th className="px-4 py-2.5">Purpose</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeGuide.records.map((rec, idx) => {
                      const hostCopyKey = `${domain.id}-${activeGuide.id}-h-${idx}`;
                      const valCopyKey = `${domain.id}-${activeGuide.id}-v-${idx}`;
                      return (
                        <tr key={`${rec.recordType}-${idx}`}>
                          <td className="px-4 py-3 font-mono font-semibold text-[#13382C]">
                            {rec.recordType}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5">
                              <code className="font-mono text-slate-900">{rec.hostLabel}</code>
                              <button
                                type="button"
                                onClick={() => onCopy(hostCopyKey, rec.hostLabel.split(" ")[0] ?? rec.hostLabel)}
                                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                aria-label="Copy host name"
                              >
                                {copiedKey === hostCopyKey ? (
                                  <Check className="h-3 w-3 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5">
                              <code className="max-w-[260px] break-all font-mono text-slate-900">
                                {rec.value}
                              </code>
                              <button
                                type="button"
                                onClick={() => onCopy(valCopyKey, rec.value)}
                                className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                aria-label="Copy DNS value"
                              >
                                {copiedKey === valCopyKey ? (
                                  <Check className="h-3 w-3 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-slate-600">{rec.ttl}</td>
                          <td className="px-4 py-3 text-slate-600">
                            <p>{rec.purpose}</p>
                            {rec.proxyNote ? (
                              <p className="mt-1 font-medium text-amber-800">{rec.proxyNote}</p>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold text-[#10241D]">
                  Step-by-step ({activeGuide.label})
                </p>
                <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-slate-700">
                  {activeGuide.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
                <p className="mt-3 flex items-start gap-2 rounded-lg bg-[#EEF4F1] p-2.5 text-[11px] leading-relaxed text-[#13382C]">
                  <MailCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{activeGuide.emailWarning}</span>
                </p>
              </div>
            </div>
          ) : null}

          {/* Detected Business Email DNS Snapshot */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-[#10241D]">
                <MailCheck className="h-4 w-4 text-[#13382C]" />
                Protected email DNS snapshot
              </h3>
              <span className="rounded-md bg-[#E3EFE8] px-2 py-0.5 text-[11px] font-medium text-[#13382C]">
                {formatEmailProviderName(domain.email_provider_detected)}
              </span>
            </div>

            {protectedEmailRecords.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                No MX, SPF, DKIM, or DMARC records were detected during the last scan. If you set
                up business email later, Bizstorerify will continue to leave those records untouched.
              </p>
            ) : (
              <ul className="mt-3 space-y-1.5 font-mono text-[11px] text-slate-700">
                {protectedEmailRecords.map((rec, i) => (
                  <li
                    key={`${rec.type}-${rec.name}-${i}`}
                    className="break-all rounded-lg border border-slate-100 bg-[#F6F8F6] px-3 py-2"
                  >
                    {formatRecordSummary(rec)}
                  </li>
                ))}
              </ul>
            )}

            {emailWarnings.length > 0 ? (
              <ul className="mt-3 space-y-1 text-[11px] text-amber-800">
                {emailWarnings.map((w) => (
                  <li key={w} className="flex items-start gap-1.5">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                    <span>{w}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          {/* Recent Verification Attempts */}
          {Array.isArray(domain.recent_attempts) && domain.recent_attempts.length > 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-[#10241D]">
                <History className="h-4 w-4 text-slate-500" />
                Recent verification attempts
              </h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-xs">
                  <thead className="border-b border-slate-100 text-slate-500">
                    <tr>
                      <th className="pb-2 font-medium">Check</th>
                      <th className="pb-2 font-medium">Result</th>
                      <th className="pb-2 font-medium">Details</th>
                      <th className="pb-2 text-right font-medium">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {domain.recent_attempts.slice(0, 6).map((a) => (
                      <tr key={a.id}>
                        <td className="py-2 font-mono text-[11px] text-slate-700">
                          {a.check_type.replace(/_/g, " ")}
                        </td>
                        <td className="py-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-medium capitalize ${
                              a.result === "verified"
                                ? "bg-emerald-50 text-emerald-700"
                                : a.result === "pending"
                                  ? "bg-amber-50 text-amber-700"
                                  : "bg-rose-50 text-rose-700"
                            }`}
                          >
                            {a.result}
                          </span>
                        </td>
                        <td className="py-2 text-slate-600">
                          {a.error_message || "Passed"}
                        </td>
                        <td className="py-2 text-right text-[11px] text-slate-400 tabular-nums">
                          {new Date(a.created_at).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
