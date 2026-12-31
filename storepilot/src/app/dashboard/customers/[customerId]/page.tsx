import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { getTenantCustomerProfile } from "@/modules/analytics/service";
import { CustomerDetailClient } from "./customer-detail-client";

interface CustomerProfilePageProps {
  params: Promise<{ customerId: string }>;
}

export default async function CustomerProfilePage({ params }: CustomerProfilePageProps) {
  const { customerId } = await params;
  const context = await requireAuthenticatedUser();
  const tenant = context.activeTenant;
  if (!tenant) notFound();

  const { customer, orders } = await getTenantCustomerProfile({
    tenantId: tenant.id,
    customerId,
    baseCurrency: tenant.base_currency,
  });
  if (!customer) notFound();

  const canEdit =
    tenant.role === "owner" || tenant.role === "admin" || tenant.role === "manager";

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/customers"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to customers
        </Link>
        <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-slate-900">
          {`${customer.firstName} ${customer.lastName}`.trim() || customer.email}
        </h1>
        <p className="text-sm text-slate-600">{customer.email}</p>
      </div>

      <CustomerDetailClient
        tenantId={tenant.id}
        customer={customer}
        orders={orders}
        canEdit={canEdit}
      />
    </div>
  );
}
