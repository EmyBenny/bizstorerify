import { notFound, redirect } from "next/navigation";

const REDIRECT_TARGETS: Record<string, string> = {
  products: "/dashboard/products",
  orders: "/dashboard/orders",
  customers: "/dashboard/customers",
  inventory: "/dashboard/inventory",
  analytics: "/dashboard/analytics",
  marketing: "/dashboard/marketing",
  payments: "/dashboard/payments",
  storefront: "/dashboard/storefront",
};

export default async function ComingSoonModulePage({
  params,
}: {
  params: Promise<{ module: string }>;
}) {
  const { module: key } = await params;
  const target = REDIRECT_TARGETS[key];
  if (target) {
    redirect(target);
  }
  notFound();
}
