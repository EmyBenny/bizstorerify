"use client";

import { useActionState } from "react";
import { MailCheck } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { resendVerificationEmailAction } from "@/modules/auth/actions";

export function OnboardingResendBanner({ email }: { email: string }) {
  const [state, formAction, pending] = useActionState(resendVerificationEmailAction, null);

  return (
    <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold text-amber-950">Verify your email to launch your store</p>
            <p className="mt-0.5 text-xs leading-relaxed text-amber-900">
              Confirm <span className="font-medium">{email}</span> using the link sent from
              Bizstorerify before creating your storefront subdomain.
            </p>
          </div>
        </div>
        <form action={formAction} className="shrink-0">
          <input type="hidden" name="email" value={email} />
          <Button type="submit" variant="secondary" disabled={pending} className="h-9 px-3.5 text-xs">
            {pending ? "Sending..." : "Resend verification link"}
          </Button>
        </form>
      </div>
      {state?.message ? (
        <Alert tone={state.ok ? "success" : "error"} className="mt-3">
          {state.message}
        </Alert>
      ) : null}
    </div>
  );
}
