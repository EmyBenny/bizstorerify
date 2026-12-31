"use client";

import Link from "next/link";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { useActionState, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resetPasswordAction } from "@/modules/auth/actions";

export default function ResetPasswordPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [state, formAction, pending] = useActionState(resetPasswordAction, null);

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#237B14]">
        Security
      </p>
      <h1 className="mt-2 font-display text-2xl font-extrabold tracking-[-0.025em] text-[#072415] sm:text-[28px]">
        Choose a new password
      </h1>
      <p className="mt-1.5 text-sm text-[#4D695A]">
        Use a strong password you do not use on any other website.
      </p>

      {state?.message ? (
        <Alert tone={state.ok ? "success" : "error"} className="mt-5 rounded-2xl">
          {state.message}
        </Alert>
      ) : null}

      <form action={formAction} className="mt-6 space-y-4">
        <div>
          <Label htmlFor="password" className="text-xs font-semibold text-[#183826]">
            New password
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
          {state?.fieldErrors?.password ? (
            <p className="mt-1 text-xs text-red-700">{state.fieldErrors.password[0]}</p>
          ) : null}
        </div>

        <div>
          <Label htmlFor="confirmPassword" className="text-xs font-semibold text-[#183826]">
            Confirm new password
          </Label>
          <div className="relative mt-1.5">
            <Input
              id="confirmPassword"
              name="confirmPassword"
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              required
              className="h-11 rounded-xl border-[#CFDCCF] bg-[#FAFDF9] pr-11 text-[#072415] placeholder:text-[#7D9687] focus:border-[#237B14] focus:ring-[#B8F22C]/40"
              placeholder="Re-enter your new password"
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
          <span>{pending ? "Updating password..." : "Update password"}</span>
          {!pending ? <ArrowRight className="h-4 w-4" /> : null}
        </button>
      </form>

      <div className="mt-7 border-t border-[#E6EEE5] pt-5 text-center text-sm text-[#4D695A]">
        Need a fresh link?{" "}
        <Link
          href="/forgot-password"
          className="font-bold text-[#062B16] underline decoration-[#B8F22C] decoration-2 underline-offset-4 transition-colors hover:text-[#237B14]"
        >
          Request reset email
        </Link>
      </div>
    </div>
  );
}
