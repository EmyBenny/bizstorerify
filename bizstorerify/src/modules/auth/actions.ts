"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getPublicEnv, isSupabaseConfigured } from "@/config/env";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { sanitizeNextPath } from "@/lib/security/redirect";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from "@/modules/auth/schemas";
import type { ActionResult } from "@/types/auth";

export type AuthActionState = ActionResult<{
  reason?: "email_not_confirmed" | "rate_limited" | "smtp_error" | "verification_sent";
  email?: string;
}>;

function ensureConfigured(): { ok: false; message: string } | null {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      message:
        "Supabase is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local (or Vercel Environment Variables) and restart the server.",
    };
  }
  return null;
}

function classifyEmailDeliveryError(error: {
  code?: string;
  message?: string;
  status?: number;
}): { reason?: "rate_limited" | "smtp_error"; message: string } | null {
  const code = (error.code ?? "").toLowerCase();
  const msg = (error.message ?? "").toLowerCase();

  if (
    error.status === 429 ||
    code === "over_email_send_rate_limit" ||
    msg.includes("rate limit")
  ) {
    return {
      reason: "rate_limited",
      message:
        "Too many verification emails were sent recently. Please wait a few minutes and try again. (Connect Custom SMTP in Supabase Authentication settings to remove the hourly limit.)",
    };
  }

  if (
    code === "email_address_not_authorized" ||
    msg.includes("email address not authorized") ||
    msg.includes("error sending confirmation") ||
    msg.includes("error sending email") ||
    msg.includes("smtp")
  ) {
    return {
      reason: "smtp_error",
      message:
        "The verification email could not be sent right now. Configure Custom SMTP (e.g., Resend or Brevo) in Supabase → Authentication → SMTP Settings so Bizstorerify can email any user.",
    };
  }

  return null;
}

async function getClientIdentifier(suffix = ""): Promise<string> {
  const hdrs = await headers();
  const forwarded = hdrs.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = hdrs.get("x-real-ip")?.trim();
  const ip = forwarded || realIp || "unknown";
  return suffix ? `${ip}:${suffix}` : ip;
}

/**
 * Resolves the canonical public origin for Supabase Auth email redirect links.
 * Uses NEXT_PUBLIC_APP_URL when explicitly set to a non-localhost URL; otherwise
 * safely derives the deployed Vercel/custom origin from request headers so links
 * never silently fall back to http://localhost:3000 in production.
 */
async function resolveAppOrigin(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "");
  if (configured && !/^https?:\/\/localhost(:\d+)?$/i.test(configured)) {
    try {
      return new URL(configured).origin;
    } catch {
      // Fall through to request headers
    }
  }

  const hdrs = await headers();
  const rawHost = (hdrs.get("x-forwarded-host") || hdrs.get("host") || "").split(",")[0]?.trim();
  if (rawHost && /^[a-z0-9.-]+(:\d{1,5})?$/i.test(rawHost)) {
    const isLocal = /^localhost(:\d+)?$/i.test(rawHost) || /^127\.0\.0\.1(:\d+)?$/.test(rawHost);
    const proto = isLocal ? "http" : "https";
    return `${proto}://${rawHost.toLowerCase()}`;
  }

  return getPublicEnv().NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
}

export async function loginAction(
  _prevState: AuthActionState | null,
  formData: FormData,
): Promise<AuthActionState> {
  const configError = ensureConfigured();
  if (configError) return configError;

  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") ?? undefined,
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Check your email and password and try again.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const rl = await checkRateLimit(
    "auth.login",
    await getClientIdentifier(parsed.data.email),
    10,
    15 * 60 * 1000,
  );
  if (!rl.allowed) {
    return {
      ok: false,
      message: "Too many sign-in attempts. Please wait a few minutes and try again.",
      data: { reason: "rate_limited", email: parsed.data.email },
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    const code = (error.code ?? "").toLowerCase();
    const msg = (error.message ?? "").toLowerCase();
    if (code === "email_not_confirmed" || msg.includes("email not confirmed")) {
      return {
        ok: false,
        message:
          "Please verify your email address before signing in. Check your inbox and spam folder for the verification link from Bizstorerify, or resend it below.",
        data: { reason: "email_not_confirmed", email: parsed.data.email },
      };
    }

    return {
      ok: false,
      message: "Invalid email or password. If you just registered, verify your email first.",
      data: { email: parsed.data.email },
    };
  }

  const destination = sanitizeNextPath(parsed.data.next, "/dashboard");
  redirect(destination);
}

export async function registerAction(
  _prevState: AuthActionState | null,
  formData: FormData,
): Promise<AuthActionState> {
  const configError = ensureConfigured();
  if (configError) return configError;

  const parsed = registerSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Please fix the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const rl = await checkRateLimit("auth.register", await getClientIdentifier(), 5, 60 * 60 * 1000);
  if (!rl.allowed) {
    return {
      ok: false,
      message: "Too many registration attempts. Please try again later.",
      data: { reason: "rate_limited", email: parsed.data.email },
    };
  }

  const appOrigin = await resolveAppOrigin();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${appOrigin}/auth/callback?next=/onboarding%3Fverified%3D1`,
      data: {
        full_name: parsed.data.fullName,
      },
    },
  });

  if (error) {
    const emailIssue = classifyEmailDeliveryError(error);
    if (emailIssue) {
      return {
        ok: false,
        message: emailIssue.message,
        data: { reason: emailIssue.reason, email: parsed.data.email },
      };
    }

    const code = (error.code ?? "").toLowerCase();
    const msg = (error.message ?? "").toLowerCase();
    if (code === "weak_password" || msg.includes("password")) {
      return {
        ok: false,
        message:
          "Choose a stronger password (at least 10 characters with uppercase, lowercase, and a number).",
        data: { email: parsed.data.email },
      };
    }

    if (msg.includes("database error")) {
      return {
        ok: false,
        message: "We could not finish saving your account right now. Please try again in a moment.",
        data: { email: parsed.data.email },
      };
    }

    return {
      ok: false,
      message:
        "Unable to create account with those details. If you already registered, try signing in or resetting your password.",
      data: { email: parsed.data.email },
    };
  }

  if (data.session) {
    redirect("/onboarding");
  }

  return {
    ok: true,
    message:
      "We sent a verification link from Bizstorerify to your email. Open your inbox (or spam folder), click the link to verify your account, and then sign in with your email and password.",
    data: { reason: "verification_sent", email: parsed.data.email },
  };
}

export async function resendVerificationEmailAction(
  _prevState: AuthActionState | null,
  formData: FormData,
): Promise<AuthActionState> {
  const configError = ensureConfigured();
  if (configError) return configError;

  const parsed = forgotPasswordSchema.safeParse({
    email: formData.get("email"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Enter a valid email address.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const rl = await checkRateLimit(
    "auth.resend_verification",
    await getClientIdentifier(parsed.data.email),
    3,
    60 * 60 * 1000,
  );
  if (!rl.allowed) {
    return {
      ok: false,
      message: "Too many verification email requests. Please wait before trying again.",
      data: { reason: "rate_limited", email: parsed.data.email },
    };
  }

  const appOrigin = await resolveAppOrigin();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: parsed.data.email,
    options: {
      emailRedirectTo: `${appOrigin}/auth/callback?next=/onboarding%3Fverified%3D1`,
    },
  });

  if (error) {
    const emailIssue = classifyEmailDeliveryError(error);
    return {
      ok: false,
      message:
        emailIssue?.message ??
        "Could not send the verification email right now. Check Supabase → Authentication → SMTP Settings or try again shortly.",
      data: { reason: emailIssue?.reason ?? "smtp_error", email: parsed.data.email },
    };
  }

  return {
    ok: true,
    message:
      "If an unverified account exists for that email, a fresh Bizstorerify verification link has been sent. Check your inbox and spam folder.",
    data: { reason: "verification_sent", email: parsed.data.email },
  };
}

export async function logoutAction(): Promise<void> {
  if (!isSupabaseConfigured()) {
    redirect("/login");
  }
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut().catch(() => {
    // Clear client view even if upstream revocation failed.
  });
  redirect("/login");
}

export async function forgotPasswordAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const configError = ensureConfigured();
  if (configError) return configError;

  const parsed = forgotPasswordSchema.safeParse({
    email: formData.get("email"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Enter a valid email address.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const rl = await checkRateLimit(
    "auth.forgot",
    await getClientIdentifier(parsed.data.email),
    5,
    60 * 60 * 1000,
  );
  if (!rl.allowed) {
    return {
      ok: false,
      message: "Too many password reset requests. Please try again later.",
    };
  }

  const appOrigin = await resolveAppOrigin();
  const supabase = await createSupabaseServerClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${appOrigin}/auth/callback?next=/reset-password`,
  });

  // Always return the same neutral message to prevent account enumeration.
  return {
    ok: true,
    message:
      "If an account exists for that email address, we have sent a password reset link.",
  };
}

export async function resetPasswordAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const configError = ensureConfigured();
  if (configError) return configError;

  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Please fix the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const rl = await checkRateLimit("auth.reset", await getClientIdentifier(), 10, 60 * 60 * 1000);
  if (!rl.allowed) {
    return {
      ok: false,
      message: "Too many password update attempts. Please try again later.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      message: "Your reset link has expired or is invalid. Request a new password reset email.",
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    return {
      ok: false,
      message: "Unable to update your password. Request a new reset link and try again.",
    };
  }

  redirect("/dashboard");
}

export async function updateProfileAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const configError = ensureConfigured();
  if (configError) return configError;

  const parsed = updateProfileSchema.safeParse({
    fullName: formData.get("fullName"),
    phone: formData.get("phone") ?? "",
    preferredLocale: formData.get("preferredLocale") ?? "en-NG",
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Please fix the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { ok: false, message: "Please sign in again to update your profile." };
  }

  // Use UPDATE first because user_profiles RLS enforces SELECT/UPDATE self-only (no client INSERT policy).
  const { data: updated, error: updateError } = await supabase
    .from("user_profiles")
    .update({
      full_name: parsed.data.fullName,
      phone: parsed.data.phone || null,
      preferred_locale: parsed.data.preferredLocale,
    })
    .eq("id", user.id)
    .select("id")
    .maybeSingle();

  if (updateError) {
    console.error("[updateProfileAction] Update failed", {
      code: updateError.code,
      message: updateError.message,
    });
    return { ok: false, message: "Could not save profile changes. Please try again." };
  }

  if (!updated) {
    // Rare edge case: Auth signup trigger did not create a profile row yet.
    const hasServiceKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
    if (hasServiceKey) {
      const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
      const admin = createSupabaseAdminClient();
      const { error: insertError } = await admin.from("user_profiles").upsert(
        {
          id: user.id,
          full_name: parsed.data.fullName,
          phone: parsed.data.phone || null,
          preferred_locale: parsed.data.preferredLocale,
        },
        { onConflict: "id" },
      );
      if (insertError) {
        console.error("[updateProfileAction] Fallback insert failed", {
          code: insertError.code,
          message: insertError.message,
        });
        return { ok: false, message: "Could not save profile changes. Please try again." };
      }
    } else {
      return {
        ok: false,
        message: "Your profile record is missing. Please contact support to restore it.",
      };
    }
  }

  revalidatePath("/dashboard/settings/profile");
  revalidatePath("/dashboard", "layout");

  return {
    ok: true,
    message: "Your profile details have been saved.",
  };
}
