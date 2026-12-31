import { describe, expect, it } from "vitest";
import { canAssignRole, isAllowedPlatformAdminRole, roleHasPermission } from "@/lib/security/rbac";
import { sanitizeNextPath } from "@/lib/security/redirect";
import {
  classifyHost,
  isAdminHostPathAllowed,
  isAdminPath,
  isInternalSitesPath,
  isStorefrontApiPathAllowed,
  stripInternalHeaders,
} from "@/lib/security/headers";
import { buildSafeDownloadHeaders, sanitizeDownloadFilename } from "@/lib/storage/download-headers";

describe("RBAC and authorization guards", () => {
  it("keeps billing, payment configuration, and staff management restricted", () => {
    expect(roleHasPermission("owner", "payments.configure")).toBe(true);
    expect(roleHasPermission("admin", "payments.configure")).toBe(false);
    expect(roleHasPermission("manager", "billing.manage")).toBe(false);
    expect(roleHasPermission("staff", "staff.manage")).toBe(false);
    expect(roleHasPermission("staff", "orders.fulfil")).toBe(true);
  });

  it("prevents privilege escalation via role assignment", () => {
    expect(canAssignRole("owner", "owner")).toBe(false);
    expect(canAssignRole("owner", "admin")).toBe(true);
    expect(canAssignRole("admin", "admin")).toBe(false);
    expect(canAssignRole("admin", "manager")).toBe(true);
    expect(canAssignRole("manager", "staff")).toBe(false);
  });

  it("separates platform admin role checks cleanly", () => {
    expect(isAllowedPlatformAdminRole(null)).toBe(false);
    expect(isAllowedPlatformAdminRole("support", ["super_admin"])).toBe(false);
    expect(isAllowedPlatformAdminRole("super_admin", ["super_admin", "ops"])).toBe(true);
  });
});

describe("open redirect protection", () => {
  it("permits only safe relative paths", () => {
    expect(sanitizeNextPath("/dashboard/settings/profile")).toBe("/dashboard/settings/profile");
    expect(sanitizeNextPath("/onboarding?step=1")).toBe("/onboarding?step=1");
  });

  it("blocks external and protocol-relative redirects", () => {
    expect(sanitizeNextPath("https://evil.example/phish")).toBe("/dashboard");
    expect(sanitizeNextPath("//evil.example/phish")).toBe("/dashboard");
    expect(sanitizeNextPath("/\\evil.example")).toBe("/dashboard");
    expect(sanitizeNextPath("javascript:alert(1)")).toBe("/dashboard");
    expect(sanitizeNextPath("/ok\r\nSet-Cookie: a=b")).toBe("/dashboard");
  });
});

describe("multi-tenant hostname routing and host boundaries (F5, F7)", () => {
  it("classifies platform, merchant subdomain, and BYO custom domains", () => {
    expect(classifyHost("bizstorerify.com", "bizstorerify.com")).toEqual({ kind: "marketing" });
    expect(classifyHost("www.bizstorerify.com", "bizstorerify.com")).toEqual({ kind: "marketing" });
    expect(classifyHost("app.bizstorerify.com", "bizstorerify.com")).toEqual({ kind: "app" });
    expect(classifyHost("admin.bizstorerify.com", "bizstorerify.com")).toEqual({ kind: "admin" });
    expect(classifyHost("amanda.bizstorerify.com", "bizstorerify.com")).toEqual({
      kind: "storefront",
      tenantKey: "amanda",
    });
    expect(classifyHost("amandaboutique.com", "bizstorerify.com")).toEqual({
      kind: "storefront",
      tenantKey: "amandaboutique.com",
    });
    expect(classifyHost("localhost:3000", "localhost:3000")).toEqual({ kind: "app" });
    expect(classifyHost("a.b.bizstorerify.com", "bizstorerify.com")).toEqual({ kind: "marketing" });
    expect(classifyHost("evil.com,bizstorerify.com", "bizstorerify.com")).toEqual({
      kind: "marketing",
    });
  });

  it("enforces admin, storefront API, and internal /sites path boundaries", () => {
    expect(isStorefrontApiPathAllowed("/api/health")).toBe(true);
    expect(isStorefrontApiPathAllowed("/api/admin/users")).toBe(false);
    expect(isAdminHostPathAllowed("/admin")).toBe(true);
    expect(isAdminHostPathAllowed("/dashboard")).toBe(false);
    expect(isAdminHostPathAllowed("/sites/foo")).toBe(false);
    expect(isInternalSitesPath("/sites/foo")).toBe(true);
    expect(isAdminPath("/admin/mfa")).toBe(true);
  });

  it("strips spoofed client x-bizstorerify-* headers", () => {
    const incoming = new Headers({
      host: "amanda.bizstorerify.com",
      "x-bizstorerify-tenant-key": "victim-store",
      "X-Bizstorerify-Admin": "true",
    });
    const clean = stripInternalHeaders(incoming);
    expect(clean.get("host")).toBe("amanda.bizstorerify.com");
    expect(clean.get("x-bizstorerify-tenant-key")).toBeNull();
    expect(clean.get("x-bizstorerify-admin")).toBeNull();
  });
});

describe("safe private digital-file download headers (F6)", () => {
  it("sanitizes filenames and enforces attachment + nosniff", () => {
    expect(sanitizeDownloadFilename("../../evil\r\n\"file.html")).toBe("evilfile.html");
    const hdrs = buildSafeDownloadHeaders("ebook/My Guide.pdf", "application/pdf");
    expect(hdrs["Content-Disposition"]).toBe('attachment; filename="My Guide.pdf"');
    expect(hdrs["X-Content-Type-Options"]).toBe("nosniff");
    expect(hdrs["Cache-Control"]).toContain("no-store");
  });
});
