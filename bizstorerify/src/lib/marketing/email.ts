import "server-only";

export function isMarketingEmailConfigured(): boolean {
  const apiKey =
    process.env.TRANSACTIONAL_EMAIL_API_KEY?.trim() ||
    process.env.RESEND_API_KEY?.trim();
  const fromAddress =
    process.env.TRANSACTIONAL_EMAIL_FROM?.trim() ||
    process.env.EMAIL_FROM_ADDRESS?.trim();
  return Boolean(apiKey && fromAddress);
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface SendMarketingEmailInput {
  to: string;
  subject: string;
  bodyText: string;
  senderName?: string | null;
  replyTo?: string | null;
  unsubscribeUrl?: string | null;
}

export interface MarketingDispatchResult {
  sent: boolean;
  status: "sent" | "failed" | "provider_not_configured";
  providerMessageId?: string;
  error?: string;
}

/**
 * Sends a single marketing email via Resend ONLY when provider keys are configured.
 * Never claims an email was sent when unconfigured or when the provider fails.
 */
export async function sendMarketingEmail(
  input: SendMarketingEmailInput,
): Promise<MarketingDispatchResult> {
  const apiKey =
    process.env.TRANSACTIONAL_EMAIL_API_KEY?.trim() ||
    process.env.RESEND_API_KEY?.trim();
  const fromAddress =
    process.env.TRANSACTIONAL_EMAIL_FROM?.trim() ||
    process.env.EMAIL_FROM_ADDRESS?.trim();

  if (!apiKey || !fromAddress) {
    return {
      sent: false,
      status: "provider_not_configured",
      error: "Email provider is not configured on this server (missing API key or sender address).",
    };
  }

  const from = input.senderName?.trim()
    ? `${input.senderName.trim().replace(/[<>"]/g, "")} <${fromAddress}>`
    : fromAddress;

  const textFooter = input.unsubscribeUrl
    ? `\n\n---\nUnsubscribe from marketing emails: ${input.unsubscribeUrl}`
    : "";
  const htmlBody = `<div style="font-family:system-ui,sans-serif;line-height:1.5;color:#10241d">${escapeHtml(
    input.bodyText,
  ).replace(/\n/g, "<br/>")}${
    input.unsubscribeUrl
      ? `<hr style="margin:24px 0;border:none;border-top:1px solid #e2e8f0"/><p style="font-size:12px;color:#64748b">You received this message because you opted in to store updates. <a href="${escapeHtml(
          input.unsubscribeUrl,
        )}">Unsubscribe</a></p>`
      : ""
  }</div>`;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject.slice(0, 180),
        text: `${input.bodyText}${textFooter}`,
        html: htmlBody,
        reply_to: input.replyTo?.trim() || undefined,
        headers: input.unsubscribeUrl
          ? { "List-Unsubscribe": `<${input.unsubscribeUrl}>` }
          : undefined,
      }),
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });

    const json = (await res.json().catch(() => null)) as { id?: string; message?: string } | null;
    if (!res.ok) {
      return {
        sent: false,
        status: "failed",
        error: json?.message || `Email provider responded with HTTP ${res.status}.`,
      };
    }

    return {
      sent: true,
      status: "sent",
      providerMessageId: json?.id ? String(json.id) : undefined,
    };
  } catch {
    return {
      sent: false,
      status: "failed",
      error: "Network error while contacting the email provider.",
    };
  }
}
