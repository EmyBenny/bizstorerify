import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export function isEmailProviderConfigured(): boolean {
  const apiKey =
    process.env.TRANSACTIONAL_EMAIL_API_KEY?.trim() ||
    process.env.RESEND_API_KEY?.trim();
  const fromAddress =
    process.env.TRANSACTIONAL_EMAIL_FROM?.trim() ||
    process.env.EMAIL_FROM_ADDRESS?.trim();
  return Boolean(apiKey && fromAddress);
}

export interface SubscriptionNoticeInput {
  tenantId: string;
  recipientUserId: string;
  recipientEmail?: string | null;
  eventType: string;
  title: string;
  body: string;
  actionUrl?: string;
}

/**
 * Persists an in-app notification in public.notifications and optionally sends
 * a transactional email ONLY when email provider credentials are configured.
 * Never claims an email was sent when no provider is configured.
 */
export async function sendSubscriptionNotification(
  input: SubscriptionNoticeInput,
): Promise<{ inAppCreated: boolean; emailSent: boolean; emailReason: string }> {
  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("notifications").insert({
    tenant_id: input.tenantId,
    recipient_user_id: input.recipientUserId,
    event_type: input.eventType,
    title: input.title.slice(0, 160),
    body: input.body.slice(0, 500),
    action_url: input.actionUrl ?? "/dashboard/settings/billing",
  });

  const inAppCreated = !error;

  const apiKey =
    process.env.TRANSACTIONAL_EMAIL_API_KEY?.trim() ||
    process.env.RESEND_API_KEY?.trim();
  const fromAddress =
    process.env.TRANSACTIONAL_EMAIL_FROM?.trim() ||
    process.env.EMAIL_FROM_ADDRESS?.trim();
  if (!apiKey || !fromAddress) {
    return {
      inAppCreated,
      emailSent: false,
      emailReason: "email_provider_not_configured",
    };
  }

  if (!input.recipientEmail) {
    return {
      inAppCreated,
      emailSent: false,
      emailReason: "missing_recipient_email",
    };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [input.recipientEmail],
        subject: input.title,
        text: input.body,
      }),
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });

    if (!res.ok) {
      return {
        inAppCreated,
        emailSent: false,
        emailReason: `provider_http_${res.status}`,
      };
    }

    return {
      inAppCreated,
      emailSent: true,
      emailReason: "sent",
    };
  } catch {
    return {
      inAppCreated,
      emailSent: false,
      emailReason: "provider_network_error",
    };
  }
}
