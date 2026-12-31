import { z } from "zod";

export const billingIntervalSchema = z.enum(["monthly", "annual"]);

export const startSubscriptionCheckoutSchema = z.object({
  tenantId: z.string().uuid(),
  planId: z.string().uuid(),
  billingInterval: billingIntervalSchema,
});

export const verifySubscriptionPaymentSchema = z.object({
  tenantId: z.string().uuid(),
  reference: z
    .string()
    .trim()
    .min(6, "Invalid payment reference.")
    .max(120, "Invalid payment reference.")
    .regex(/^[A-Za-z0-9_-]+$/, "Invalid payment reference format."),
});

export const tenantBillingMutationSchema = z.object({
  tenantId: z.string().uuid(),
});

export const scheduleDowngradeSchema = z.object({
  tenantId: z.string().uuid(),
  planId: z.string().uuid(),
  billingInterval: billingIntervalSchema,
});
