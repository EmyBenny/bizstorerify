"use client";

import Link from "next/link";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { Suspense, useActionState, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginAction } from "@/modules/auth/actions";

function LoginForm() {
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next") ?? "/dashboard";
  const callbackError = searchParams.get("error");
  const [showPassword, setShowPassword] = useState(false);
  const [state, formAction, pending] = useActionState(loginAction, null);

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#237B14]">
        Welcome back
      </p>
      <h1 className="mt-2 font-display text-2xl font-extrabold tracking-[-0.025em] text-[#072415] sm:text-[28px]">
        Sign in to Bizstorerify
      </h1>
      <p className="mt-1.5 text-sm text-[#4D695A]">
        Access your merchant dashboard, orders, and online stores.
      </p>

      {callbackError === "invalid_callback" ? (
        <Alert tone="error" className="mt-5 rounded-2xl">
          That verification link is invalid or has expired.{" "}
          <Link href="/register" className="font-semibold underline">
            Request a new verification link
          </Link>
          .
        </Alert>
      ) : null}

      {state?.message ? (
        <Alert tone={state.ok ? "success" : "error"} className="mt-5 rounded-2xl">
          {state.message}
        </Alert>
      ) : null}

      <form action={formAction} className="mt-6 space-y-4">
        <input type="hidden" name="next" value={nextParam} />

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

        <div>
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="password" className="text-xs font-semibold text-[#183826]">
              Password
            </Label>
            <Link
              href="/forgot-password"
              className="text-xs font-semibold text-[#237B14] hover:text-[#072415] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative mt-1.5">
            <Input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              className="h-11 rounded-xl border-[#CFDCCF] bg-[#FAFDF9] pr-11 text-[#072415] placeholder:text-[#7D9687] focus:border-[#237B14] focus:ring-[#B8F22C]/40"
              placeholder="Enter your password"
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

        <button
          type="submit"
          disabled={pending}
          className="mt-2 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#B8F22C] px-6 text-sm font-bold text-[#031B0E] transition-colors hover:bg-[#A7E31B] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#062B16]"
        >
          <span>{pending ? "Signing in..." : "Sign in"}</span>
          {!pending ? <ArrowRight className="h-4 w-4" /> : null}
        </button>
      </form>

      <div className="mt-7 border-t border-[#E6EEE5] pt-5 text-center text-sm text-[#4D695A]">
        New to Bizstorerify?{" "}
        <Link
          href="/register"
          className="font-bold text-[#062B16] underline decoration-[#B8F22C] decoration-2 underline-offset-4 transition-colors hover:text-[#237B14]"
        >
          Create your free store
        </Link>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="text-sm text-[#5A7566]">Loading sign-in form...</div>}>
      <LoginForm />
    </Suspense>
  );
}
