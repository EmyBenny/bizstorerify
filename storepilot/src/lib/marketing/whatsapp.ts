import "server-only";

export interface WhatsAppBusinessConfig {
  enabled: boolean;
  phoneNumberId: string | null;
  accessToken: string | null;
  templateName: string | null;
}

export interface WhatsAppSendResult {
  sent: boolean;
  status: "sent" | "failed" | "provider_not_configured";
  providerMessageId?: string;
  error?: string;
}

export function isWhatsAppBusinessConfigured(config: WhatsAppBusinessConfig): boolean {
  return Boolean(
    config.enabled &&
      config.phoneNumberId?.trim() &&
      config.accessToken?.trim(),
  );
}

/**
 * Normalizes a phone number to digits-only international format expected by Meta Cloud API.
 */
export function normalizeWhatsAppPhone(raw: string): string | null {
  const digits = raw.replace(/[^\d]/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  return digits;
}

/**
 * Sends a WhatsApp Business Platform approved template message via the official Meta Graph API.
 * Uses only official Business API credentials (encrypted server-side). Never uses personal passwords
 * or unofficial automation, and never reports sent when disconnected.
 */
export async function sendWhatsAppTemplateMessage(params: {
  config: WhatsAppBusinessConfig;
  recipientPhone: string;
  templateName: string;
  languageCode?: string;
  bodyParameters?: string[];
}): Promise<WhatsAppSendResult> {
  if (!isWhatsAppBusinessConfigured(params.config)) {
    return {
      sent: false,
      status: "provider_not_configured",
      error: "Official WhatsApp Business API credentials are not configured.",
    };
  }

  const normalizedPhone = normalizeWhatsAppPhone(params.recipientPhone);
  if (!normalizedPhone) {
    return {
      sent: false,
      status: "failed",
      error: "Recipient phone number is not valid for WhatsApp.",
    };
  }

  const phoneNumberId = params.config.phoneNumberId!.trim();
  const accessToken = params.config.accessToken!.trim();
  const templateName = params.templateName.trim();
  if (!templateName) {
    return {
      sent: false,
      status: "failed",
      error: "An approved WhatsApp Business template name is required.",
    };
  }

  const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`;

  const components =
    params.bodyParameters && params.bodyParameters.length > 0
      ? [
          {
            type: "body",
            parameters: params.bodyParameters.map((text) => ({
              type: "text",
              text: text.slice(0, 500),
            })),
          },
        ]
      : undefined;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: normalizedPhone,
        type: "template",
        template: {
          name: templateName,
          language: { code: params.languageCode ?? "en_US" },
          ...(components ? { components } : {}),
        },
      }),
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });

    const json = (await res.json().catch(() => null)) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    } | null;

    if (!res.ok) {
      return {
        sent: false,
        status: "failed",
        error: json?.error?.message || `WhatsApp Cloud API returned HTTP ${res.status}.`,
      };
    }

    return {
      sent: true,
      status: "sent",
      providerMessageId: json?.messages?.[0]?.id,
    };
  } catch {
    return {
      sent: false,
      status: "failed",
      error: "Network error while contacting Meta WhatsApp Cloud API.",
    };
  }
}
