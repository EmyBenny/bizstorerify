import { z } from "zod";

export const upsertPlanSchema = z.object({
  id: z.string().uuid().optional().or(z.literal("")),
  code: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9_-]+$/, "Plan code may only use lowercase letters, numbers, hyphens, and underscores."),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional().or(z.literal("")),
  monthlyPriceMinor: z.string().trim().regex(/^\d+$/, "Price must be a non-negative integer in minor units."),
  annualPriceMinor: z.string().trim().regex(/^\d+$/, "Price must be a non-negative integer in minor units."),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Use a 3-letter ISO 4217 currency code."),
  sortOrder: z.coerce.number().int().min(0).max(9999),
  isActive: z.boolean(),
  isPublic: z.boolean(),
  maxProducts: z.coerce.number().int().min(0).max(1_000_000),
  maxStaff: z.coerce.number().int().min(1).max(10_000),
  customDomains: z.coerce.number().int().min(0).max(500),
  storageMb: z.coerce.number().int().min(0).max(10_000_000),
  aiCreditsMonthly: z.coerce.number().int().min(0).max(1_000_000),
  featureCustomDomain: z.boolean(),
  featureAdvancedAnalytics: z.boolean(),
  featureAiAccess: z.boolean(),
  featureMarketingTools: z.boolean(),
  featureIntegrations: z.boolean(),
  featurePrioritySupport: z.boolean(),
});

export const merchantSuspensionSchema = z.object({
  tenantId: z.string().uuid(),
  action: z.enum(["suspend", "reactivate"]),
  reason: z.string().trim().min(3).max(300),
});

export const manualPlanAssignSchema = z.object({
  tenantId: z.string().uuid(),
  planId: z.string().uuid(),
  billingInterval: z.enum(["monthly", "annual"]),
  periodDays: z.coerce.number().int().min(1).max(3650).default(30),
  note: z.string().trim().min(3).max(300),
});

export const updatePlatformSettingsSchema = z.object({
  platformName: z.string().trim().min(2).max(80),
  platformOwner: z.string().trim().min(2).max(120),
  platformLogoUrl: z.string().trim().max(300).optional().or(z.literal("")),
  defaultCurrency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  supportEmail: z.string().trim().email().max(160),
  supportPhone: z.string().trim().max(40).optional().or(z.literal("")),
  gracePeriodDays: z.coerce.number().int().min(0).max(30),
  suspensionDays: z.coerce.number().int().min(1).max(90),
  subdomainReservationDays: z.coerce.number().int().min(30).max(365),
  autoSuspendEnabled: z.boolean(),
  allowSelfServiceUpgrades: z.boolean(),
  customDomainsEnabled: z.boolean(),
  aiFeaturesEnabled: z.boolean(),
  emailRemindersEnabled: z.boolean(),
  billingAlertsEmail: z.string().trim().email().optional().or(z.literal("")),
});

export const reservedSubdomainSchema = z.object({
  operation: z.enum(["add", "remove"]),
  label: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(63)
    .regex(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/),
  reason: z.string().trim().max(160).optional().or(z.literal("")),
});
