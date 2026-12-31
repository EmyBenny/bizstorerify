import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { BillingCallbackClient } from "@/app/dashboard/settings/billing/callback/callback-client";
import { requireAuthenticatedUser } from "@/modules/auth/service";

export const dynamic = "force-dynamic";

export default async function BillingCallbackPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string; trxref?: string }>;
}) {
  const context = await requireAuthenticatedUser();
  const params = await searchParams;
  const reference = (params.reference ?? params.trxref ?? "").trim();
  const tenantId = context.activeTenant?.id ?? "";

  return (
    <div className="mx-auto max-w-xl space-y-6 py-8">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[#10241D]">
          Verifying subscription payment
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Bizstorerify always verifies payments directly with Paystack on the server before activating
          your subscription.
        </p>
      </div>

      {!tenantId || !reference ? (
        <Alert tone="error">
          Missing payment reference or active business workspace.{" "}
          <Link href="/dashboard/settings/billing" className="font-semibold underline">
            Return to Billing
          </Link>
        </Alert>
      ) : (
        <BillingCallbackClient tenantId={tenantId} reference={reference} />
      )}
    </div>
  );
}
