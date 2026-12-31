import type {
  PlanEntitlements,
  PlanFeatures,
  PlanLimits,
  TenantUsageSnapshot,
} from "@/types/billing";

export type PlanFeatureKey = keyof PlanFeatures;
export type PlanLimitKey = keyof PlanLimits;

function toNonNegativeInt(raw: unknown, fallback: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.floor(num);
}

function toBool(raw: unknown, fallback: boolean): boolean {
  if (typeof raw === "boolean") return raw;
  if (raw === "true") return true;
  if (raw === "false") return false;
  return fallback;
}

/**
 * Normalizes flexible database limits_json + features_json into typed entitlements.
 * Accepts both snake_case (DB) and camelCase (legacy mirror) keys so Super Admin
 * changes take effect immediately without modifying application code.
 */
export function parsePlanEntitlements(
  limitsJson: Record<string, unknown> | null | undefined,
  featuresJson?: Record<string, unknown> | null | undefined,
): PlanEntitlements {
  const limitsObj = limitsJson ?? {};
  const featuresObj = featuresJson ?? {};

  const customDomains = toNonNegativeInt(
    limitsObj.custom_domains ?? limitsObj.customDomains,
    0,
  );

  const limits: PlanLimits = {
    maxProducts: toNonNegativeInt(limitsObj.max_products ?? limitsObj.maxProducts, 25),
    maxStaff: toNonNegativeInt(limitsObj.max_staff ?? limitsObj.maxStaff, 1),
    customDomains,
    storageMb: toNonNegativeInt(limitsObj.storage_mb ?? limitsObj.storageMb, 250),
    aiCreditsMonthly: toNonNegativeInt(
      limitsObj.ai_credits_monthly ?? limitsObj.aiCreditsMonthly,
      0,
    ),
  };

  const features: PlanFeatures = {
    customDomain: toBool(
      featuresObj.custom_domain ?? featuresObj.customDomain,
      customDomains > 0,
    ),
    advancedAnalytics: toBool(
      featuresObj.advanced_analytics ?? featuresObj.advancedAnalytics,
      false,
    ),
    aiAccess: toBool(
      featuresObj.ai_access ?? featuresObj.aiAccess,
      limits.aiCreditsMonthly > 0,
    ),
    marketingTools: toBool(
      featuresObj.marketing_tools ?? featuresObj.marketingTools,
      false,
    ),
    integrations: toBool(
      featuresObj.integrations,
      false,
    ),
    prioritySupport: toBool(
      featuresObj.priority_support ?? featuresObj.prioritySupport,
      false,
    ),
    dedicatedSupport: toBool(
      featuresObj.dedicated_support ?? featuresObj.dedicatedSupport,
      false,
    ),
  };

  return { limits, features };
}

export function canUseFeature(
  entitlements: PlanEntitlements,
  feature: PlanFeatureKey,
): boolean {
  return Boolean(entitlements.features[feature]);
}

export function isWithinLimit(
  entitlements: PlanEntitlements,
  limitKey: PlanLimitKey,
  currentUsage: number,
  increment = 1,
): boolean {
  const allowed = entitlements.limits[limitKey];
  if (allowed <= 0 && limitKey === "customDomains") return false;
  return currentUsage + increment <= allowed;
}

export interface DowngradeWarning {
  resource: string;
  currentUsage: number;
  targetLimit: number;
  message: string;
}

/**
 * Evaluates whether moving to a lower plan exceeds existing merchant usage.
 * Downgrades NEVER silently delete merchant products, staff, domains, or data —
 * warnings inform the merchant before confirmation.
 */
export function evaluateDowngradeImpact(
  targetEntitlements: PlanEntitlements,
  usage: TenantUsageSnapshot,
): DowngradeWarning[] {
  const warnings: DowngradeWarning[] = [];

  if (usage.productsCount > targetEntitlements.limits.maxProducts) {
    warnings.push({
      resource: "products",
      currentUsage: usage.productsCount,
      targetLimit: targetEntitlements.limits.maxProducts,
      message: `You currently have ${usage.productsCount} products (target plan limit: ${targetEntitlements.limits.maxProducts}). Existing products are preserved, but adding new ones will be restricted until you upgrade or archive extras.`,
    });
  }

  if (usage.staffCount > targetEntitlements.limits.maxStaff) {
    warnings.push({
      resource: "staff",
      currentUsage: usage.staffCount,
      targetLimit: targetEntitlements.limits.maxStaff,
      message: `You currently have ${usage.staffCount} staff members (target plan limit: ${targetEntitlements.limits.maxStaff}). Existing accounts are preserved, but inviting more staff will be blocked.`,
    });
  }

  if (usage.customDomainsCount > targetEntitlements.limits.customDomains) {
    warnings.push({
      resource: "custom_domains",
      currentUsage: usage.customDomainsCount,
      targetLimit: targetEntitlements.limits.customDomains,
      message: `You currently have ${usage.customDomainsCount} custom domains (target plan limit: ${targetEntitlements.limits.customDomains}). Existing records remain saved, and your free Bizstorerify subdomain always stays active.`,
    });
  }

  if (usage.storageUsedMb > targetEntitlements.limits.storageMb) {
    warnings.push({
      resource: "storage",
      currentUsage: usage.storageUsedMb,
      targetLimit: targetEntitlements.limits.storageMb,
      message: `You currently use ${usage.storageUsedMb} MB of storage (target plan limit: ${targetEntitlements.limits.storageMb} MB). Existing files are never deleted automatically.`,
    });
  }

  return warnings;
}

export function formatFeatureLabel(key: PlanFeatureKey): string {
  switch (key) {
    case "customDomain":
      return "Custom domain support";
    case "advancedAnalytics":
      return "Advanced analytics";
    case "aiAccess":
      return "AI tools & credits";
    case "marketingTools":
      return "Marketing tools";
    case "integrations":
      return "External integrations";
    case "prioritySupport":
      return "Priority support";
    case "dedicatedSupport":
      return "Dedicated account support";
  }
}
