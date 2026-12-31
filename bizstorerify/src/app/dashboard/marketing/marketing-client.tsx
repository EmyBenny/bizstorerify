"use client";

import { useActionState, useState, useTransition } from "react";
import { CheckCircle2, Copy, Download, ExternalLink, Send, XCircle } from "lucide-react";
import { minorToEditableMajor } from "@/lib/catalog/pricing";
import { buildSocialShareLinks, buildUtmUrl } from "@/lib/marketing/social";
import {
  dispatchMarketingCampaignAction,
  saveMarketingCampaignAction,
  saveMarketingSettingsAction,
} from "@/modules/marketing/actions";
import type {
  ExtendedCouponRecord,
  MarketingCampaignRecord,
  MarketingSettingsView,
} from "@/types/phase10";

interface MarketingClientProps {
  tenantId: string;
  businessName: string;
  baseCurrency: string;
  storeBaseUrl: string;
  settings: MarketingSettingsView;
  campaigns: MarketingCampaignRecord[];
  coupons: ExtendedCouponRecord[];
  canManageCampaigns: boolean;
  canManageIntegrations: boolean;
  canExport: boolean;
}

export function MarketingClient({
  tenantId,
  businessName,
  baseCurrency,
  storeBaseUrl,
  settings,
  campaigns,
  coupons,
  canManageCampaigns,
  canManageIntegrations,
  canExport,
}: MarketingClientProps) {
  const [campaignState, campaignAction, campaignPending] = useActionState(
    saveMarketingCampaignAction,
    null,
  );
  const [settingsState, settingsAction, settingsPending] = useActionState(
    saveMarketingSettingsAction,
    null,
  );
  const [dispatchFeedback, setDispatchFeedback] = useState<{ ok: boolean; message?: string } | null>(
    null,
  );
  const [isDispatching, startDispatch] = useTransition();

  const [channel, setChannel] = useState<"email" | "whatsapp" | "social">("email");
  const [audienceSegment, setAudienceSegment] = useState("all_opted_in");

  // Social & UTM link builder state
  const [utmSource, setUtmSource] = useState("instagram");
  const [utmMedium, setUtmMedium] = useState("social");
  const [utmCampaign, setUtmCampaign] = useState("store-launch");
  const [copied, setCopied] = useState(false);

  const trackedUrl = buildUtmUrl({
    baseUrl: storeBaseUrl,
    source: utmSource,
    medium: utmMedium,
    campaign: utmCampaign,
  });
  const socialLinks = buildSocialShareLinks({
    url: trackedUrl,
    title: `Shop ${businessName}`,
  });

  function handleDispatch(campaignId: string) {
    setDispatchFeedback(null);
    const fd = new FormData();
    fd.set("tenantId", tenantId);
    fd.set("campaignId", campaignId);
    fd.set("baseCurrency", baseCurrency);
    startDispatch(async () => {
      const res = await dispatchMarketingCampaignAction(fd);
      setDispatchFeedback({ ok: res.ok, message: res.message ?? (res.ok ? "Campaign sent." : "Failed to send.") });
    });
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(trackedUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Provider status strip */}
      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-900">Email delivery</h2>
            {settings.emailProviderConfigured ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                <CheckCircle2 className="h-3 w-3" /> Configured
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                <XCircle className="h-3 w-3" /> Not configured
              </span>
            )}
          </div>
          <p className="mt-2 text-xs text-slate-600">
            {settings.emailProviderConfigured
              ? "Server-side email provider is ready for opted-in customer campaigns with unsubscribe links."
              : "Set TRANSACTIONAL_EMAIL_API_KEY (or RESEND_API_KEY) and TRANSACTIONAL_EMAIL_FROM on the server. Drafts can be saved now, and no emails are sent while disconnected."}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-900">WhatsApp Business API</h2>
            {settings.whatsappConfigured ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                <CheckCircle2 className="h-3 w-3" /> Connected
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                <XCircle className="h-3 w-3" /> Not connected
              </span>
            )}
          </div>
          <p className="mt-2 text-xs text-slate-600">
            Uses the official Meta WhatsApp Business Cloud API with approved templates only. Never asks for personal WhatsApp passwords.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-900">Social &amp; UTM links</h2>
            <span className="inline-flex items-center gap-1 rounded-md bg-[#E3EFE8] px-2 py-0.5 text-[11px] font-medium text-[#13382C]">
              Ready
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-600">
            Generate UTM-tracked storefront links and share directly to WhatsApp, X, Facebook, or LinkedIn.
          </p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Campaign Creator */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Create campaign</h2>
            {canExport ? (
              // eslint-disable-next-line @next/next/no-html-link-for-pages
              <a
                href="/api/exports/campaigns"
                download
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3 w-3" />
                Export CSV
              </a>
            ) : null}
          </div>

          <form action={campaignAction} className="mt-4 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="tenantId" value={tenantId} />

            <label className="text-xs font-medium text-slate-700 sm:col-span-2">
              Campaign name
              <input
                type="text"
                name="name"
                required
                placeholder="Weekend Restock Offer"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>

            <label className="text-xs font-medium text-slate-700">
              Channel
              <select
                name="channel"
                value={channel}
                onChange={(e) => setChannel(e.target.value as typeof channel)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="email">Email (opted-in customers)</option>
                <option value="whatsapp">WhatsApp Business (template)</option>
                <option value="social">Social / UTM tracking</option>
              </select>
            </label>

            <label className="text-xs font-medium text-slate-700">
              Campaign type
              <select
                name="campaignType"
                defaultValue="promotional"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="promotional">Promotional</option>
                <option value="product_announcement">Product announcement</option>
                <option value="coupon_promo">Coupon promotion</option>
                <option value="abandoned_cart">Abandoned cart follow-up</option>
                <option value="announcement">Store announcement</option>
              </select>
            </label>

            <label className="text-xs font-medium text-slate-700">
              Audience segment
              <select
                name="audienceSegment"
                value={audienceSegment}
                onChange={(e) => setAudienceSegment(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="all_opted_in">All opted-in customers</option>
                <option value="new">New customers</option>
                <option value="returning">Returning customers</option>
                <option value="high_value">High-value customers</option>
                <option value="frequent_buyer">Frequent buyers</option>
                <option value="inactive">Inactive customers</option>
                <option value="custom_tag">Custom tag</option>
              </select>
            </label>

            {audienceSegment === "custom_tag" ? (
              <label className="text-xs font-medium text-slate-700">
                Customer tag
                <input
                  type="text"
                  name="audienceTag"
                  placeholder="vip"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </label>
            ) : (
              <label className="text-xs font-medium text-slate-700">
                Linked coupon (optional)
                <select
                  name="discountCode"
                  defaultValue=""
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                >
                  <option value="">None</option>
                  {coupons.filter((c) => c.isActive).map((c) => (
                    <option key={c.id} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {channel === "email" ? (
              <label className="text-xs font-medium text-slate-700 sm:col-span-2">
                Email subject
                <input
                  type="text"
                  name="subject"
                  required
                  placeholder="Fresh arrivals are live — save 10% today"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </label>
            ) : null}

            {channel === "whatsapp" ? (
              <label className="text-xs font-medium text-slate-700 sm:col-span-2">
                Approved WhatsApp template name
                <input
                  type="text"
                  name="whatsappTemplateName"
                  defaultValue={settings.whatsappTemplateName ?? ""}
                  placeholder="store_promo_update"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </label>
            ) : null}

            <label className="text-xs font-medium text-slate-700 sm:col-span-2">
              Message body
              <textarea
                name="bodyText"
                required
                rows={4}
                placeholder="Write a clear message for your customers..."
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>

            <label className="text-xs font-medium text-slate-700">
              Schedule date (optional)
              <input
                type="datetime-local"
                name="scheduledAt"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>

            <label className="text-xs font-medium text-slate-700">
              UTM campaign slug (optional)
              <input
                type="text"
                name="utmCampaign"
                placeholder="weekend-restock"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono"
              />
            </label>

            {campaignState ? (
              <p className={`text-xs sm:col-span-2 ${campaignState.ok ? "text-emerald-700" : "text-rose-700"}`}>
                {campaignState.message}
              </p>
            ) : null}

            {canManageCampaigns ? (
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={campaignPending}
                  className="rounded-xl bg-[#13382C] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#1E4B3B] disabled:opacity-60"
                >
                  {campaignPending ? "Saving..." : "Save campaign"}
                </button>
              </div>
            ) : null}
          </form>
        </section>

        {/* Social & UTM Builder */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Social share &amp; UTM builder</h2>
          <p className="mt-1 text-xs text-slate-500">
            Track traffic from social posts directly in Bizstorerify Analytics.
          </p>

          <div className="mt-4 space-y-3 text-xs">
            <label className="block font-medium text-slate-700">
              Source
              <input
                type="text"
                value={utmSource}
                onChange={(e) => setUtmSource(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
              />
            </label>
            <label className="block font-medium text-slate-700">
              Medium
              <input
                type="text"
                value={utmMedium}
                onChange={(e) => setUtmMedium(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
              />
            </label>
            <label className="block font-medium text-slate-700">
              Campaign
              <input
                type="text"
                value={utmCampaign}
                onChange={(e) => setUtmCampaign(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
              />
            </label>

            <div className="rounded-xl bg-[#F6F8F6] p-2.5">
              <p className="break-all font-mono text-[11px] text-slate-700">{trackedUrl}</p>
              <button
                type="button"
                onClick={handleCopy}
                className="mt-2 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
              >
                <Copy className="h-3 w-3" />
                {copied ? "Copied!" : "Copy link"}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              {[
                { label: "WhatsApp", href: socialLinks.whatsapp },
                { label: "X / Twitter", href: socialLinks.x },
                { label: "Facebook", href: socialLinks.facebook },
                { label: "LinkedIn", href: socialLinks.linkedin },
              ].map((s) => (
                <a
                  key={s.label}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 px-2.5 py-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  {s.label}
                  <ExternalLink className="h-3 w-3" />
                </a>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Campaigns List */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">Campaign history</h2>
        {dispatchFeedback ? (
          <p
            className={`mt-2 rounded-xl px-3 py-2 text-xs ${
              dispatchFeedback.ok
                ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {dispatchFeedback.message}
          </p>
        ) : null}

        {campaigns.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            No campaigns created yet. Create your first draft above.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-4 font-medium">Campaign</th>
                  <th className="py-2 pr-4 font-medium">Channel</th>
                  <th className="py-2 pr-4 font-medium">Audience</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 pr-4 text-right font-medium">Delivered / Failed</th>
                  <th className="py-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {campaigns.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 pr-4">
                      <p className="font-medium text-slate-900">{c.name}</p>
                      {c.lastError ? (
                        <p className="mt-0.5 text-[11px] text-rose-700">{c.lastError}</p>
                      ) : null}
                    </td>
                    <td className="py-2.5 pr-4 capitalize text-slate-700">{c.channel}</td>
                    <td className="py-2.5 pr-4 capitalize text-slate-600">
                      {c.audienceSegment.replace("_", " ")}
                      {c.audienceTag ? ` (#${c.audienceTag})` : ""}
                    </td>
                    <td className="py-2.5 pr-4">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium capitalize text-slate-700">
                        {c.status}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums text-slate-700">
                      {c.deliveredCount} / {c.failedCount}
                    </td>
                    <td className="py-2.5 text-right">
                      {canManageCampaigns && c.channel !== "social" && c.status !== "sent" ? (
                        <button
                          type="button"
                          disabled={isDispatching}
                          onClick={() => handleDispatch(c.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#13382C] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#1E4B3B] disabled:opacity-60"
                        >
                          <Send className="h-3 w-3" />
                          Send
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Integration & Segmentation Settings */}
      {canManageIntegrations ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            Marketing settings &amp; WhatsApp Business API
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Configure abandonment timing, customer segment thresholds, email sender identity, and encrypted official Meta WhatsApp Business credentials.
          </p>

          <form action={settingsAction} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input type="hidden" name="tenantId" value={tenantId} />

            <label className="text-xs font-medium text-slate-700">
              Abandonment delay (minutes)
              <input
                type="number"
                name="abandonmentThresholdMinutes"
                min={15}
                max={10080}
                defaultValue={settings.abandonmentThresholdMinutes}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>

            <label className="text-xs font-medium text-slate-700">
              High-value spend ({baseCurrency})
              <input
                type="text"
                name="highValueThresholdMajor"
                defaultValue={minorToEditableMajor(settings.highValueThresholdMinor)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>

            <label className="text-xs font-medium text-slate-700">
              Inactive customer (days)
              <input
                type="number"
                name="inactiveDaysThreshold"
                min={7}
                max={365}
                defaultValue={settings.inactiveDaysThreshold}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>

            <label className="text-xs font-medium text-slate-700">
              Frequent buyer (min orders)
              <input
                type="number"
                name="frequentBuyerMinOrders"
                min={2}
                max={100}
                defaultValue={settings.frequentBuyerMinOrders}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>

            <label className="text-xs font-medium text-slate-700 sm:col-span-2">
              Email sender display name
              <input
                type="text"
                name="emailSenderName"
                defaultValue={settings.emailSenderName ?? businessName}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>

            <label className="text-xs font-medium text-slate-700 sm:col-span-2">
              Email reply-to address
              <input
                type="email"
                name="emailReplyTo"
                defaultValue={settings.emailReplyTo ?? ""}
                placeholder="hello@yourstore.com"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>

            <div className="rounded-xl border border-slate-200 bg-[#F6F8F6] p-4 sm:col-span-2 lg:col-span-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <input
                    type="checkbox"
                    name="whatsappEnabled"
                    defaultChecked={settings.whatsappEnabled}
                    className="h-4 w-4 rounded border-slate-300 text-[#13382C]"
                  />
                  Enable official Meta WhatsApp Business Cloud API
                </label>
                {!settings.encryptionConfigured ? (
                  <span className="text-[11px] font-medium text-amber-800">
                    Server encryption key not configured yet
                  </span>
                ) : null}
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="text-xs text-slate-700">
                  Phone Number ID
                  <input
                    type="text"
                    name="whatsappPhoneNumberId"
                    defaultValue={settings.whatsappPhoneNumberId ?? ""}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                  />
                </label>
                <label className="text-xs text-slate-700">
                  Business Account ID
                  <input
                    type="text"
                    name="whatsappBusinessAccountId"
                    defaultValue={settings.whatsappBusinessAccountId ?? ""}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                  />
                </label>
                <label className="text-xs text-slate-700">
                  Default template name
                  <input
                    type="text"
                    name="whatsappTemplateName"
                    defaultValue={settings.whatsappTemplateName ?? ""}
                    placeholder="promo_update"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                  />
                </label>
                <label className="text-xs text-slate-700">
                  Access Token {settings.whatsappHasAccessToken ? "(saved)" : ""}
                  <input
                    type="password"
                    name="whatsappAccessToken"
                    autoComplete="new-password"
                    placeholder={settings.whatsappHasAccessToken ? "Leave blank to keep" : "EAA..."}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                </label>
              </div>
            </div>

            {settingsState ? (
              <p className={`text-xs sm:col-span-2 lg:col-span-4 ${settingsState.ok ? "text-emerald-700" : "text-rose-700"}`}>
                {settingsState.message}
              </p>
            ) : null}

            <div className="sm:col-span-2 lg:col-span-4">
              <button
                type="submit"
                disabled={settingsPending}
                className="rounded-xl bg-[#13382C] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#1E4B3B] disabled:opacity-60"
              >
                {settingsPending ? "Saving..." : "Save marketing settings"}
              </button>
            </div>
          </form>
        </section>
      ) : null}
    </div>
  );
}
