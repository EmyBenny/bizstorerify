import type { CurrencyCode } from "@/lib/money";
import type { TenantLifecycle } from "@/types/database";

export type BillingInterval = "monthly" | "annual";
export type SubscriptionPaymentStatus = "pending" | "succeeded" | "failed" | "refunded";
export type SubscriptionInvoiceStatus = "paid" | "refunded" | "void";

export interface PlanLimits {
  maxProducts: number;
  maxStaff: number;
  customDomains: number;
  storageMb: number;
  aiCreditsMonthly: number;
}

export interface PlanFeatures {
  customDomain: boolean;
  advancedAnalytics: boolean;
  aiAccess: boolean;
  marketingTools: boolean;
  integrations: boolean;
  prioritySupport: boolean;
  dedicatedSupport?: boolean;
}

export interface PlanEntitlements {
  limits: PlanLimits;
  features: PlanFeatures;
}

export interface SubscriptionPlanRecord {
  id: string;
  code: string;
  name: string;
  description: string | null;
  monthly_price_minor: string; // BigInt serialized as decimal string
  annual_price_minor: string;
  currency: CurrencyCode;
  sort_order: number;
  is_active: boolean;
  is_public: boolean;
  limits_json: Record<string, unknown>;
  features_json: Record<string, unknown>;
  entitlements: PlanEntitlements;
  paystack_monthly_plan_code: string | null;
  paystack_annual_plan_code: string | null;
  created_at: string;
  updated_at: string;
}

export interface TenantSubscriptionRecord {
  id: string;
  tenant_id: string;
  plan_id: string;
  plan_code: string;
  plan_name: string;
  plan_description: string | null;
  monthly_price_minor: string;
  annual_price_minor: string;
  currency: CurrencyCode;
  billing_interval: BillingInterval;
  status: TenantLifecycle;
  current_period_start: string | null;
  current_period_end: string | null;
  trial_ends_at: string | null;
  past_due_at: string | null;
  grace_ends_at: string | null;
  suspended_at: string | null;
  reservation_ends_at: string | null;
  release_eligible_at: string | null;
  cancelled_at: string | null;
  expired_at: string | null;
  cancel_at_period_end: boolean;
  last_payment_at: string | null;
  last_payment_reference: string | null;
  scheduled_plan_id: string | null;
  scheduled_billing_interval: BillingInterval | null;
  entitlements: PlanEntitlements;
}

export interface TenantUsageSnapshot {
  productsCount: number;
  staffCount: number;
  customDomainsCount: number;
  storageUsedMb: number;
}

export interface SubscriptionPaymentRecord {
  id: string;
  tenant_id: string;
  tenant_name?: string;
  plan_id: string;
  plan_code?: string;
  plan_name?: string;
  billing_interval: BillingInterval;
  provider: "paystack" | "manual";
  provider_reference: string;
  provider_transaction_id: string | null;
  amount_minor: string;
  fees_minor: string | null;
  refunded_amount_minor: string;
  currency: CurrencyCode;
  status: SubscriptionPaymentStatus;
  payment_purpose: string;
  channel: string | null;
  customer_email: string | null;
  failure_reason: string | null;
  paid_at: string | null;
  refunded_at: string | null;
  created_at: string;
}

export interface SubscriptionInvoiceRecord {
  id: string;
  tenant_id: string;
  subscription_payment_id: string;
  invoice_number: string;
  plan_code_snapshot: string;
  plan_name_snapshot: string;
  billing_interval: BillingInterval;
  billing_period_start: string;
  billing_period_end: string;
  merchant_name_snapshot: string;
  merchant_email_snapshot: string | null;
  merchant_address_snapshot: Record<string, unknown>;
  amount_minor: string;
  currency: CurrencyCode;
  status: SubscriptionInvoiceStatus;
  provider_reference: string;
  issued_at: string;
}

export interface MerchantBillingOverview {
  subscription: TenantSubscriptionRecord | null;
  plans: SubscriptionPlanRecord[];
  usage: TenantUsageSnapshot;
  payments: SubscriptionPaymentRecord[];
  invoices: SubscriptionInvoiceRecord[];
  paystackConfigured: boolean;
  emailProviderConfigured: boolean;
}

export interface BillingActionResult<T = undefined> {
  ok: boolean;
  message: string;
  data?: T;
}

export interface SuperAdminOverviewMetrics {
  totalMerchants: number;
  totalStores: number;
  activeStores: number;
  suspendedStores: number;
  activeSubscriptions: number;
  expiredSubscriptions: number;
  mrrMinor: string;
  arrMinor: string;
  totalSubscriptionRevenueMinor: string;
  merchantOrderGmvMinor: string;
  currency: CurrencyCode;
  successfulPaymentsCount: number;
  failedPaymentsCount: number;
  newRegistrations30d: number;
  recentActivities: Array<{
    id: string;
    tenant_id: string | null;
    actor_type: string;
    action: string;
    resource_type: string;
    resource_id: string | null;
    created_at: string;
  }>;
  queryErrors: string[];
}

export interface SuperAdminMerchantRow {
  tenant_id: string;
  business_name: string;
  slug: string;
  country_code: string;
  base_currency: string;
  lifecycle_status: TenantLifecycle;
  support_email: string | null;
  owner_email?: string | null;
  owner_name?: string | null;
  created_at: string;
  store_name: string | null;
  store_subdomain: string | null;
  primary_hostname?: string | null;
  store_is_live: boolean;
  plan_code: string | null;
  plan_name: string | null;
  subscription_status: TenantLifecycle | null;
  billing_interval: BillingInterval | null;
  current_period_end: string | null;
  products_count: number;
  staff_count: number;
}

export interface SuperAdminRegisteredUserRow {
  user_id: string;
  full_name: string | null;
  email: string;
  email_confirmed: boolean;
  phone: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  stores_count: number;
  tenant_id: string | null;
  business_name: string | null;
  store_name: string | null;
  store_subdomain: string | null;
  primary_hostname: string | null;
  store_is_live: boolean;
  plan_name: string | null;
  lifecycle_status: string | null;
}
