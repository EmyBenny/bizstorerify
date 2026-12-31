"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { forgotPasswordAction } from "@/modules/auth/actions";

export default function ForgotPasswordPage() {
  const [state, formAction, pending] = useActionState(forgotPasswordAction, null);

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#237B14]">
        Account recovery
      </p>
      <h1 className="mt-2 font-display text-2xl font-extrabold tracking-[-0.025em] text-[#072415] sm:text-[28px]">
        Reset your password
      </h1>
      <p className="mt-1.5 text-sm text-[#4D695A]">
        Enter your account email and we will send a secure reset link.
      </p>

      {state?.message ? (
        <Alert tone={state.ok ? "success" : "error"} className="mt-5 rounded-2xl">
          {state.message}
        </Alert>
      ) : null}

      <form action={formAction} className="mt-6 space-y-4">
        <div>
          <Label htmlFor="email" className="text-xs font-semibold text-[#183826]">
            Email address
          </Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            className="mt-1.5 h-11 rounded-xl border-[#CFDCCF] bg-[#FAFDF9] text-[#072415] placeholder:text-[#7D9687] focus:border-[#237B14] focus:ring-[#B8F22C]/40"
            placeholder="you@yourbusiness.com"
          />
          {state?.fieldErrors?.email ? (
            <p className="mt-1 text-xs text-red-700">{state.fieldErrors.email[0]}</p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={pending}
          className="mt-2 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#B8F22C] px-6 text-sm font-bold text-[#031B0E] transition-colors hover:bg-[#A7E31B] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#062B16]"
        >
          <span>{pending ? "Sending link..." : "Send reset link"}</span>
          {!pending ? <ArrowRight className="h-4 w-4" /> : null}
        </button>
      </form>

      <div className="mt-7 border-t border-[#E6EEE5] pt-5 text-center text-sm text-[#4D695A]">
        Remembered your password?{" "}
        <Link
          href="/login"
          className="font-bold text-[#062B16] underline decoration-[#B8F22C] decoration-2 underline-offset-4 transition-colors hover:text-[#237B14]"
        >
          Back to sign in
        </Link>
      </div>
    </div>
  );
}
