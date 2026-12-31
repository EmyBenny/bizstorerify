import { z } from "zod";

export const customerCrmUpdateSchema = z.object({
  tenantId: z.string().uuid(),
  customerId: z.string().uuid(),
  notes: z.string().trim().max(2000).optional().default(""),
  tagsCsv: z.string().trim().max(400).optional().default(""),
  marketingOptIn: z.boolean().optional().default(false),
  whatsappOptIn: z.boolean().optional().default(false),
});

export const extendedCouponSchema = z.object({
  tenantId: z.string().uuid(),
  id: z.string().uuid().optional(),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2)
    .max(32)
    .regex(/^[A-Z0-9_-]+$/, "Use letters, numbers, hyphens, or underscores."),
  description: z.string().trim().max(240).optional().default(""),
  discountType: z.enum(["percentage", "fixed"]),
  valueInput: z.string().trim().min(1).max(20),
  currency: z.string().trim().toUpperCase().length(3).default("NGN"),
  minPurchaseMajor: z.string().trim().max(20).optional().default("0"),
  maxDiscountMajor: z.string().trim().max(20).optional().default(""),
  maxUses: z.string().trim().max(12).optional().default(""),
  perCustomerLimit: z.string().trim().max(8).optional().default(""),
  appliesTo: z.enum(["all", "products", "categories"]).default("all"),
  applicableProductIds: z.array(z.string().uuid()).max(200).optional().default([]),
  applicableCategoryIds: z.array(z.string().uuid()).max(100).optional().default([]),
  allowStacking: z.boolean().optional().default(false),
  startsAt: z.string().trim().max(40).optional().default(""),
  expiresAt: z.string().trim().max(40).optional().default(""),
  isActive: z.boolean().optional().default(true),
});

export const marketingSettingsSchema = z.object({
  tenantId: z.string().uuid(),
  abandonmentThresholdMinutes: z.coerce.number().int().min(15).max(10080),
  highValueThresholdMajor: z.string().trim().min(1).max(20),
  inactiveDaysThreshold: z.coerce.number().int().min(7).max(365),
  frequentBuyerMinOrders: z.coerce.number().int().min(2).max(100),
  emailSenderName: z.string().trim().max(80).optional().default(""),
  emailReplyTo: z
    .string()
    .trim()
    .max(120)
    .refine((v) => !v || z.string().email().safeParse(v).success, "Enter a valid reply-to email.")
    .optional()
    .default(""),
  whatsappEnabled: z.boolean().optional().default(false),
  whatsappPhoneNumberId: z.string().trim().max(64).optional().default(""),
  whatsappBusinessAccountId: z.string().trim().max(64).optional().default(""),
  whatsappTemplateName: z
    .string()
    .trim()
    .max(120)
    .refine((v) => !v || /^[a-z0-9_]+$/.test(v), "Template names use lowercase letters, numbers, and underscores.")
    .optional()
    .default(""),
  whatsappAccessToken: z.string().trim().max(512).optional().default(""),
});

export const marketingCampaignSchema = z.object({
  tenantId: z.string().uuid(),
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(120),
  channel: z.enum(["email", "whatsapp", "social"]),
  campaignType: z
    .enum(["promotional", "product_announcement", "coupon_promo", "abandoned_cart", "announcement"])
    .default("promotional"),
  audienceSegment: z
    .enum(["all_opted_in", "new", "returning", "high_value", "inactive", "frequent_buyer", "custom_tag"])
    .default("all_opted_in"),
  audienceTag: z.string().trim().max(40).optional().default(""),
  subject: z.string().trim().max(180).optional().default(""),
  bodyText: z.string().trim().min(4).max(5000),
  whatsappTemplateName: z.string().trim().max(120).optional().default(""),
  discountCode: z.string().trim().toUpperCase().max(32).optional().default(""),
  utmCampaign: z
    .string()
    .trim()
    .toLowerCase()
    .max(80)
    .refine((v) => !v || /^[a-z0-9_-]+$/.test(v), "Use lowercase letters, numbers, hyphens, or underscores.")
    .optional()
    .default(""),
  scheduledAt: z.string().trim().max(40).optional().default(""),
});
