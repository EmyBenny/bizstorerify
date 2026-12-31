"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import {
  manageReservedSubdomainAction,
  updatePlatformSettingsAction,
} from "@/modules/super-admin/actions";

export function PlatformSettingsClient({
  settings,
  reservedSubdomains,
  platformAdmins,
  auditLogs,
}: {
  settings: Record<string, unknown>;
  reservedSubdomains: Array<{ label: string; reason: string; created_at: string }>;
  platformAdmins: Array<{
    user_id: string;
    role: string;
    mfa_required: boolean;
    is_active: boolean;
    created_at: string;
  }>;
  auditLogs: Array<{
    id: string;
    actor_type: string;
    actor_id: string | null;
    action: string;
    resource_type: string;
    resource_id: string | null;
    created_at: string;
  }>;
}) {
  const router = useRouter();
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const subSettings = (settings.subscription_settings ?? {}) as Record<string, unknown>;
  const featureFlags = (settings.feature_flags ?? {}) as Record<string, unknown>;
  const notifSettings = (settings.notification_settings ?? {}) as Record<string, unknown>;

  function saveSettings(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    for (const field of [
      "autoSuspendEnabled",
      "allowSelfServiceUpgrades",
      "customDomainsEnabled",
      "aiFeaturesEnabled",
      "emailRemindersEnabled",
    ]) {
      const checked = (form.elements.namedItem(field) as HTMLInputElement | null)?.checked;
      fd.set(field, checked ? "true" : "false");
    }

    startTransition(async () => {
      const res = await updatePlatformSettingsAction(fd);
      setFeedback({ tone: res.ok ? "success" : "error", text: res.message });
      if (res.ok) router.refresh();
    });
  }

  function handleSubdomain(operation: "add" | "remove", label?: string, reason?: string) {
    const fd = new FormData();
    fd.set("operation", operation);
    fd.set("label", label ?? "");
    if (reason) fd.set("reason", reason);
    startTransition(async () => {
      const res = await manageReservedSubdomainAction(fd);
      setFeedback({ tone: res.ok ? "success" : "error", text: res.message });
      if (res.ok) router.refresh();
    });
  }

  return (
    <div className="space-y-8 text-xs">
      {feedback ? (
        <Alert
          tone={feedback.tone}
          className={
            feedback.tone === "success"
              ? "border-emerald-800 bg-emerald-950/60 text-emerald-200"
              : "border-red-900/60 bg-red-950/60 text-red-200"
          }
        >
          {feedback.text}
        </Alert>
      ) : null}

      <form
        onSubmit={saveSettings}
        className="space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-5"
      >
        <h2 className="text-sm font-semibold text-white">General, Lifecycle &amp; Flags</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="space-y-1">
            <span className="text-slate-400">Platform name</span>
            <input
              name="platformName"
              defaultValue={String(settings.platform_name ?? "Bizstorerify")}
              className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Platform owner</span>
            <input
              name="platformOwner"
              defaultValue={String(settings.platform_owner ?? "Benny Digital Access")}
              className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Default currency</span>
            <input
              name="defaultCurrency"
              defaultValue={String(settings.default_currency ?? "NGN")}
              className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 font-mono uppercase text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Platform logo URL</span>
            <input
              name="platformLogoUrl"
              defaultValue={String(settings.platform_logo_url ?? "")}
              placeholder="https://..."
              className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Support email</span>
            <input
              name="supportEmail"
              type="email"
              defaultValue={String(settings.support_email ?? "support@bizstorerify.com")}
              className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Support phone</span>
            <input
              name="supportPhone"
              defaultValue={String(settings.support_phone ?? "")}
              className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Grace period days</span>
            <input
              name="gracePeriodDays"
              type="number"
              defaultValue={Number(subSettings.grace_period_days ?? 7)}
              className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Suspension window days</span>
            <input
              name="suspensionDays"
              type="number"
              defaultValue={Number(subSettings.suspension_days ?? 30)}
              className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Subdomain reservation days</span>
            <input
              name="subdomainReservationDays"
              type="number"
              defaultValue={Number(subSettings.subdomain_reservation_days ?? 90)}
              className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
            />
          </label>
        </div>
        <label className="block max-w-sm space-y-1">
          <span className="text-slate-400">Internal billing alerts email</span>
          <input
            name="billingAlertsEmail"
            type="email"
            defaultValue={String(notifSettings.billing_alerts_email ?? "")}
            className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
          />
        </label>
        <div className="flex flex-wrap gap-4 pt-1 text-slate-300">
          <label className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              name="autoSuspendEnabled"
              defaultChecked={subSettings.auto_suspend_enabled !== false}
            />
            <span>Auto-suspend overdue stores</span>
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              name="allowSelfServiceUpgrades"
              defaultChecked={subSettings.allow_self_service_upgrades !== false}
            />
            <span>Self-service plan upgrades</span>
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              name="customDomainsEnabled"
              defaultChecked={featureFlags.custom_domains_enabled !== false}
            />
            <span>Custom domains enabled</span>
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              name="aiFeaturesEnabled"
              defaultChecked={Boolean(featureFlags.ai_features_enabled)}
            />
            <span>AI features enabled</span>
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              name="emailRemindersEnabled"
              defaultChecked={notifSettings.email_reminders_enabled !== false}
            />
            <span>Email reminders enabled</span>
          </label>
        </div>
        <button
          type="submit"
          disabled={isPending}
          className="h-9 rounded-lg bg-emerald-600 px-4 font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
        >
          Save platform settings
        </button>
      </form>

      {/* Reserved Subdomains */}
      <section className="space-y-3 rounded-xl border border-slate-800 bg-slate-900 p-5">
        <h2 className="text-sm font-semibold text-white">
          Reserved subdomains ({reservedSubdomains.length})
        </h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            handleSubdomain(
              "add",
              String(fd.get("label") ?? ""),
              String(fd.get("reason") ?? ""),
            );
            e.currentTarget.reset();
          }}
          className="flex flex-wrap gap-2"
        >
          <input
            name="label"
            required
            placeholder="subdomain"
            className="h-9 rounded-lg border border-slate-700 bg-slate-950 px-3 font-mono text-white"
          />
          <input
            name="reason"
            placeholder="Reason"
            className="h-9 flex-1 min-w-[180px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
          />
          <button
            type="submit"
            disabled={isPending}
            className="h-9 rounded-lg bg-emerald-600 px-4 font-medium text-white hover:bg-emerald-500"
          >
            Reserve
          </button>
        </form>
        <div className="flex flex-wrap gap-2 pt-2">
          {reservedSubdomains.slice(0, 80).map((s) => (
            <span
              key={s.label}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-300"
            >
              {s.label}
              <button
                type="button"
                onClick={() => handleSubdomain("remove", s.label)}
                className="text-slate-500 hover:text-rose-400"
                aria-label={`Remove ${s.label}`}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      </section>

      {/* Platform Admins (Protected Read-only view) */}
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
        <h2 className="text-sm font-semibold text-white">Platform administrators</h2>
        <p className="mt-1 text-slate-400">
          Platform admin roles are managed strictly through protected administrative database
          procedures. Merchant registration never grants platform admin access.
        </p>
        <ul className="mt-3 divide-y divide-slate-800">
          {platformAdmins.map((a) => (
            <li key={a.user_id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <span className="font-mono text-slate-300">{a.user_id}</span>
              <span className="text-slate-400">
                {a.role} · MFA {a.mfa_required ? "required" : "optional"} ·{" "}
                {a.is_active ? "active" : "inactive"}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Recent Audit Logs */}
      <section className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900 p-5">
        <h2 className="text-sm font-semibold text-white">Platform activity logs</h2>
        <table className="mt-3 w-full min-w-[600px] text-left">
          <thead className="border-b border-slate-800 text-slate-400">
            <tr>
              <th className="pb-2 font-medium">Action</th>
              <th className="pb-2 font-medium">Actor</th>
              <th className="pb-2 font-medium">Resource</th>
              <th className="pb-2 text-right font-medium">Time</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {auditLogs.map((l) => (
              <tr key={l.id}>
                <td className="py-2 font-mono text-emerald-300">{l.action}</td>
                <td className="py-2 text-slate-300">{l.actor_type}</td>
                <td className="py-2 text-slate-400">{l.resource_type}</td>
                <td className="py-2 text-right text-slate-400 tabular-nums">
                  {new Date(l.created_at).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
