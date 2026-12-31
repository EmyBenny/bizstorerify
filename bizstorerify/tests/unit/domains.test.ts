import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import {
  extractRootDomain,
  generateVerificationToken,
  getPrimaryDomainRedirectUrl,
  isSafeRedirectHostname,
  matchesVerificationToken,
  toMerchantDomainDisplayStatus,
  validateCustomDomainInput,
} from "@/lib/domains/validation";
import {
  buildClientDnsGuides,
  formatEmailProviderName,
  getDisplayStatusMeta,
  getSslStatusMeta,
  isDomainEligibleForPrimary,
} from "@/lib/domains/display";
import { buildDnsProviderGuides, buildRequiredDnsRecords } from "@/lib/domains/instructions";
import { detectEmailProviderFromRecords } from "@/lib/domains/dns-inspector";
import { isVercelDomainApiConfigured, VercelHostingDomainProvider } from "@/lib/domains/vercel";
import { classifyHost, isStorefrontApiPathAllowed, stripInternalHeaders } from "@/lib/security/headers";

describe("domain format validation & reserved-domain blocking", () => {
  it("accepts valid root domains, www subdomains, and multi-part TLDs", () => {
    const root = validateCustomDomainInput("AmandaBoutique.COM", "bizstorerify.com");
    expect(root.ok).toBe(true);
    if (root.ok) {
      expect(root.value.hostname).toBe("amandaboutique.com");
      expect(root.value.rootDomain).toBe("amandaboutique.com");
      expect(root.value.isRootDomain).toBe(true);
      expect(root.value.isWwwSubdomain).toBe(false);
      expect(root.value.verificationTxtHost).toBe("_bizstorerify-verify");
      expect(root.value.verificationTxtFqdn).toBe("_bizstorerify-verify.amandaboutique.com");
    }

    const www = validateCustomDomainInput("www.amandaboutique.com.ng", "bizstorerify.com");
    expect(www.ok).toBe(true);
    if (www.ok) {
      expect(www.value.rootDomain).toBe("amandaboutique.com.ng");
      expect(www.value.isRootDomain).toBe(false);
      expect(www.value.isWwwSubdomain).toBe(true);
      expect(www.value.subLabel).toBe("www");
      expect(www.value.verificationTxtHost).toBe("_bizstorerify-verify.www");
    }

    expect(extractRootDomain("shop.brand.co.uk")).toBe("brand.co.uk");
  });

  it("blocks invalid formats, schemes, paths, ports, wildcards, emails, IPs, and reserved Bizstorerify domains", () => {
    const invalidInputs = [
      "",
      "https://example.store",
      "shop.example.store/products",
      "shop.example.store:3000",
      "*.example.store",
      "info@example.store",
      "127.0.0.1",
      "192.168.1.1",
      "::1",
      "localhost",
      "bizstorerify.com",
      "myshop.bizstorerify.com",
      "admin.bizstorerify.com",
      "preview.vercel.app",
      "bad..domain.com",
      "-leading.com",
      "trailing-.com",
      "a.b.example.com",
      "nodot",
    ];

    for (const input of invalidInputs) {
      const res = validateCustomDomainInput(input, "bizstorerify.com");
      expect(res.ok, `Expected "${input}" to be rejected`).toBe(false);
    }
  });
});

describe("verification token generation & constant-time matching", () => {
  it("generates unique prefixed tokens and verifies exact matches safely", () => {
    const t1 = generateVerificationToken();
    const t2 = generateVerificationToken();
    expect(t1).toMatch(/^bizstorerify-verify=[A-Za-z0-9_-]{32}$/);
    expect(t1).not.toBe(t2);
    expect(matchesVerificationToken(t1, t1)).toBe(true);
    expect(matchesVerificationToken(`  ${t1}  `, t1)).toBe(true);
    expect(matchesVerificationToken(t1, t2)).toBe(false);
    expect(matchesVerificationToken("bizstorerify-verify=short", t1)).toBe(false);
    expect(matchesVerificationToken("", t1)).toBe(false);
  });
});

describe("8-state domain status mapping & primary eligibility", () => {
  it("maps database states to all 8 merchant-facing statuses", () => {
    expect(toMerchantDomainDisplayStatus("draft", "none")).toBe("not_connected");
    expect(toMerchantDomainDisplayStatus("pending_dns", "none")).toBe("pending_verification");
    expect(toMerchantDomainDisplayStatus("dns_verified", "none")).toBe("dns_configuration_required");
    expect(toMerchantDomainDisplayStatus("verifying", "none")).toBe("verifying");
    expect(toMerchantDomainDisplayStatus("ssl_provisioning", "pending")).toBe("ssl_provisioning");
    expect(toMerchantDomainDisplayStatus("active", "pending")).toBe("ssl_provisioning");
    expect(toMerchantDomainDisplayStatus("active", "active")).toBe("connected");
    expect(toMerchantDomainDisplayStatus("failed", "failed")).toBe("failed");
    expect(toMerchantDomainDisplayStatus("misconfigured", "none")).toBe("failed");
    expect(toMerchantDomainDisplayStatus("disconnected", "none")).toBe("disconnected");
    expect(toMerchantDomainDisplayStatus("suspended", "none")).toBe("disconnected");

    expect(getDisplayStatusMeta("connected").label).toBe("Connected");
    expect(getSslStatusMeta("active").label).toBe("SSL active");
    expect(isDomainEligibleForPrimary("active")).toBe(true);
    expect(isDomainEligibleForPrimary("pending_dns")).toBe(false);
    expect(isDomainEligibleForPrimary("dns_verified")).toBe(false);
    expect(isDomainEligibleForPrimary("disconnected")).toBe(false);
    expect(isDomainEligibleForPrimary("failed")).toBe(false);
  });
});

describe("DNS configuration instructions & email DNS preservation", () => {
  it("generates required TXT + A/CNAME records and guides for all 5 DNS providers", () => {
    const token = "bizstorerify-verify=testtoken1234567890123456";
    const rootRecords = buildRequiredDnsRecords({
      hostname: "business.com",
      isRootDomain: true,
      verificationToken: token,
    });
    expect(rootRecords).toHaveLength(2);
    expect(rootRecords[0]?.type).toBe("TXT");
    expect(rootRecords[0]?.name).toBe("_bizstorerify-verify");
    expect(rootRecords[1]?.type).toBe("A");
    expect(rootRecords[1]?.name).toBe("@");

    const wwwRecords = buildRequiredDnsRecords({
      hostname: "www.business.com",
      isRootDomain: false,
      verificationToken: token,
    });
    expect(wwwRecords[0]?.name).toBe("_bizstorerify-verify.www");
    expect(wwwRecords[1]?.type).toBe("CNAME");
    expect(wwwRecords[1]?.name).toBe("www");

    const serverGuides = buildDnsProviderGuides({
      hostname: "business.com",
      isRootDomain: true,
      verificationToken: token,
    });
    const clientGuides = buildClientDnsGuides({
      hostname: "business.com",
      isRootDomain: true,
      verificationToken: token,
      verificationTxtHost: "_bizstorerify-verify",
      targetIp: "76.76.21.21",
      cnameTarget: "cname.vercel-dns.com",
    });

    const ids = serverGuides.map((g) => g.id);
    expect(ids).toEqual(["cloudflare", "godaddy", "namecheap", "hostinger", "standard"]);
    expect(clientGuides.map((g) => g.id)).toEqual(ids);

    // Cloudflare must explicitly warn about DNS-only / grey cloud
    const cf = serverGuides.find((g) => g.id === "cloudflare")!;
    expect(cf.records[1]?.proxyNote).toContain("DNS only");
    expect(cf.emailWarning).toContain("MX");
    expect(cf.emailWarning).toContain("SPF");
    expect(cf.emailWarning).toContain("DKIM");
    expect(cf.emailWarning).toContain("DMARC");
  });

  it("detects Google Workspace, Microsoft 365, Zoho Mail, Custom MX, and preserves SPF/DKIM/DMARC", () => {
    const spf = { type: "TXT" as const, name: "biz.com", value: "v=spf1 include:_spf.google.com ~all" };
    const dkim = { type: "TXT" as const, name: "google._domainkey.biz.com", value: "v=DKIM1; k=rsa; p=ABC" };
    const dmarc = { type: "TXT" as const, name: "_dmarc.biz.com", value: "v=DMARC1; p=quarantine;" };

    const google = detectEmailProviderFromRecords([
      { type: "MX", name: "biz.com", value: "aspmx.l.google.com", priority: 1 },
      spf,
      dkim,
      dmarc,
    ]);
    expect(google.provider).toBe("google_workspace");
    expect(google.protectedRecords).toHaveLength(4);
    expect(formatEmailProviderName(google.provider)).toBe("Google Workspace");

    const ms = detectEmailProviderFromRecords([
      { type: "MX", name: "biz.com", value: "biz-com.mail.protection.outlook.com", priority: 0 },
    ]);
    expect(ms.provider).toBe("microsoft_365");

    const zoho = detectEmailProviderFromRecords([
      { type: "MX", name: "biz.com", value: "mx.zoho.com", priority: 10 },
    ]);
    expect(zoho.provider).toBe("zoho_mail");

    const custom = detectEmailProviderFromRecords([
      { type: "MX", name: "biz.com", value: "mail.privatehost.ng", priority: 10 },
    ]);
    expect(custom.provider).toBe("custom_mx");

    const none = detectEmailProviderFromRecords([]);
    expect(none.provider).toBe("none");
  });
});

describe("canonical redirects, loop prevention & host-header safety", () => {
  it("redirects secondary verified hosts to canonical primary without loops", () => {
    expect(
      getPrimaryDomainRedirectUrl({
        incomingHost: "amanda.bizstorerify.com",
        canonicalHostname: "amandaboutique.com",
        pathname: "/shop",
        search: "?sort=new",
        isPreview: false,
        isApiRoute: false,
      }),
    ).toBe("https://amandaboutique.com/shop?sort=new");

    // Loop prevention: already on primary host
    expect(
      getPrimaryDomainRedirectUrl({
        incomingHost: "amandaboutique.com",
        canonicalHostname: "amandaboutique.com",
        pathname: "/shop",
        search: "",
        isPreview: false,
        isApiRoute: false,
      }),
    ).toBeNull();

    // Never redirect previews or API calls
    expect(
      getPrimaryDomainRedirectUrl({
        incomingHost: "amanda.bizstorerify.com",
        canonicalHostname: "amandaboutique.com",
        pathname: "/shop",
        search: "?preview=tok",
        isPreview: true,
        isApiRoute: false,
      }),
    ).toBeNull();
    expect(
      getPrimaryDomainRedirectUrl({
        incomingHost: "amanda.bizstorerify.com",
        canonicalHostname: "amandaboutique.com",
        pathname: "/api/storefront/amanda/cart",
        search: "",
        isPreview: false,
        isApiRoute: true,
      }),
    ).toBeNull();

    // Blocks unsafe canonical values
    expect(isSafeRedirectHostname("evil.com/path")).toBe(false);
    expect(isSafeRedirectHostname("evil.com@good.com")).toBe(false);
    expect(isSafeRedirectHostname("a,b.com")).toBe(false);
  });

  it("allows storefront APIs while blocking admin APIs and spoofed headers", () => {
    expect(classifyHost("shop.merchant.com", "bizstorerify.com")).toEqual({
      kind: "storefront",
      tenantKey: "shop.merchant.com",
    });
    expect(isStorefrontApiPathAllowed("/api/health")).toBe(true);
    expect(isStorefrontApiPathAllowed("/api/storefront/amanda/cart")).toBe(true);
    expect(isStorefrontApiPathAllowed("/api/orders/export")).toBe(false);
    expect(isStorefrontApiPathAllowed("/api/admin/tenants")).toBe(false);

    const cleaned = stripInternalHeaders(
      new Headers({
        host: "shop.merchant.com",
        "x-bizstorerify-custom-domain": "spoofed.com",
        "x-bizstorerify-tenant-key": "other-tenant",
      }),
    );
    expect(cleaned.get("x-bizstorerify-custom-domain")).toBeNull();
    expect(cleaned.get("x-bizstorerify-tenant-key")).toBeNull();
  });
});

describe("Vercel domain API adapter (unit mocked)", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    delete process.env.VERCEL_API_TOKEN;
    delete process.env.VERCEL_PROJECT_ID;
    delete process.env.VERCEL_TEAM_ID;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("reports honestly when Vercel credentials are unavailable (never fakes connected/SSL)", async () => {
    expect(isVercelDomainApiConfigured()).toBe(false);
    const provider = new VercelHostingDomainProvider();
    const res = await provider.getDetailedStatus("amandaboutique.com");
    expect(res.configured).toBe(false);
    expect(res.verified).toBe(false);
    expect(res.sslStatus).toBe("none");
  });

  it("reports connected + active SSL only when Vercel confirms verified and not misconfigured", async () => {
    process.env.VERCEL_API_TOKEN = "test_token_placeholder";
    process.env.VERCEL_PROJECT_ID = "prj_test_123";
    expect(isVercelDomainApiConfigured()).toBe(true);

    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("/config")) {
        return new Response(JSON.stringify({ misconfigured: false }), { status: 200 });
      }
      return new Response(JSON.stringify({ name: "amandaboutique.com", verified: true }), {
        status: 200,
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const provider = new VercelHostingDomainProvider();
    const status = await provider.getDetailedStatus("amandaboutique.com");
    expect(status.configured).toBe(true);
    expect(status.verified).toBe(true);
    expect(status.misconfigured).toBe(false);
    expect(status.sslStatus).toBe("active");
  });

  it("keeps SSL pending when Vercel domain is verified but DNS config is still misconfigured", async () => {
    process.env.VERCEL_API_TOKEN = "test_token_placeholder";
    process.env.VERCEL_PROJECT_ID = "prj_test_123";

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("/config")) {
          return new Response(JSON.stringify({ misconfigured: true }), { status: 200 });
        }
        return new Response(JSON.stringify({ name: "amandaboutique.com", verified: true }), {
          status: 200,
        });
      }),
    );

    const provider = new VercelHostingDomainProvider();
    const status = await provider.getDetailedStatus("amandaboutique.com");
    expect(status.verified).toBe(true);
    expect(status.misconfigured).toBe(true);
    expect(status.sslStatus).toBe("pending");
  });
});
