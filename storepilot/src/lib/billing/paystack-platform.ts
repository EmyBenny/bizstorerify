import "server-only";
import crypto from "node:crypto";
import { PaystackProvider, verifyPaystackSignature } from "@/lib/payments/paystack";

/**
 * Bizstorerify PLATFORM Paystack configuration.
 * Completely isolated from merchant store Paystack keys in merchant_payment_settings.
 * Merchant sales never flow through this client or become Bizstorerify SaaS revenue.
 */
export function getPlatformPaystackSecretKey(): string | null {
  const key =
    process.env.PAYSTACK_PLATFORM_SECRET_KEY?.trim() ||
    process.env.PAYSTACK_SECRET_KEY?.trim() ||
    "";
  if (!key || key.length < 10) return null;
  return key;
}

export function getPlatformPaystackWebhookSecret(): string | null {
  const secret =
    process.env.PAYSTACK_WEBHOOK_SECRET?.trim() ||
    process.env.PAYSTACK_PLATFORM_SECRET_KEY?.trim() ||
    process.env.PAYSTACK_SECRET_KEY?.trim() ||
    "";
  if (!secret || secret.length < 10) return null;
  return secret;
}

export function isPlatformPaystackConfigured(): boolean {
  return Boolean(getPlatformPaystackSecretKey());
}

export function createPlatformPaystackProvider(fetchImpl?: typeof fetch): PaystackProvider {
  const secretKey = getPlatformPaystackSecretKey();
  if (!secretKey) {
    throw new Error(
      "Platform Paystack billing credentials are not configured in this environment.",
    );
  }
  return new PaystackProvider({
    secretKey,
    fetchImpl,
  });
}

export function verifyPlatformPaystackWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
): boolean {
  const secret = getPlatformPaystackWebhookSecret();
  if (!secret) return false;
  return verifyPaystackSignature(rawBody, signatureHeader, secret);
}

/**
 * Generates a unique, traceable Bizstorerify SaaS subscription payment reference
 * clearly prefixed with SP-SUB- to distinguish from merchant order references.
 */
export function generateSubscriptionPaymentReference(planCode: string): string {
  const cleanCode = planCode.replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, 8) || "PLAN";
  const stamp = Date.now().toString(36).toUpperCase();
  const nonce = crypto.randomBytes(6).toString("hex").toUpperCase();
  return `SP-SUB-${cleanCode}-${stamp}-${nonce}`;
}
