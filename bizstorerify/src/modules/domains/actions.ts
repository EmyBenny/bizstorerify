"use server";

import { revalidatePath } from "next/cache";
import { roleHasPermission } from "@/lib/security/rbac";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAuthenticatedUser } from "@/modules/auth/service";
import { addDomainSchema, domainMutationSchema } from "@/modules/domains/schemas";
import {
  addCustomDomainForTenant,
  removeCustomDomainForTenant,
  verifyCustomDomainForTenant,
} from "@/modules/domains/service";
import type { DomainActionResult, StoreDomainRecord } from "@/types/domains";

async function authorizeDomainManager(tenantId: string) {
  const context = await requireAuthenticatedUser();
  const membership = context.memberships.find((m) => m.id === tenantId);
  if (!membership) {
    return { ok: false as const, error: "You do not have access to this business." };
  }
  if (!roleHasPermission(membership.role, "domains.manage")) {
    return {
      ok: false as const,
      error: "Only business owners and admins can manage custom domains.",
    };
  }
  if (!membership.store_id) {
    return { ok: false as const, error: "Create your store before connecting a custom domain." };
  }
  return { ok: true as const, userId: context.userId, membership };
}

function revalidateDomainPaths() {
  revalidatePath("/dashboard/settings/domains");
  revalidatePath("/dashboard/domains-email");
  revalidatePath("/dashboard/store");
  revalidatePath("/dashboard");
}

export async function addCustomDomainAction(
  formData: FormData,
): Promise<DomainActionResult<StoreDomainRecord>> {
  const parsed = addDomainSchema.safeParse({
    tenantId: formData.get("tenantId"),
    hostname: formData.get("hostname"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Enter a valid domain name.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const authz = await authorizeDomainManager(parsed.data.tenantId);
  if (!authz.ok) {
    return { ok: false, message: authz.error };
  }

  const result = await addCustomDomainForTenant({
    tenantId: parsed.data.tenantId,
    storeId: authz.membership.store_id!,
    actorUserId: authz.userId,
    rawHostname: parsed.data.hostname,
  });

  revalidateDomainPaths();
  return {
    ok: result.ok,
    message: result.message,
    data: result.domain,
  };
}

export async function verifyCustomDomainAction(
  formData: FormData,
): Promise<DomainActionResult<StoreDomainRecord>> {
  const parsed = domainMutationSchema.safeParse({
    tenantId: formData.get("tenantId"),
    domainId: formData.get("domainId"),
  });

  if (!parsed.success) {
    return { ok: false, message: "Invalid domain verification request." };
  }

  const authz = await authorizeDomainManager(parsed.data.tenantId);
  if (!authz.ok) {
    return { ok: false, message: authz.error };
  }

  const result = await verifyCustomDomainForTenant({
    tenantId: parsed.data.tenantId,
    domainId: parsed.data.domainId,
    actorUserId: authz.userId,
  });

  revalidateDomainPaths();
  return {
    ok: result.ok,
    message: result.message,
    data: result.domain,
  };
}

export async function setPrimaryDomainAction(
  formData: FormData,
): Promise<DomainActionResult> {
  const parsed = domainMutationSchema.safeParse({
    tenantId: formData.get("tenantId"),
    domainId: formData.get("domainId"),
  });

  if (!parsed.success) {
    return { ok: false, message: "Invalid primary domain request." };
  }

  const authz = await authorizeDomainManager(parsed.data.tenantId);
  if (!authz.ok) {
    return { ok: false, message: authz.error };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_primary_store_domain", {
    p_domain_id: parsed.data.domainId,
  });

  if (error) {
    return {
      ok: false,
      message: error.message || "Only verified, connected domains can be set as primary.",
    };
  }

  revalidateDomainPaths();
  return {
    ok: true,
    message: "Primary domain updated. Visitors on secondary verified hosts will redirect cleanly.",
  };
}

export async function disconnectDomainAction(
  formData: FormData,
): Promise<DomainActionResult> {
  const parsed = domainMutationSchema.safeParse({
    tenantId: formData.get("tenantId"),
    domainId: formData.get("domainId"),
  });

  if (!parsed.success) {
    return { ok: false, message: "Invalid disconnect request." };
  }

  const authz = await authorizeDomainManager(parsed.data.tenantId);
  if (!authz.ok) {
    return { ok: false, message: authz.error };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("disconnect_custom_domain", {
    p_domain_id: parsed.data.domainId,
  });

  if (error) {
    return {
      ok: false,
      message: error.message || "Could not disconnect this domain.",
    };
  }

  revalidateDomainPaths();
  return {
    ok: true,
    message: "Domain disconnected. Your store remains live on its free Bizstorerify subdomain.",
  };
}

export async function removeCustomDomainAction(
  formData: FormData,
): Promise<DomainActionResult> {
  const parsed = domainMutationSchema.safeParse({
    tenantId: formData.get("tenantId"),
    domainId: formData.get("domainId"),
  });

  if (!parsed.success) {
    return { ok: false, message: "Invalid domain removal request." };
  }

  const authz = await authorizeDomainManager(parsed.data.tenantId);
  if (!authz.ok) {
    return { ok: false, message: authz.error };
  }

  const result = await removeCustomDomainForTenant({
    tenantId: parsed.data.tenantId,
    domainId: parsed.data.domainId,
    actorUserId: authz.userId,
  });

  revalidateDomainPaths();
  return { ok: result.ok, message: result.message };
}
