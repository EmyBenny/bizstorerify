import { z } from "zod";

export const uuidSchema = z.string().uuid("Invalid identifier.");

export const addDomainSchema = z.object({
  tenantId: uuidSchema,
  hostname: z
    .string()
    .trim()
    .min(4, "Enter a valid domain name.")
    .max(253, "Domain name is too long."),
});

export const domainMutationSchema = z.object({
  tenantId: uuidSchema,
  domainId: uuidSchema,
});

export type AddDomainInput = z.infer<typeof addDomainSchema>;
export type DomainMutationInput = z.infer<typeof domainMutationSchema>;
