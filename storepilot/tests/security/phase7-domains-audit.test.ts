import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const rootDir = path.resolve(__dirname, "../..");
const migration9 = fs.readFileSync(
  path.join(rootDir, "supabase/migrations/20261230000009_phase7_custom_domains.sql"),
  "utf8",
);
const domainsService = fs.readFileSync(
  path.join(rootDir, "src/modules/domains/service.ts"),
  "utf8",
);
const domainsActions = fs.readFileSync(
  path.join(rootDir, "src/modules/domains/actions.ts"),
  "utf8",
);
const domainsClient = fs.readFileSync(
  path.join(rootDir, "src/app/dashboard/settings/domains/domains-client.tsx"),
  "utf8",
);
const middleware = fs.readFileSync(path.join(rootDir, "src/middleware.ts"), "utf8");
const displayLib = fs.readFileSync(path.join(rootDir, "src/lib/domains/display.ts"), "utf8");

describe("Phase 7 custom domains security & RLS audit", () => {
  it("extends public.domains without duplicating tables and protects privileged columns", () => {
    expect(migration9).not.toContain("CREATE TABLE public.domains");
    expect(migration9).toContain("ALTER TABLE public.domains");
    expect(migration9).toContain("trg_domains_guard_protected_columns");
    expect(migration9).toContain("DROP POLICY IF EXISTS domains_update_owner_or_admin");
    expect(migration9).toContain("idx_domains_verification_token_unique");
    expect(migration9).toContain("idx_domains_active_hostname_lookup");
  });

  it("enforces FORCE RLS and immutability on domain_verification_attempts", () => {
    expect(migration9).toContain(
      "ALTER TABLE public.domain_verification_attempts ENABLE ROW LEVEL SECURITY;",
    );
    expect(migration9).toContain(
      "ALTER TABLE public.domain_verification_attempts FORCE ROW LEVEL SECURITY;",
    );
    expect(migration9).toContain(
      "REVOKE UPDATE, DELETE, TRUNCATE ON public.domain_verification_attempts",
    );
    expect(migration9).toContain("trg_domain_verification_attempts_immutable");
    expect(migration9).toContain("FOREIGN KEY (tenant_id, domain_id)");
  });

  it("restricts RPCs strictly and never resolves unverified/disconnected domains publicly", () => {
    expect(migration9).toContain(
      "REVOKE ALL ON FUNCTION public.set_primary_store_domain(UUID) FROM PUBLIC, anon;",
    );
    expect(migration9).toContain(
      "REVOKE ALL ON FUNCTION public.disconnect_custom_domain(UUID) FROM PUBLIC, anon;",
    );
    expect(migration9).toContain("IF v_target.status <> 'active' THEN");
    expect(migration9).toContain("WHERE d.hostname = v_clean\n    AND d.status = 'active'");
    expect(migration9).toContain("t.lifecycle_status NOT IN ('closed', 'eligible_for_release')");
    expect(migration9).toContain("domain.primary_changed");
    expect(migration9).toContain("domain.disconnected");
  });

  it("enforces server-side RBAC, rate limiting, duplicate protection, and audit logging", () => {
    expect(domainsActions).toContain("requireAuthenticatedUser()");
    expect(domainsActions).toContain('roleHasPermission(membership.role, "domains.manage")');
    expect(domainsService).toContain("checkRateLimit(\"domains:add\"");
    expect(domainsService).toContain("checkRateLimit(\"domains:verify\"");
    expect(domainsService).toContain("domain.added");
    expect(domainsService).toContain("domain.removed");
    expect(domainsService).toContain("domain_verification_attempts");
    expect(domainsService).toContain(
      "This domain is already connected or pending verification on Bizstorerify.",
    );
    // Cross-tenant isolation on domain lookup/delete/update
    expect(domainsService).toContain('.eq("tenant_id", params.tenantId)');
  });

  it("blocks unverified custom domains and spoofed host headers in middleware", () => {
    expect(middleware).toContain('rawHost?.includes(",")');
    expect(middleware).toContain("stripInternalHeaders(request.headers)");
    expect(middleware).toContain("resolve_domain_route");
    expect(middleware).toContain("Store domain not connected or pending verification.");
    expect(middleware).toContain("getPrimaryDomainRedirectUrl");
    expect(middleware).toContain("NextResponse.redirect(redirectDest, 308)");
  });

  it("keeps secrets and Node.js modules out of browser client files", () => {
    expect(domainsClient).not.toContain("VERCEL_API_TOKEN");
    expect(domainsClient).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(domainsClient).not.toContain("window.confirm");
    expect(domainsClient).not.toContain("dangerouslySetInnerHTML");
    expect(displayLib).not.toContain("node:crypto");
    expect(displayLib).not.toContain("node:dns");
    expect(displayLib).not.toContain("server-only");
  });
});
