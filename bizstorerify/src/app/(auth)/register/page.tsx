"use client";

import Link from "next/link";
import { ArrowRight, Eye, EyeOff, Mail } from "lucide-react";
import { useActionState, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { registerAction, resendVerificationEmailAction } from "@/modules/auth/actions";

export default function RegisterPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [state, formAction, pending] = useActionState(registerAction, null);
  const [resendState, resendAction, resendPending] = useActionState(
    resendVerificationEmailAction,
    null,
  );

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#237B14]">
        Start free
      </p>
      <h1 className="mt-2 font-display text-2xl font-extrabold tracking-[-0.025em] text-[#072415] sm:text-[28px]">
        Create your Bizstorerify account
      </h1>
      <p className="mt-1.5 text-sm text-[#4D695A]">
        Set up your free merchant workspace and verify your email address.
      </p>

      {state?.ok ? (
        <div className="mt-5 rounded-2xl border border-[#BFE0BB] bg-[#EFF8ED] p-4 text-sm text-[#103D1A]">
          <p className="font-bold text-[#072415]">Check your email to verify your account</p>
          <p className="mt-1 text-xs leading-relaxed text-[#2D5536]">{state.message}</p>
          <ol className="mt-3 list-decimal space-y-1 pl-4 text-xs text-[#1E4727]">
            <li>Open the verification email from Bizstorerify (check spam/junk too).</li>
            <li>Click the verification link inside.</li>
            <li>Sign in with your email and password to launch your store.</li>
          </ol>
          <Link
            href="/login"
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-full bg-[#062B16] px-4 text-xs font-bold text-[#B8F22C] transition-colors hover:bg-[#0B3E21]"
          >
            Go to sign in
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : state?.message ? (
        <Alert tone="error" className="mt-5 rounded-2xl">
          {state.message}
        </Alert>
      ) : null}

      <form action={formAction} className="mt-6 space-y-4">
        <div>
          <Label htmlFor="fullName" className="text-xs font-semibold text-[#183826]">
            Full name
          </Label>
          <Input
            id="fullName"
            name="fullName"
            type="text"
            autoComplete="name"
            required
            className="mt-1.5 h-11 rounded-xl border-[#CFDCCF] bg-[#FAFDF9] text-[#072415] placeholder:text-[#7D9687] focus:border-[#237B14] focus:ring-[#B8F22C]/40"
            placeholder="Adaeze Okafor"
          />
          {state?.fieldErrors?.fullName ? (
            <p className="mt-1 text-xs text-red-700">{state.fieldErrors.fullName[0]}</p>
          ) : null}
        </div>

        <div>
          <Label htmlFor="email" className="text-xs font-semibold text-[#183826]">
            Work email address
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

        <div>
          <Label htmlFor="password" className="text-xs font-semibold text-[#183826]">
            Password
          </Label>
          <div className="relative mt-1.5">
            <Input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={10}
              className="h-11 rounded-xl border-[#CFDCCF] bg-[#FAFDF9] pr-11 text-[#072415] placeholder:text-[#7D9687] focus:border-[#237B14] focus:ring-[#B8F22C]/40"
              placeholder="At least 10 characters"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-[#5A7566] transition-colors hover:text-[#072415]"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <p className="mt-1 text-[11px] text-[#5A7566]">
            At least 10 characters with uppercase, lowercase, and a number.
          </p>
          {state?.fieldErrors?.password ? (
            <p className="mt-1 text-xs text-red-700">{state.fieldErrors.password[0]}</p>
          ) : null}
        </div>

        <div>
          <Label htmlFor="confirmPassword" className="text-xs font-semibold text-[#183826]">
            Confirm password
          </Label>
          <div className="relative mt-1.5">
            <Input
              id="confirmPassword"
              name="confirmPassword"
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              required
              className="h-11 rounded-xl border-[#CFDCCF] bg-[#FAFDF9] pr-11 text-[#072415] placeholder:text-[#7D9687] focus:border-[#237B14] focus:ring-[#B8F22C]/40"
              placeholder="Re-enter your password"
            />
            <button
              type="button"
              onClick={() => setShowConfirm((prev) => !prev)}
              aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
              className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-[#5A7566] transition-colors hover:text-[#072415]"
            >
              {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {state?.fieldErrors?.confirmPassword ? (
            <p className="mt-1 text-xs text-red-700">{state.fieldErrors.confirmPassword[0]}</p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={pending}
          className="mt-2 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#B8F22C] px-6 text-sm font-bold text-[#031B0E] transition-colors hover:bg-[#A7E31B] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#062B16]"
        >
          <span>{pending ? "Creating account..." : "Create free store"}</span>
          {!pending ? <ArrowRight className="h-4 w-4" /> : null}
        </button>
      </form>

      <div className="mt-6 rounded-2xl border border-[#DCE6DA] bg-[#F5F9F4] p-4">
        <div className="flex items-start gap-2.5">
          <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#237B14]" />
          <div>
            <p className="text-xs font-semibold text-[#072415]">
              Didn&apos;t receive the verification email?
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[#526E5E]">
              Check your spam folder first, or request a fresh confirmation link.
            </p>
          </div>
        </div>
        {resendState?.message ? (
          <Alert tone={resendState.ok ? "success" : "error"} className="mt-3 rounded-xl">
            {resendState.message}
          </Alert>
        ) : null}
        <form action={resendAction} className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Input
            key={state?.data?.email ?? "resend-email"}
            name="email"
            type="email"
            required
            defaultValue={state?.data?.email ?? ""}
            autoComplete="email"
            placeholder="you@yourbusiness.com"
            className="h-10 rounded-xl border-[#CFDCCF] bg-white text-xs text-[#072415] placeholder:text-[#7D9687] focus:border-[#237B14]"
          />
          <button
            type="submit"
            disabled={resendPending}
            className="inline-flex h-10 shrink-0 items-center justify-center rounded-full bg-[#062B16] px-5 text-xs font-bold text-[#B8F22C] transition-colors hover:bg-[#0B3E21] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
          >
            {resendPending ? "Sending..." : "Resend link"}
          </button>
        </form>
      </div>

      <div className="mt-6 border-t border-[#E6EEE5] pt-5 text-center text-sm text-[#4D695A]">
        Already have an account?{" "}
        <Link
          href="/login"
          className="font-bold text-[#062B16] underline decoration-[#B8F22C] decoration-2 underline-offset-4 transition-colors hover:text-[#237B14]"
        >
          Sign in
        </Link>
      </div>
    </div>
  );
}
