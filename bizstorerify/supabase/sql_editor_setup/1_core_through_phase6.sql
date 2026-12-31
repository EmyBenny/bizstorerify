-- ===== 20261230000001_enums_and_helpers.sql =====
-- ==============================================================================
-- Bizstorerify Migration 0001: Private Schema, Enums & Core Trigger Helpers
-- Phase 1 — Multi-Tenant Foundation
-- ==============================================================================

-- Dedicated schema for SECURITY DEFINER helpers & internal triggers.
-- PostgREST / Supabase Data API does NOT expose the "private" schema by default.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- Core enums aligned with the approved Phase 0 architecture.
CREATE TYPE public.platform_admin_role AS ENUM (
  'super_admin',
  'ops',
  'support',
  'finance'
);

CREATE TYPE public.tenant_lifecycle AS ENUM (
  'active',
  'past_due',
  'grace_period',
  'suspended',
  'subdomain_reserved',
  'eligible_for_release',
  'closed'
);

CREATE TYPE public.tenant_role AS ENUM (
  'owner',
  'admin',
  'manager',
  'staff'
);

CREATE TYPE public.member_status AS ENUM (
  'active',
  'suspended'
);

CREATE TYPE public.domain_type AS ENUM (
  'subdomain',
  'custom_external',
  'custom_managed'
);

CREATE TYPE public.domain_status AS ENUM (
  'draft',
  'pending_dns',
  'dns_verified',
  'ssl_provisioning',
  'active',
  'misconfigured',
  'expired',
  'suspended',
  'released'
);

CREATE TYPE public.ssl_status AS ENUM (
  'none',
  'pending',
  'active',
  'failed'
);

CREATE TYPE public.billing_interval AS ENUM (
  'monthly',
  'annual'
);

-- Shared updated_at trigger function with locked search_path.
CREATE OR REPLACE FUNCTION private.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

-- ===== 20261230000002_identity_tenants_stores.sql =====
-- ==============================================================================
-- Bizstorerify Migration 0002: Identity, Tenancy, Stores, Domains, Plans & Audit
-- Structural tenant integrity enforced via composite (tenant_id, id) foreign keys.
-- Monetary amounts use BIGINT minor units (kobo/cents) + ISO 4217 currency code.
-- ==============================================================================

-- 1. User profiles (1:1 with auth.users)
CREATE TABLE public.user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  phone TEXT,
  avatar_path TEXT,
  preferred_locale TEXT NOT NULL DEFAULT 'en-NG',
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE TRIGGER trg_user_profiles_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- 2. Platform super admins (completely separate plane from merchant roles)
CREATE TABLE public.platform_admins (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  role public.platform_admin_role NOT NULL,
  mfa_required BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE TRIGGER trg_platform_admins_updated_at
  BEFORE UPDATE ON public.platform_admins
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- 3. Reserved subdomains blocklist (prevents system & brand impersonation)
CREATE TABLE public.reserved_subdomains (
  label TEXT PRIMARY KEY
    CHECK (label ~ '^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$'),
  reason TEXT NOT NULL,
  cooldown_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

-- 4. Platform settings
CREATE TABLE public.platform_settings (
  key TEXT PRIMARY KEY,
  value_json JSONB NOT NULL,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

-- 5. Tenants (independent merchant business accounts)
CREATE TABLE public.tenants (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  business_name TEXT NOT NULL CHECK (char_length(trim(business_name)) BETWEEN 2 AND 120),
  slug TEXT NOT NULL UNIQUE
    CHECK (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$'),
  country_code CHAR(2) NOT NULL DEFAULT 'NG'
    CHECK (country_code ~ '^[A-Z]{2}$'),
  base_currency CHAR(3) NOT NULL DEFAULT 'NGN'
    CHECK (base_currency ~ '^[A-Z]{3}$'),
  lifecycle_status public.tenant_lifecycle NOT NULL DEFAULT 'active',
  status_changed_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  owner_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  support_email TEXT,
  tax_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE TRIGGER trg_tenants_updated_at
  BEFORE UPDATE ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- 6. Tenant memberships (users can belong to multiple independent businesses)
CREATE TABLE public.tenant_memberships (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.tenant_role NOT NULL,
  status public.member_status NOT NULL DEFAULT 'active',
  invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, user_id)
);

CREATE INDEX idx_tenant_memberships_user_lookup
  ON public.tenant_memberships (user_id, tenant_id, status);

CREATE TRIGGER trg_tenant_memberships_updated_at
  BEFORE UPDATE ON public.tenant_memberships
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- Prevent removing, demoting, or suspending the last active owner of a tenant.
CREATE OR REPLACE FUNCTION private.ensure_active_tenant_owner()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_remaining_owners INTEGER;
BEGIN
  IF (TG_OP = 'DELETE' AND OLD.role = 'owner' AND OLD.status = 'active')
     OR (
       TG_OP = 'UPDATE'
       AND OLD.role = 'owner'
       AND OLD.status = 'active'
       AND (NEW.role <> 'owner' OR NEW.status <> 'active')
     )
  THEN
    SELECT pg_catalog.count(*)
      INTO v_remaining_owners
      FROM public.tenant_memberships
     WHERE tenant_id = OLD.tenant_id
       AND id <> OLD.id
       AND role = 'owner'
       AND status = 'active';

    IF v_remaining_owners < 1 THEN
      RAISE EXCEPTION 'Cannot remove or demote the last active owner of a tenant.';
    END IF;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER trg_ensure_active_tenant_owner
  BEFORE UPDATE OR DELETE ON public.tenant_memberships
  FOR EACH ROW EXECUTE FUNCTION private.ensure_active_tenant_owner();

-- 7. Staff granular permission overrides
CREATE TABLE public.staff_permissions (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL,
  membership_id UUID NOT NULL,
  permission_key TEXT NOT NULL CHECK (permission_key ~ '^[a-z][a-z0-9._-]{2,64}$'),
  granted BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, membership_id, permission_key),
  FOREIGN KEY (tenant_id, membership_id)
    REFERENCES public.tenant_memberships (tenant_id, id)
    ON DELETE CASCADE
);

CREATE TRIGGER trg_staff_permissions_updated_at
  BEFORE UPDATE ON public.staff_permissions
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- 8. Staff invitations (stores only token SHA-256 hash, never plaintext token)
CREATE TABLE public.tenant_invitations (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role public.tenant_role NOT NULL CHECK (role <> 'owner'),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  invited_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX idx_tenant_invitations_tenant
  ON public.tenant_invitations (tenant_id, expires_at);

-- 9. Stores (supports multi-store per tenant later without breaking 1:1 MVP)
CREATE TABLE public.stores (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 120),
  subdomain TEXT NOT NULL UNIQUE
    CHECK (subdomain ~ '^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$'),
  is_live BOOLEAN NOT NULL DEFAULT true,
  default_currency CHAR(3) NOT NULL DEFAULT 'NGN'
    CHECK (default_currency ~ '^[A-Z]{3}$'),
  timezone TEXT NOT NULL DEFAULT 'Africa/Lagos',
  contact_email TEXT,
  contact_phone TEXT,
  subdomain_released_at TIMESTAMPTZ,
  storefront_version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id)
);

CREATE INDEX idx_stores_tenant ON public.stores (tenant_id);

CREATE TRIGGER trg_stores_updated_at
  BEFORE UPDATE ON public.stores
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- Block reserved subdomains and cooldown labels on insert/update.
CREATE OR REPLACE FUNCTION private.check_reserved_subdomain()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM public.reserved_subdomains r
     WHERE r.label = NEW.subdomain
       AND (r.cooldown_until IS NULL OR r.cooldown_until > pg_catalog.now())
  ) THEN
    RAISE EXCEPTION 'Subdomain "%" is reserved and cannot be used.', NEW.subdomain
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_stores_check_reserved_subdomain
  BEFORE INSERT OR UPDATE OF subdomain ON public.stores
  FOR EACH ROW EXECUTE FUNCTION private.check_reserved_subdomain();

-- 10. Domains (subdomain + BYO custom domain + future managed domains)
CREATE TABLE public.domains (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL,
  store_id UUID NOT NULL,
  hostname TEXT NOT NULL UNIQUE,
  type public.domain_type NOT NULL,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  status public.domain_status NOT NULL DEFAULT 'draft',
  ssl_status public.ssl_status NOT NULL DEFAULT 'none',
  verification_token TEXT,
  hosting_provider TEXT,
  hosting_provider_ref TEXT,
  registrar_provider TEXT,
  registrar_ref TEXT,
  auto_renew BOOLEAN NOT NULL DEFAULT false,
  expires_at TIMESTAMPTZ,
  last_checked_at TIMESTAMPTZ,
  last_error TEXT,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, store_id)
    REFERENCES public.stores (tenant_id, id)
    ON DELETE RESTRICT
);

CREATE UNIQUE INDEX idx_domains_primary_per_store
  ON public.domains (store_id)
  WHERE is_primary = true;

CREATE INDEX idx_domains_tenant_store ON public.domains (tenant_id, store_id);

CREATE TRIGGER trg_domains_updated_at
  BEFORE UPDATE ON public.domains
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- 11. Subscription plans (BIGINT minor units — NGN kobo default)
CREATE TABLE public.subscription_plans (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  monthly_price_minor BIGINT NOT NULL CHECK (monthly_price_minor >= 0),
  annual_price_minor BIGINT NOT NULL CHECK (annual_price_minor >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'NGN' CHECK (currency ~ '^[A-Z]{3}$'),
  limits_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

-- 12. Subscriptions (tracks full overdue lifecycle independently of add-ons)
CREATE TABLE public.subscriptions (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE RESTRICT,
  plan_id UUID NOT NULL REFERENCES public.subscription_plans(id) ON DELETE RESTRICT,
  billing_interval public.billing_interval NOT NULL DEFAULT 'monthly',
  status public.tenant_lifecycle NOT NULL DEFAULT 'active',
  current_period_start TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  past_due_at TIMESTAMPTZ,
  grace_ends_at TIMESTAMPTZ,
  suspended_at TIMESTAMPTZ,
  reservation_ends_at TIMESTAMPTZ,
  release_eligible_at TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT false,
  provider_customer_code TEXT,
  provider_subscription_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX idx_subscriptions_lifecycle_sweep
  ON public.subscriptions (status, grace_ends_at, suspended_at, reservation_ends_at);

CREATE TRIGGER trg_subscriptions_updated_at
  BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- 13. Append-only audit logs (immutable security trail)
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
  actor_type TEXT NOT NULL
    CHECK (actor_type IN ('merchant_user', 'platform_admin', 'system', 'webhook')),
  actor_id UUID,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  before_json JSONB,
  after_json JSONB,
  ip_hash TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX idx_audit_logs_tenant_created
  ON public.audit_logs (tenant_id, created_at DESC);
CREATE INDEX idx_audit_logs_created
  ON public.audit_logs (created_at DESC);

-- Prevent updates/deletes on audit_logs even from elevated roles using triggers.
CREATE OR REPLACE FUNCTION private.prevent_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only and cannot be modified or deleted.';
END;
$$;

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION private.prevent_audit_log_mutation();

-- 14. Auto-create user_profiles row on Supabase Auth signup.
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.user_profiles (id, full_name)
  VALUES (
    NEW.id,
    NULLIF(pg_catalog.btrim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), '')
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.handle_new_user();

-- 15. Atomic onboarding RPC: creates tenant + owner membership + store + subdomain + free plan + audit log.
CREATE OR REPLACE FUNCTION public.create_tenant_with_store(
  p_business_name TEXT,
  p_store_name TEXT,
  p_subdomain TEXT,
  p_country_code CHAR(2) DEFAULT 'NG',
  p_currency CHAR(3) DEFAULT 'NGN',
  p_root_domain TEXT DEFAULT 'bizstorerify.com'
)
RETURNS TABLE (
  tenant_id UUID,
  store_id UUID,
  subdomain TEXT,
  hostname TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_clean_sub TEXT := pg_catalog.lower(pg_catalog.btrim(p_subdomain));
  v_clean_root TEXT := pg_catalog.lower(pg_catalog.btrim(p_root_domain));
  v_tenant_id UUID;
  v_store_id UUID;
  v_free_plan_id UUID;
  v_hostname TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF v_clean_sub !~ '^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$' THEN
    RAISE EXCEPTION 'Subdomain must be 3-63 lowercase letters, numbers, or hyphens.'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.reserved_subdomains r
     WHERE r.label = v_clean_sub
       AND (r.cooldown_until IS NULL OR r.cooldown_until > pg_catalog.now())
  ) THEN
    RAISE EXCEPTION 'This subdomain is reserved. Please choose another.'
      USING ERRCODE = '22023';
  END IF;

  SELECT id INTO v_free_plan_id
    FROM public.subscription_plans
   WHERE code = 'free' AND is_active = true
   LIMIT 1;

  IF v_free_plan_id IS NULL THEN
    RAISE EXCEPTION 'Default Free subscription plan is not configured.';
  END IF;

  INSERT INTO public.tenants (
    business_name,
    slug,
    country_code,
    base_currency,
    owner_user_id
  ) VALUES (
    pg_catalog.btrim(p_business_name),
    v_clean_sub,
    pg_catalog.upper(p_country_code),
    pg_catalog.upper(p_currency),
    v_user_id
  )
  RETURNING id INTO v_tenant_id;

  INSERT INTO public.tenant_memberships (tenant_id, user_id, role, status)
  VALUES (v_tenant_id, v_user_id, 'owner', 'active');

  INSERT INTO public.stores (
    tenant_id,
    name,
    subdomain,
    default_currency,
    is_live
  ) VALUES (
    v_tenant_id,
    pg_catalog.btrim(p_store_name),
    v_clean_sub,
    pg_catalog.upper(p_currency),
    true
  )
  RETURNING id INTO v_store_id;

  v_hostname := v_clean_sub || '.' || v_clean_root;

  INSERT INTO public.domains (
    tenant_id,
    store_id,
    hostname,
    type,
    is_primary,
    status,
    ssl_status,
    verified_at
  ) VALUES (
    v_tenant_id,
    v_store_id,
    v_hostname,
    'subdomain',
    true,
    'active',
    'active',
    pg_catalog.now()
  );

  INSERT INTO public.subscriptions (
    tenant_id,
    plan_id,
    billing_interval,
    status,
    current_period_start
  ) VALUES (
    v_tenant_id,
    v_free_plan_id,
    'monthly',
    'active',
    pg_catalog.now()
  );

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    after_json
  ) VALUES (
    v_tenant_id,
    'merchant_user',
    v_user_id,
    'tenant.created',
    'tenant',
    v_tenant_id::text,
    pg_catalog.jsonb_build_object(
      'business_name', pg_catalog.btrim(p_business_name),
      'store_id', v_store_id,
      'subdomain', v_clean_sub,
      'currency', pg_catalog.upper(p_currency)
    )
  );

  RETURN QUERY SELECT v_tenant_id, v_store_id, v_clean_sub, v_hostname;
END;
$$;

-- 16. Public storefront context RPC (exposes ONLY non-sensitive public store info).
CREATE OR REPLACE FUNCTION public.get_public_storefront_context(p_key TEXT)
RETURNS TABLE (
  tenant_id UUID,
  store_id UUID,
  store_name TEXT,
  subdomain TEXT,
  default_currency CHAR(3),
  lifecycle_status public.tenant_lifecycle,
  is_live BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clean TEXT := pg_catalog.lower(pg_catalog.btrim(p_key));
BEGIN
  RETURN QUERY
  SELECT
    t.id,
    s.id,
    s.name,
    s.subdomain,
    s.default_currency,
    t.lifecycle_status,
    s.is_live
  FROM public.stores s
  JOIN public.tenants t ON t.id = s.tenant_id
  LEFT JOIN public.domains d ON d.store_id = s.id AND d.hostname = v_clean AND d.status = 'active'
  WHERE s.subdomain = v_clean OR d.hostname = v_clean
  LIMIT 1;
END;
$$;

-- ===== 20261230000003_rls_and_storage.sql =====
-- ==============================================================================
-- Bizstorerify Migration 0003: Row Level Security (RLS), Grants & Storage Isolation
-- Every table uses ENABLE + FORCE ROW LEVEL SECURITY.
-- Zero direct anonymous table reads on tenant data; storefront reads go via RPC.
-- ==============================================================================

-- 1. Security-definer authorization helpers (search_path locked, initPlan-safe).
CREATE OR REPLACE FUNCTION private.is_tenant_member(
  p_tenant_id UUID,
  p_roles public.tenant_role[] DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.tenant_memberships m
     WHERE m.tenant_id = p_tenant_id
       AND m.user_id = (SELECT auth.uid())
       AND m.status = 'active'
       AND (p_roles IS NULL OR m.role = ANY (p_roles))
  );
$$;

-- Platform admin check strictly requires MFA assurance level 2 (aal2).
CREATE OR REPLACE FUNCTION private.is_platform_admin(
  p_roles public.platform_admin_role[] DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.platform_admins pa
     WHERE pa.user_id = (SELECT auth.uid())
       AND pa.is_active = true
       AND (p_roles IS NULL OR pa.role = ANY (p_roles))
       AND (
         pa.mfa_required = false
         OR COALESCE((SELECT auth.jwt() ->> 'aal'), 'aal1') = 'aal2'
       )
  );
$$;

REVOKE ALL ON FUNCTION private.is_tenant_member(UUID, public.tenant_role[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_tenant_member(UUID, public.tenant_role[]) TO authenticated, service_role;

REVOKE ALL ON FUNCTION private.is_platform_admin(public.platform_admin_role[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_platform_admin(public.platform_admin_role[]) TO authenticated, service_role;

-- Explicit RPC execution permissions.
REVOKE ALL ON FUNCTION public.create_tenant_with_store(TEXT, TEXT, TEXT, CHAR, CHAR, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_tenant_with_store(TEXT, TEXT, TEXT, CHAR, CHAR, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.get_public_storefront_context(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_storefront_context(TEXT) TO anon, authenticated, service_role;

-- Harden append-only audit log permissions.
REVOKE UPDATE, DELETE, TRUNCATE ON public.audit_logs FROM PUBLIC, anon, authenticated;

-- 2. Enable and FORCE RLS on every table.
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles FORCE ROW LEVEL SECURITY;

ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_admins FORCE ROW LEVEL SECURITY;

ALTER TABLE public.reserved_subdomains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reserved_subdomains FORCE ROW LEVEL SECURITY;

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings FORCE ROW LEVEL SECURITY;

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenants FORCE ROW LEVEL SECURITY;

ALTER TABLE public.tenant_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_memberships FORCE ROW LEVEL SECURITY;

ALTER TABLE public.staff_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_permissions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.tenant_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_invitations FORCE ROW LEVEL SECURITY;

ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stores FORCE ROW LEVEL SECURITY;

ALTER TABLE public.domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.domains FORCE ROW LEVEL SECURITY;

ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_plans FORCE ROW LEVEL SECURITY;

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs FORCE ROW LEVEL SECURITY;

-- 3. Policies: user_profiles
CREATE POLICY user_profiles_select_self
  ON public.user_profiles FOR SELECT
  TO authenticated
  USING (id = (SELECT auth.uid()) OR private.is_platform_admin());

CREATE POLICY user_profiles_update_self
  ON public.user_profiles FOR UPDATE
  TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

-- 4. Policies: platform_admins (users can check ONLY their own row; super_admin w/ aal2 manages)
CREATE POLICY platform_admins_select_own_or_super
  ON public.platform_admins FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR private.is_platform_admin(ARRAY['super_admin']::public.platform_admin_role[])
  );

CREATE POLICY platform_admins_manage_super
  ON public.platform_admins FOR ALL
  TO authenticated
  USING (private.is_platform_admin(ARRAY['super_admin']::public.platform_admin_role[]))
  WITH CHECK (private.is_platform_admin(ARRAY['super_admin']::public.platform_admin_role[]));

-- 5. Policies: reserved_subdomains
CREATE POLICY reserved_subdomains_read_authenticated
  ON public.reserved_subdomains FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY reserved_subdomains_manage_admin
  ON public.reserved_subdomains FOR ALL
  TO authenticated
  USING (private.is_platform_admin(ARRAY['super_admin', 'ops']::public.platform_admin_role[]))
  WITH CHECK (private.is_platform_admin(ARRAY['super_admin', 'ops']::public.platform_admin_role[]));

-- 6. Policies: platform_settings
CREATE POLICY platform_settings_admin_only
  ON public.platform_settings FOR ALL
  TO authenticated
  USING (private.is_platform_admin(ARRAY['super_admin', 'ops']::public.platform_admin_role[]))
  WITH CHECK (private.is_platform_admin(ARRAY['super_admin', 'ops']::public.platform_admin_role[]));

-- 7. Policies: tenants (direct INSERT denied; merchants onboard via atomic RPC)
CREATE POLICY tenants_select_member_or_admin
  ON public.tenants FOR SELECT
  TO authenticated
  USING (
    private.is_tenant_member(id)
    OR private.is_platform_admin()
  );

CREATE POLICY tenants_update_owner_or_admin
  ON public.tenants FOR UPDATE
  TO authenticated
  USING (
    private.is_tenant_member(id, ARRAY['owner', 'admin']::public.tenant_role[])
    OR private.is_platform_admin(ARRAY['super_admin', 'ops']::public.platform_admin_role[])
  )
  WITH CHECK (
    private.is_tenant_member(id, ARRAY['owner', 'admin']::public.tenant_role[])
    OR private.is_platform_admin(ARRAY['super_admin', 'ops']::public.platform_admin_role[])
  );

-- Prevent merchant users from altering privileged tenant lifecycle or ownership fields directly.
CREATE OR REPLACE FUNCTION private.guard_tenant_protected_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.role()) = 'authenticated' AND NOT private.is_platform_admin(ARRAY['super_admin', 'ops']::public.platform_admin_role[]) THEN
    IF NEW.lifecycle_status IS DISTINCT FROM OLD.lifecycle_status THEN
      RAISE EXCEPTION 'Only platform billing or administrators may change lifecycle_status.';
    END IF;
    IF NEW.owner_user_id IS DISTINCT FROM OLD.owner_user_id THEN
      RAISE EXCEPTION 'Ownership transfer must be performed through a dedicated owner workflow.';
    END IF;
    IF NEW.slug IS DISTINCT FROM OLD.slug THEN
      RAISE EXCEPTION 'Tenant slug cannot be modified directly.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_tenants_guard_protected_columns
  BEFORE UPDATE ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION private.guard_tenant_protected_columns();

-- 8. Policies: tenant_memberships
CREATE POLICY tenant_memberships_select
  ON public.tenant_memberships FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR private.is_tenant_member(tenant_id)
    OR private.is_platform_admin()
  );

CREATE POLICY tenant_memberships_manage_non_owner
  ON public.tenant_memberships FOR UPDATE
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
  )
  WITH CHECK (
    private.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[])
    OR (
      private.is_tenant_member(tenant_id, ARRAY['admin']::public.tenant_role[])
      AND role <> 'owner'
    )
  );

CREATE POLICY tenant_memberships_delete_owner_or_admin
  ON public.tenant_memberships FOR DELETE
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[])
    OR (
      private.is_tenant_member(tenant_id, ARRAY['admin']::public.tenant_role[])
      AND role IN ('manager', 'staff')
    )
  );

-- 9. Policies: staff_permissions
CREATE POLICY staff_permissions_select
  ON public.staff_permissions FOR SELECT
  TO authenticated
  USING (private.is_tenant_member(tenant_id) OR private.is_platform_admin());

CREATE POLICY staff_permissions_manage
  ON public.staff_permissions FOR ALL
  TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[]));

-- 10. Policies: tenant_invitations
CREATE POLICY tenant_invitations_select
  ON public.tenant_invitations FOR SELECT
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
    OR private.is_platform_admin()
  );

CREATE POLICY tenant_invitations_manage
  ON public.tenant_invitations FOR INSERT
  TO authenticated
  WITH CHECK (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
    AND role <> 'owner'
  );

CREATE POLICY tenant_invitations_delete
  ON public.tenant_invitations FOR DELETE
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
  );

-- 11. Policies: stores
CREATE POLICY stores_select_member_or_admin
  ON public.stores FOR SELECT
  TO authenticated
  USING (private.is_tenant_member(tenant_id) OR private.is_platform_admin());

CREATE POLICY stores_update_owner_or_admin
  ON public.stores FOR UPDATE
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
    OR private.is_platform_admin(ARRAY['super_admin', 'ops']::public.platform_admin_role[])
  )
  WITH CHECK (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
    OR private.is_platform_admin(ARRAY['super_admin', 'ops']::public.platform_admin_role[])
  );

-- 12. Policies: domains
CREATE POLICY domains_select_member_or_admin
  ON public.domains FOR SELECT
  TO authenticated
  USING (private.is_tenant_member(tenant_id) OR private.is_platform_admin());

CREATE POLICY domains_insert_owner_or_admin
  ON public.domains FOR INSERT
  TO authenticated
  WITH CHECK (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
    AND type = 'custom_external'
    AND status = 'draft'
    AND ssl_status = 'none'
  );

CREATE POLICY domains_delete_owner_or_admin
  ON public.domains FOR DELETE
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
    AND type <> 'subdomain'
  );

-- 13. Policies: subscription_plans (read-only catalog for everyone)
CREATE POLICY subscription_plans_read_active
  ON public.subscription_plans FOR SELECT
  TO anon, authenticated
  USING (is_active = true OR private.is_platform_admin());

CREATE POLICY subscription_plans_manage_admin
  ON public.subscription_plans FOR ALL
  TO authenticated
  USING (private.is_platform_admin(ARRAY['super_admin', 'finance']::public.platform_admin_role[]))
  WITH CHECK (private.is_platform_admin(ARRAY['super_admin', 'finance']::public.platform_admin_role[]));

-- 14. Policies: subscriptions (read-only for owner/admin; mutated only by billing webhooks/service_role)
CREATE POLICY subscriptions_select_owner_admin
  ON public.subscriptions FOR SELECT
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
    OR private.is_platform_admin()
  );

-- 15. Policies: audit_logs (read-only for tenant owner/admin or platform admin; never mutable)
CREATE POLICY audit_logs_select
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (
    (tenant_id IS NOT NULL AND private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[]))
    OR private.is_platform_admin(ARRAY['super_admin', 'ops', 'finance']::public.platform_admin_role[])
  );

-- 16. Storage buckets & tenant-folder isolation (SVG excluded to prevent stored XSS)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'store-public',
    'store-public',
    true,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']
  ),
  (
    'store-private',
    'store-private',
    false,
    104857600,
    NULL
  )
ON CONFLICT (id) DO NOTHING;

CREATE POLICY store_public_write_tenant_member
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'store-public'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND private.is_tenant_member(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'admin', 'manager']::public.tenant_role[]
    )
  );

CREATE POLICY store_public_delete_tenant_member
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'store-public'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND private.is_tenant_member(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'admin', 'manager']::public.tenant_role[]
    )
  );

CREATE POLICY store_private_read_tenant_member
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'store-private'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND private.is_tenant_member(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'admin', 'manager']::public.tenant_role[]
    )
  );

CREATE POLICY store_private_write_tenant_member
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'store-private'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND private.is_tenant_member(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'admin', 'manager']::public.tenant_role[]
    )
  );

-- ===== 20261230000004_phase1_security_remediation.sql =====
-- ==============================================================================
-- Bizstorerify Migration 0004: Phase 1 Security Remediation
-- Resolves audit findings: F2, F3, F4, F5 (DB), F6, and F11.
-- Does NOT weaken any RLS policy or introduce Phase 2 features.
-- ==============================================================================

-- Ensure trusted platform configuration keys exist even before seed.sql runs.
INSERT INTO public.platform_settings (key, value_json) VALUES
  ('canonical_root_domain', '"bizstorerify.com"'::jsonb),
  ('max_tenants_per_user', '5'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- ------------------------------------------------------------------------------
-- F11: Missing Constraints, Normalization & Indexes
-- ------------------------------------------------------------------------------

-- Normalize existing data defensively before adding CHECK constraints.
UPDATE public.domains
   SET hostname = pg_catalog.lower(pg_catalog.btrim(hostname))
 WHERE hostname <> pg_catalog.lower(pg_catalog.btrim(hostname));

UPDATE public.tenant_invitations
   SET email = pg_catalog.lower(pg_catalog.btrim(email))
 WHERE email <> pg_catalog.lower(pg_catalog.btrim(email));

ALTER TABLE public.domains
  ADD CONSTRAINT chk_domains_hostname_normalized
  CHECK (
    hostname = pg_catalog.lower(pg_catalog.btrim(hostname))
    AND hostname ~ '^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$'
    AND hostname NOT LIKE '%..%'
  );

ALTER TABLE public.tenant_invitations
  ADD CONSTRAINT chk_tenant_invitations_email_normalized
  CHECK (
    email = pg_catalog.lower(pg_catalog.btrim(email))
    AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  );

CREATE UNIQUE INDEX IF NOT EXISTS idx_tenant_invitations_unique_pending
  ON public.tenant_invitations (tenant_id, email)
  WHERE accepted_at IS NULL;

ALTER TABLE public.subscriptions
  ADD CONSTRAINT chk_subscriptions_lifecycle_chronology
  CHECK (
    (grace_ends_at IS NULL OR past_due_at IS NULL OR grace_ends_at >= past_due_at)
    AND (suspended_at IS NULL OR grace_ends_at IS NULL OR suspended_at >= grace_ends_at)
    AND (reservation_ends_at IS NULL OR suspended_at IS NULL OR reservation_ends_at >= suspended_at)
    AND (release_eligible_at IS NULL OR reservation_ends_at IS NULL OR release_eligible_at >= reservation_ends_at)
  );

CREATE INDEX IF NOT EXISTS idx_audit_logs_resource
  ON public.audit_logs (resource_type, resource_id, created_at DESC);

-- Keep tenants.lifecycle_status synchronized whenever subscriptions.status changes.
CREATE OR REPLACE FUNCTION private.sync_tenant_lifecycle_from_subscription()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
    UPDATE public.tenants
       SET lifecycle_status = NEW.status,
           status_changed_at = pg_catalog.now(),
           updated_at = pg_catalog.now()
     WHERE id = NEW.tenant_id
       AND lifecycle_status IS DISTINCT FROM NEW.status;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_subscriptions_sync_tenant_lifecycle ON public.subscriptions;
CREATE TRIGGER trg_subscriptions_sync_tenant_lifecycle
  AFTER INSERT OR UPDATE OF status ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION private.sync_tenant_lifecycle_from_subscription();

-- ------------------------------------------------------------------------------
-- F2: Advisory Lock on Reserved Subdomains & Hardened Onboarding RPC
-- ------------------------------------------------------------------------------

-- Serialize subdomain reservation checks against concurrent admin reservations.
CREATE OR REPLACE FUNCTION private.check_reserved_subdomain()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('sub:' || NEW.subdomain, 0));
  IF EXISTS (
    SELECT 1
      FROM public.reserved_subdomains r
     WHERE r.label = NEW.subdomain
       AND (r.cooldown_until IS NULL OR r.cooldown_until > pg_catalog.now())
  ) THEN
    RAISE EXCEPTION 'Subdomain "%" is reserved and cannot be used.', NEW.subdomain
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

-- Acquire matching advisory lock when admins insert/update reserved_subdomains.
CREATE OR REPLACE FUNCTION private.lock_reserved_subdomain_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('sub:' || NEW.label, 0));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reserved_subdomains_lock ON public.reserved_subdomains;
CREATE TRIGGER trg_reserved_subdomains_lock
  BEFORE INSERT OR UPDATE OF label ON public.reserved_subdomains
  FOR EACH ROW EXECUTE FUNCTION private.lock_reserved_subdomain_write();

-- Drop vulnerable overload that accepted caller-controlled p_root_domain.
DROP FUNCTION IF EXISTS public.create_tenant_with_store(TEXT, TEXT, TEXT, CHAR, CHAR, TEXT);

CREATE OR REPLACE FUNCTION public.create_tenant_with_store(
  p_business_name TEXT,
  p_store_name TEXT,
  p_subdomain TEXT,
  p_country_code CHAR(2) DEFAULT 'NG',
  p_currency CHAR(3) DEFAULT 'NGN'
)
RETURNS TABLE (
  tenant_id UUID,
  store_id UUID,
  subdomain TEXT,
  hostname TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_email_confirmed TIMESTAMPTZ;
  v_clean_business TEXT := pg_catalog.btrim(COALESCE(p_business_name, ''));
  v_clean_store TEXT := pg_catalog.btrim(COALESCE(p_store_name, ''));
  v_clean_sub TEXT := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_subdomain, '')));
  v_clean_country TEXT := pg_catalog.upper(pg_catalog.btrim(COALESCE(p_country_code, 'NG')));
  v_clean_currency TEXT := pg_catalog.upper(pg_catalog.btrim(COALESCE(p_currency, 'NGN')));
  v_root_domain TEXT;
  v_max_tenants INTEGER;
  v_existing_owned INTEGER;
  v_tenant_id UUID;
  v_store_id UUID;
  v_free_plan_id UUID;
  v_hostname TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  -- Require verified email address before claiming a public subdomain.
  SELECT email_confirmed_at
    INTO v_email_confirmed
    FROM auth.users
   WHERE id = v_user_id;

  IF v_email_confirmed IS NULL THEN
    RAISE EXCEPTION 'Verify your email address before creating a store.'
      USING ERRCODE = '42501';
  END IF;

  -- Validate input lengths & formats.
  IF pg_catalog.char_length(v_clean_business) NOT BETWEEN 2 AND 120 THEN
    RAISE EXCEPTION 'Business name must be between 2 and 120 characters.'
      USING ERRCODE = '22023';
  END IF;

  IF pg_catalog.char_length(v_clean_store) NOT BETWEEN 2 AND 120 THEN
    RAISE EXCEPTION 'Store name must be between 2 and 120 characters.'
      USING ERRCODE = '22023';
  END IF;

  IF v_clean_sub !~ '^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$' THEN
    RAISE EXCEPTION 'Subdomain must be 3-63 lowercase letters, numbers, or hyphens.'
      USING ERRCODE = '22023';
  END IF;

  IF v_clean_country !~ '^[A-Z]{2}$' THEN
    RAISE EXCEPTION 'Country code must be a valid 2-letter ISO code.'
      USING ERRCODE = '22023';
  END IF;

  IF v_clean_currency !~ '^[A-Z]{3}$' THEN
    RAISE EXCEPTION 'Currency code must be a valid 3-letter ISO code.'
      USING ERRCODE = '22023';
  END IF;

  -- Serialize per-user quota checks AND subdomain reservation checks.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('tenant_quota:' || v_user_id::text, 0));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('sub:' || v_clean_sub, 0));

  SELECT pg_catalog.lower(pg_catalog.btrim(value_json #>> '{}'))
    INTO v_root_domain
    FROM public.platform_settings
   WHERE key = 'canonical_root_domain';

  IF v_root_domain IS NULL OR v_root_domain !~ '^[a-z0-9.-]+\.[a-z]{2,}$' THEN
    RAISE EXCEPTION 'Platform canonical root domain is not properly configured.';
  END IF;

  SELECT COALESCE((value_json #>> '{}')::integer, 5)
    INTO v_max_tenants
    FROM public.platform_settings
   WHERE key = 'max_tenants_per_user';

  v_max_tenants := COALESCE(v_max_tenants, 5);

  SELECT pg_catalog.count(*)
    INTO v_existing_owned
    FROM public.tenants
   WHERE owner_user_id = v_user_id
     AND lifecycle_status <> 'closed';

  IF v_existing_owned >= v_max_tenants THEN
    RAISE EXCEPTION 'Maximum number of active stores per account reached.'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.reserved_subdomains r
     WHERE r.label = v_clean_sub
       AND (r.cooldown_until IS NULL OR r.cooldown_until > pg_catalog.now())
  ) THEN
    RAISE EXCEPTION 'This subdomain is reserved. Please choose another.'
      USING ERRCODE = '22023';
  END IF;

  SELECT id INTO v_free_plan_id
    FROM public.subscription_plans
   WHERE code = 'free' AND is_active = true
   LIMIT 1;

  IF v_free_plan_id IS NULL THEN
    RAISE EXCEPTION 'Default Free subscription plan is not configured.';
  END IF;

  INSERT INTO public.tenants (
    business_name,
    slug,
    country_code,
    base_currency,
    owner_user_id
  ) VALUES (
    v_clean_business,
    v_clean_sub,
    v_clean_country,
    v_clean_currency,
    v_user_id
  )
  RETURNING id INTO v_tenant_id;

  INSERT INTO public.tenant_memberships (tenant_id, user_id, role, status)
  VALUES (v_tenant_id, v_user_id, 'owner', 'active');

  INSERT INTO public.stores (
    tenant_id,
    name,
    subdomain,
    default_currency,
    is_live
  ) VALUES (
    v_tenant_id,
    v_clean_store,
    v_clean_sub,
    v_clean_currency,
    true
  )
  RETURNING id INTO v_store_id;

  v_hostname := v_clean_sub || '.' || v_root_domain;

  INSERT INTO public.domains (
    tenant_id,
    store_id,
    hostname,
    type,
    is_primary,
    status,
    ssl_status,
    verified_at
  ) VALUES (
    v_tenant_id,
    v_store_id,
    v_hostname,
    'subdomain',
    true,
    'active',
    'active',
    pg_catalog.now()
  );

  INSERT INTO public.subscriptions (
    tenant_id,
    plan_id,
    billing_interval,
    status,
    current_period_start
  ) VALUES (
    v_tenant_id,
    v_free_plan_id,
    'monthly',
    'active',
    pg_catalog.now()
  );

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    after_json
  ) VALUES (
    v_tenant_id,
    'merchant_user',
    v_user_id,
    'tenant.created',
    'tenant',
    v_tenant_id::text,
    pg_catalog.jsonb_build_object(
      'business_name', v_clean_business,
      'store_id', v_store_id,
      'subdomain', v_clean_sub,
      'currency', v_clean_currency
    )
  );

  RETURN QUERY SELECT v_tenant_id, v_store_id, v_clean_sub, v_hostname;
END;
$$;

REVOKE ALL ON FUNCTION public.create_tenant_with_store(TEXT, TEXT, TEXT, CHAR, CHAR) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_tenant_with_store(TEXT, TEXT, TEXT, CHAR, CHAR) TO authenticated;

-- ------------------------------------------------------------------------------
-- F3: RBAC Privilege Escalation & Protected-Column Guards
-- ------------------------------------------------------------------------------

-- Helper to prevent tampering with tenant_memberships ownership/identity columns.
CREATE OR REPLACE FUNCTION private.guard_tenant_membership_protected_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.role()) = 'authenticated' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
      RAISE EXCEPTION 'tenant_id cannot be modified.' USING ERRCODE = '42501';
    END IF;
    IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION 'user_id cannot be modified.' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tenant_memberships_guard_columns ON public.tenant_memberships;
CREATE TRIGGER trg_tenant_memberships_guard_columns
  BEFORE UPDATE ON public.tenant_memberships
  FOR EACH ROW EXECUTE FUNCTION private.guard_tenant_membership_protected_columns();

-- Replace tenant_memberships UPDATE policy:
-- - Owners can update memberships in their tenant.
-- - Admins can ONLY update manager/staff rows and CANNOT promote to owner/admin.
DROP POLICY IF EXISTS tenant_memberships_manage_non_owner ON public.tenant_memberships;
CREATE POLICY tenant_memberships_manage_non_owner
  ON public.tenant_memberships FOR UPDATE
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[])
    OR (
      private.is_tenant_member(tenant_id, ARRAY['admin']::public.tenant_role[])
      AND role IN ('manager', 'staff')
    )
  )
  WITH CHECK (
    private.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[])
    OR (
      private.is_tenant_member(tenant_id, ARRAY['admin']::public.tenant_role[])
      AND role IN ('manager', 'staff')
    )
  );

-- Restrict staff_permissions writes so admins cannot alter owner or self overrides.
DROP POLICY IF EXISTS staff_permissions_manage ON public.staff_permissions;
CREATE POLICY staff_permissions_manage
  ON public.staff_permissions FOR ALL
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[])
    OR (
      private.is_tenant_member(tenant_id, ARRAY['admin']::public.tenant_role[])
      AND EXISTS (
        SELECT 1
          FROM public.tenant_memberships target
         WHERE target.tenant_id = staff_permissions.tenant_id
           AND target.id = staff_permissions.membership_id
           AND target.user_id <> (SELECT auth.uid())
           AND target.role IN ('manager', 'staff')
      )
    )
  )
  WITH CHECK (
    private.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[])
    OR (
      private.is_tenant_member(tenant_id, ARRAY['admin']::public.tenant_role[])
      AND EXISTS (
        SELECT 1
          FROM public.tenant_memberships target
         WHERE target.tenant_id = staff_permissions.tenant_id
           AND target.id = staff_permissions.membership_id
           AND target.user_id <> (SELECT auth.uid())
           AND target.role IN ('manager', 'staff')
      )
    )
  );

-- Protect immutable stores columns against merchant tampering.
CREATE OR REPLACE FUNCTION private.guard_stores_protected_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.role()) = 'authenticated'
     AND NOT private.is_platform_admin(ARRAY['super_admin', 'ops']::public.platform_admin_role[])
  THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
      RAISE EXCEPTION 'Store tenant_id cannot be changed.' USING ERRCODE = '42501';
    END IF;
    IF NEW.subdomain IS DISTINCT FROM OLD.subdomain THEN
      RAISE EXCEPTION 'Store subdomain cannot be changed directly.' USING ERRCODE = '42501';
    END IF;
    IF NEW.subdomain_released_at IS DISTINCT FROM OLD.subdomain_released_at THEN
      RAISE EXCEPTION 'subdomain_released_at is managed exclusively by the platform.' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_stores_guard_protected_columns ON public.stores;
CREATE TRIGGER trg_stores_guard_protected_columns
  BEFORE UPDATE ON public.stores
  FOR EACH ROW EXECUTE FUNCTION private.guard_stores_protected_columns();

-- Harden domain insertion so merchants cannot inject fake verification/primary/provider state.
DROP POLICY IF EXISTS domains_insert_owner_or_admin ON public.domains;
CREATE POLICY domains_insert_owner_or_admin
  ON public.domains FOR INSERT
  TO authenticated
  WITH CHECK (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
    AND type = 'custom_external'
    AND status = 'draft'
    AND ssl_status = 'none'
    AND is_primary = false
    AND verified_at IS NULL
    AND hosting_provider IS NULL
    AND hosting_provider_ref IS NULL
    AND registrar_provider IS NULL
    AND registrar_ref IS NULL
    AND expires_at IS NULL
    AND auto_renew = false
    AND hostname = pg_catalog.lower(pg_catalog.btrim(hostname))
  );

-- F5 (DB): Prevent authenticated sessions from turning off mfa_required on platform_admins.
CREATE OR REPLACE FUNCTION private.guard_platform_admins_mfa()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.role()) = 'authenticated' AND NEW.mfa_required = false THEN
    RAISE EXCEPTION 'mfa_required can only be modified via break-glass service_role.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_platform_admins_guard_mfa ON public.platform_admins;
CREATE TRIGGER trg_platform_admins_guard_mfa
  BEFORE INSERT OR UPDATE ON public.platform_admins
  FOR EACH ROW EXECUTE FUNCTION private.guard_platform_admins_mfa();

-- ------------------------------------------------------------------------------
-- F4: Minimize Public Storefront RPC Exposure & Hide Delinquency Status
-- ------------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public.get_public_storefront_context(TEXT);

CREATE OR REPLACE FUNCTION public.get_public_storefront_context(p_key TEXT)
RETURNS TABLE (
  store_name TEXT,
  default_currency CHAR(3),
  availability TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clean TEXT := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_key, '')));
BEGIN
  IF v_clean = '' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    s.name,
    s.default_currency,
    CASE
      WHEN s.is_live AND t.lifecycle_status IN ('active', 'past_due', 'grace_period')
        THEN 'live'
      ELSE 'paused'
    END AS availability
  FROM public.stores s
  JOIN public.tenants t ON t.id = s.tenant_id
  LEFT JOIN public.domains d
    ON d.store_id = s.id
   AND d.hostname = v_clean
   AND d.status = 'active'
  WHERE (
      (s.subdomain = v_clean AND s.subdomain_released_at IS NULL)
      OR d.hostname = v_clean
    )
    AND t.lifecycle_status <> 'closed'
  ORDER BY (d.hostname = v_clean) DESC
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_storefront_context(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_storefront_context(TEXT) TO anon, authenticated, service_role;

-- Internal server-only lookup for future Phase 2 catalog/order processing.
CREATE OR REPLACE FUNCTION private.get_internal_storefront_ref(p_key TEXT)
RETURNS TABLE (
  tenant_id UUID,
  store_id UUID,
  default_currency CHAR(3),
  lifecycle_status public.tenant_lifecycle,
  is_live BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clean TEXT := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_key, '')));
BEGIN
  RETURN QUERY
  SELECT
    t.id,
    s.id,
    s.default_currency,
    t.lifecycle_status,
    s.is_live
  FROM public.stores s
  JOIN public.tenants t ON t.id = s.tenant_id
  LEFT JOIN public.domains d
    ON d.store_id = s.id
   AND d.hostname = v_clean
   AND d.status = 'active'
  WHERE (
      (s.subdomain = v_clean AND s.subdomain_released_at IS NULL)
      OR d.hostname = v_clean
    )
    AND t.lifecycle_status <> 'closed'
  ORDER BY (d.hostname = v_clean) DESC
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION private.get_internal_storefront_ref(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.get_internal_storefront_ref(TEXT) TO service_role;

-- ------------------------------------------------------------------------------
-- F6: Storage Policy Hardening (Nested Subpath, No Traversal, Private DELETE)
-- ------------------------------------------------------------------------------

DROP POLICY IF EXISTS store_public_write_tenant_member ON storage.objects;
CREATE POLICY store_public_write_tenant_member
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'store-public'
    AND name NOT LIKE '%..%'
    AND (storage.foldername(name))[2] IS NOT NULL
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND private.is_tenant_member(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'admin', 'manager']::public.tenant_role[]
    )
  );

DROP POLICY IF EXISTS store_public_delete_tenant_member ON storage.objects;
CREATE POLICY store_public_delete_tenant_member
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'store-public'
    AND name NOT LIKE '%..%'
    AND (storage.foldername(name))[2] IS NOT NULL
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND private.is_tenant_member(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'admin', 'manager']::public.tenant_role[]
    )
  );

DROP POLICY IF EXISTS store_private_read_tenant_member ON storage.objects;
CREATE POLICY store_private_read_tenant_member
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'store-private'
    AND name NOT LIKE '%..%'
    AND (storage.foldername(name))[2] IS NOT NULL
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND private.is_tenant_member(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'admin', 'manager']::public.tenant_role[]
    )
  );

DROP POLICY IF EXISTS store_private_write_tenant_member ON storage.objects;
CREATE POLICY store_private_write_tenant_member
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'store-private'
    AND name NOT LIKE '%..%'
    AND (storage.foldername(name))[2] IS NOT NULL
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND private.is_tenant_member(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'admin', 'manager']::public.tenant_role[]
    )
  );

DROP POLICY IF EXISTS store_private_delete_tenant_member ON storage.objects;
CREATE POLICY store_private_delete_tenant_member
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'store-private'
    AND name NOT LIKE '%..%'
    AND (storage.foldername(name))[2] IS NOT NULL
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND private.is_tenant_member(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'admin', 'manager']::public.tenant_role[]
    )
  );

-- ===== 20261230000005_phase2_business_and_team.sql =====
-- ==============================================================================
-- Bizstorerify Migration 0005: Phase 2 Multi-Tenant Business Management & Team
-- Preserves all Phase 1 RLS protections and migration 0004 security hardening.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Extend public.tenants with independent business profile & settings columns
-- ------------------------------------------------------------------------------

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS description TEXT
    CHECK (description IS NULL OR pg_catalog.char_length(description) <= 500),
  ADD COLUMN IF NOT EXISTS category TEXT
    CHECK (category IS NULL OR pg_catalog.char_length(category) <= 80),
  ADD COLUMN IF NOT EXISTS logo_path TEXT
    CHECK (
      logo_path IS NULL
      OR (
        pg_catalog.char_length(logo_path) <= 255
        AND logo_path NOT LIKE '%..%'
      )
    ),
  ADD COLUMN IF NOT EXISTS contact_phone TEXT
    CHECK (contact_phone IS NULL OR pg_catalog.char_length(contact_phone) <= 40),
  ADD COLUMN IF NOT EXISTS address_json JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (pg_catalog.jsonb_typeof(address_json) = 'object'),
  ADD COLUMN IF NOT EXISTS timezone TEXT NOT NULL DEFAULT 'Africa/Lagos'
    CHECK (pg_catalog.char_length(timezone) BETWEEN 3 AND 64),
  ADD COLUMN IF NOT EXISTS preferences_json JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (pg_catalog.jsonb_typeof(preferences_json) = 'object');

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'chk_tenants_support_email_format'
       AND conrelid = 'public.tenants'::regclass
  ) THEN
    ALTER TABLE public.tenants
      ADD CONSTRAINT chk_tenants_support_email_format
      CHECK (
        support_email IS NULL
        OR (
          support_email = pg_catalog.lower(pg_catalog.btrim(support_email))
          AND support_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
        )
      );
  END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. Extend public.tenant_invitations with explicit lifecycle status
-- ------------------------------------------------------------------------------

ALTER TABLE public.tenant_invitations
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'rejected', 'revoked', 'expired')),
  ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS revoked_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS accepted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- Backfill existing accepted invitations defensively.
UPDATE public.tenant_invitations
   SET status = 'accepted'
 WHERE accepted_at IS NOT NULL
   AND status = 'pending';

-- Replace partial unique index so revoked/rejected/expired invites can be re-sent cleanly.
DROP INDEX IF EXISTS public.idx_tenant_invitations_unique_pending;
CREATE UNIQUE INDEX idx_tenant_invitations_unique_pending
  ON public.tenant_invitations (tenant_id, email)
  WHERE status = 'pending' AND accepted_at IS NULL;

-- Tighten invitation insert policy so admins cannot invite other admins.
DROP POLICY IF EXISTS tenant_invitations_manage ON public.tenant_invitations;
CREATE POLICY tenant_invitations_manage
  ON public.tenant_invitations FOR INSERT
  TO authenticated
  WITH CHECK (
    role <> 'owner'
    AND (
      private.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[])
      OR (
        private.is_tenant_member(tenant_id, ARRAY['admin']::public.tenant_role[])
        AND role IN ('manager', 'staff')
      )
    )
  );

-- ------------------------------------------------------------------------------
-- 3. Real tenant/user notifications table (read/mark-read own rows only)
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
  recipient_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type ~ '^[a-z][a-z0-9._-]{2,64}$'),
  title TEXT NOT NULL CHECK (pg_catalog.char_length(title) BETWEEN 2 AND 160),
  body TEXT CHECK (body IS NULL OR pg_catalog.char_length(body) <= 500),
  action_url TEXT CHECK (
    action_url IS NULL
    OR (action_url LIKE '/%' AND action_url NOT LIKE '//%')
  ),
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created
  ON public.notifications (recipient_user_id, read_at, created_at DESC);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notifications_select_self ON public.notifications;
CREATE POLICY notifications_select_self
  ON public.notifications FOR SELECT
  TO authenticated
  USING (recipient_user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS notifications_update_self_read ON public.notifications;
CREATE POLICY notifications_update_self_read
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (recipient_user_id = (SELECT auth.uid()))
  WITH CHECK (recipient_user_id = (SELECT auth.uid()));

-- Prevent recipients from mutating notification content or recipient fields.
CREATE OR REPLACE FUNCTION private.guard_notification_immutable_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.role()) = 'authenticated' THEN
    IF NEW.recipient_user_id IS DISTINCT FROM OLD.recipient_user_id
       OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.event_type IS DISTINCT FROM OLD.event_type
       OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.body IS DISTINCT FROM OLD.body
       OR NEW.action_url IS DISTINCT FROM OLD.action_url
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
      RAISE EXCEPTION 'Only read_at can be updated on notifications.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notifications_guard_columns ON public.notifications;
CREATE TRIGGER trg_notifications_guard_columns
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION private.guard_notification_immutable_columns();

-- ------------------------------------------------------------------------------
-- 4. Enhanced atomic onboarding RPC (preserves all Phase 1 security checks)
-- ------------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public.create_tenant_with_store(TEXT, TEXT, TEXT, CHAR, CHAR);

CREATE OR REPLACE FUNCTION public.create_tenant_with_store(
  p_business_name TEXT,
  p_store_name TEXT,
  p_subdomain TEXT,
  p_country_code CHAR(2) DEFAULT 'NG',
  p_currency CHAR(3) DEFAULT 'NGN',
  p_description TEXT DEFAULT NULL,
  p_category TEXT DEFAULT NULL,
  p_support_email TEXT DEFAULT NULL,
  p_contact_phone TEXT DEFAULT NULL,
  p_address_json JSONB DEFAULT '{}'::jsonb,
  p_timezone TEXT DEFAULT 'Africa/Lagos'
)
RETURNS TABLE (
  tenant_id UUID,
  store_id UUID,
  subdomain TEXT,
  hostname TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_email_confirmed TIMESTAMPTZ;
  v_clean_business TEXT := pg_catalog.btrim(COALESCE(p_business_name, ''));
  v_clean_store TEXT := pg_catalog.btrim(COALESCE(p_store_name, ''));
  v_clean_sub TEXT := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_subdomain, '')));
  v_clean_country TEXT := pg_catalog.upper(pg_catalog.btrim(COALESCE(p_country_code, 'NG')));
  v_clean_currency TEXT := pg_catalog.upper(pg_catalog.btrim(COALESCE(p_currency, 'NGN')));
  v_clean_description TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_description, '')), '');
  v_clean_category TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_category, '')), '');
  v_clean_email TEXT := NULLIF(pg_catalog.lower(pg_catalog.btrim(COALESCE(p_support_email, ''))), '');
  v_clean_phone TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_contact_phone, '')), '');
  v_clean_timezone TEXT := COALESCE(NULLIF(pg_catalog.btrim(COALESCE(p_timezone, '')), ''), 'Africa/Lagos');
  v_clean_address JSONB := COALESCE(p_address_json, '{}'::jsonb);
  v_root_domain TEXT;
  v_max_tenants INTEGER;
  v_existing_owned INTEGER;
  v_tenant_id UUID;
  v_store_id UUID;
  v_free_plan_id UUID;
  v_hostname TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  -- Require verified email address before claiming a public subdomain.
  SELECT email_confirmed_at
    INTO v_email_confirmed
    FROM auth.users
   WHERE id = v_user_id;

  IF v_email_confirmed IS NULL THEN
    RAISE EXCEPTION 'Verify your email address before creating a store.'
      USING ERRCODE = '42501';
  END IF;

  IF pg_catalog.char_length(v_clean_business) NOT BETWEEN 2 AND 120 THEN
    RAISE EXCEPTION 'Business name must be between 2 and 120 characters.'
      USING ERRCODE = '22023';
  END IF;

  IF pg_catalog.char_length(v_clean_store) NOT BETWEEN 2 AND 120 THEN
    RAISE EXCEPTION 'Store name must be between 2 and 120 characters.'
      USING ERRCODE = '22023';
  END IF;

  IF v_clean_sub !~ '^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$' THEN
    RAISE EXCEPTION 'Subdomain must be 3-63 lowercase letters, numbers, or hyphens.'
      USING ERRCODE = '22023';
  END IF;

  IF v_clean_country !~ '^[A-Z]{2}$' THEN
    RAISE EXCEPTION 'Country code must be a valid 2-letter ISO code.'
      USING ERRCODE = '22023';
  END IF;

  IF v_clean_currency !~ '^[A-Z]{3}$' THEN
    RAISE EXCEPTION 'Currency code must be a valid 3-letter ISO code.'
      USING ERRCODE = '22023';
  END IF;

  IF v_clean_description IS NOT NULL AND pg_catalog.char_length(v_clean_description) > 500 THEN
    RAISE EXCEPTION 'Business description must be 500 characters or fewer.'
      USING ERRCODE = '22023';
  END IF;

  IF v_clean_category IS NOT NULL AND pg_catalog.char_length(v_clean_category) > 80 THEN
    RAISE EXCEPTION 'Business category must be 80 characters or fewer.'
      USING ERRCODE = '22023';
  END IF;

  IF v_clean_email IS NOT NULL AND v_clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'Support email address is not valid.'
      USING ERRCODE = '22023';
  END IF;

  IF v_clean_phone IS NOT NULL AND pg_catalog.char_length(v_clean_phone) > 40 THEN
    RAISE EXCEPTION 'Contact phone must be 40 characters or fewer.'
      USING ERRCODE = '22023';
  END IF;

  IF pg_catalog.jsonb_typeof(v_clean_address) <> 'object' THEN
    RAISE EXCEPTION 'Address must be a JSON object.'
      USING ERRCODE = '22023';
  END IF;

  IF pg_catalog.char_length(v_clean_timezone) NOT BETWEEN 3 AND 64 THEN
    RAISE EXCEPTION 'Timezone value is not valid.'
      USING ERRCODE = '22023';
  END IF;

  -- Serialize per-user quota checks AND subdomain reservation checks.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('tenant_quota:' || v_user_id::text, 0));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('sub:' || v_clean_sub, 0));

  SELECT pg_catalog.lower(pg_catalog.btrim(value_json #>> '{}'))
    INTO v_root_domain
    FROM public.platform_settings
   WHERE key = 'canonical_root_domain';

  IF v_root_domain IS NULL OR v_root_domain !~ '^[a-z0-9.-]+\.[a-z]{2,}$' THEN
    RAISE EXCEPTION 'Platform canonical root domain is not properly configured.';
  END IF;

  SELECT COALESCE((value_json #>> '{}')::integer, 5)
    INTO v_max_tenants
    FROM public.platform_settings
   WHERE key = 'max_tenants_per_user';

  v_max_tenants := COALESCE(v_max_tenants, 5);

  SELECT pg_catalog.count(*)
    INTO v_existing_owned
    FROM public.tenants
   WHERE owner_user_id = v_user_id
     AND lifecycle_status <> 'closed';

  IF v_existing_owned >= v_max_tenants THEN
    RAISE EXCEPTION 'Maximum number of active stores per account reached.'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.reserved_subdomains r
     WHERE r.label = v_clean_sub
       AND (r.cooldown_until IS NULL OR r.cooldown_until > pg_catalog.now())
  ) THEN
    RAISE EXCEPTION 'This subdomain is reserved. Please choose another.'
      USING ERRCODE = '22023';
  END IF;

  SELECT id INTO v_free_plan_id
    FROM public.subscription_plans
   WHERE code = 'free' AND is_active = true
   LIMIT 1;

  IF v_free_plan_id IS NULL THEN
    RAISE EXCEPTION 'Default Free subscription plan is not configured.';
  END IF;

  INSERT INTO public.tenants (
    business_name,
    slug,
    country_code,
    base_currency,
    owner_user_id,
    description,
    category,
    support_email,
    contact_phone,
    address_json,
    timezone
  ) VALUES (
    v_clean_business,
    v_clean_sub,
    v_clean_country,
    v_clean_currency,
    v_user_id,
    v_clean_description,
    v_clean_category,
    v_clean_email,
    v_clean_phone,
    v_clean_address,
    v_clean_timezone
  )
  RETURNING id INTO v_tenant_id;

  INSERT INTO public.tenant_memberships (tenant_id, user_id, role, status)
  VALUES (v_tenant_id, v_user_id, 'owner', 'active');

  INSERT INTO public.stores (
    tenant_id,
    name,
    subdomain,
    default_currency,
    timezone,
    contact_email,
    contact_phone,
    is_live
  ) VALUES (
    v_tenant_id,
    v_clean_store,
    v_clean_sub,
    v_clean_currency,
    v_clean_timezone,
    v_clean_email,
    v_clean_phone,
    true
  )
  RETURNING id INTO v_store_id;

  v_hostname := v_clean_sub || '.' || v_root_domain;

  INSERT INTO public.domains (
    tenant_id,
    store_id,
    hostname,
    type,
    is_primary,
    status,
    ssl_status,
    verified_at
  ) VALUES (
    v_tenant_id,
    v_store_id,
    v_hostname,
    'subdomain',
    true,
    'active',
    'active',
    pg_catalog.now()
  );

  INSERT INTO public.subscriptions (
    tenant_id,
    plan_id,
    billing_interval,
    status,
    current_period_start
  ) VALUES (
    v_tenant_id,
    v_free_plan_id,
    'monthly',
    'active',
    pg_catalog.now()
  );

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    after_json
  ) VALUES (
    v_tenant_id,
    'merchant_user',
    v_user_id,
    'tenant.created',
    'tenant',
    v_tenant_id::text,
    pg_catalog.jsonb_build_object(
      'business_name', v_clean_business,
      'store_id', v_store_id,
      'subdomain', v_clean_sub,
      'currency', v_clean_currency,
      'category', v_clean_category
    )
  );

  INSERT INTO public.notifications (
    tenant_id,
    recipient_user_id,
    event_type,
    title,
    body,
    action_url
  ) VALUES (
    v_tenant_id,
    v_user_id,
    'tenant.created',
    'Business workspace created',
    v_clean_business || ' is ready. Complete your business profile and invite your team.',
    '/dashboard/settings'
  );

  RETURN QUERY SELECT v_tenant_id, v_store_id, v_clean_sub, v_hostname;
END;
$$;

REVOKE ALL ON FUNCTION public.create_tenant_with_store(TEXT, TEXT, TEXT, CHAR, CHAR, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_tenant_with_store(TEXT, TEXT, TEXT, CHAR, CHAR, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT) TO authenticated;

-- ------------------------------------------------------------------------------
-- 5. Atomic team invitation RPCs (SHA-256 token hash only; email match enforced)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.create_tenant_invitation(
  p_tenant_id UUID,
  p_email TEXT,
  p_role public.tenant_role,
  p_token_hash TEXT,
  p_expires_in_hours INTEGER DEFAULT 168
)
RETURNS TABLE (
  invitation_id UUID,
  email TEXT,
  role public.tenant_role,
  expires_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_actor_role public.tenant_role;
  v_clean_email TEXT := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_email, '')));
  v_clean_hash TEXT := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_token_hash, '')));
  v_hours INTEGER := GREATEST(1, LEAST(COALESCE(p_expires_in_hours, 168), 720));
  v_expires TIMESTAMPTZ := pg_catalog.now() + pg_catalog.make_interval(hours => v_hours);
  v_inv_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT m.role
    INTO v_actor_role
    FROM public.tenant_memberships m
   WHERE m.tenant_id = p_tenant_id
     AND m.user_id = v_user_id
     AND m.status = 'active';

  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Only business owners and admins can invite team members.'
      USING ERRCODE = '42501';
  END IF;

  IF p_role = 'owner' THEN
    RAISE EXCEPTION 'Ownership cannot be assigned through an invitation.'
      USING ERRCODE = '22023';
  END IF;

  IF v_actor_role = 'admin' AND p_role NOT IN ('manager', 'staff') THEN
    RAISE EXCEPTION 'Admins can only invite managers or staff.'
      USING ERRCODE = '42501';
  END IF;

  IF v_clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'Enter a valid email address.'
      USING ERRCODE = '22023';
  END IF;

  IF v_clean_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid invitation token hash.'
      USING ERRCODE = '22023';
  END IF;

  -- Prevent duplicate invitations for someone already in this business.
  IF EXISTS (
    SELECT 1
      FROM public.tenant_memberships m
      JOIN auth.users u ON u.id = m.user_id
     WHERE m.tenant_id = p_tenant_id
       AND pg_catalog.lower(u.email) = v_clean_email
  ) THEN
    RAISE EXCEPTION 'This user is already a member of this business.'
      USING ERRCODE = '23505';
  END IF;

  -- Automatically expire stale pending invitations for the same email.
  UPDATE public.tenant_invitations
     SET status = 'expired'
   WHERE tenant_id = p_tenant_id
     AND email = v_clean_email
     AND status = 'pending'
     AND expires_at <= pg_catalog.now();

  IF EXISTS (
    SELECT 1
      FROM public.tenant_invitations i
     WHERE i.tenant_id = p_tenant_id
       AND i.email = v_clean_email
       AND i.status = 'pending'
       AND i.accepted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'A pending invitation already exists for this email address.'
      USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.tenant_invitations (
    tenant_id,
    email,
    role,
    token_hash,
    status,
    expires_at,
    invited_by
  ) VALUES (
    p_tenant_id,
    v_clean_email,
    p_role,
    v_clean_hash,
    'pending',
    v_expires,
    v_user_id
  )
  RETURNING id INTO v_inv_id;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    after_json
  ) VALUES (
    p_tenant_id,
    'merchant_user',
    v_user_id,
    'team.invitation_created',
    'tenant_invitation',
    v_inv_id::text,
    pg_catalog.jsonb_build_object(
      'email', v_clean_email,
      'role', p_role,
      'expires_at', v_expires
    )
  );

  RETURN QUERY SELECT v_inv_id, v_clean_email, p_role, v_expires;
END;
$$;

REVOKE ALL ON FUNCTION public.create_tenant_invitation(UUID, TEXT, public.tenant_role, TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_tenant_invitation(UUID, TEXT, public.tenant_role, TEXT, INTEGER) TO authenticated;

CREATE OR REPLACE FUNCTION public.revoke_tenant_invitation(p_invitation_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_actor_role public.tenant_role;
  v_inv public.tenant_invitations%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_inv
    FROM public.tenant_invitations
   WHERE id = p_invitation_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found.' USING ERRCODE = 'P0002';
  END IF;

  SELECT m.role
    INTO v_actor_role
    FROM public.tenant_memberships m
   WHERE m.tenant_id = v_inv.tenant_id
     AND m.user_id = v_user_id
     AND m.status = 'active';

  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Not authorized to revoke this invitation.' USING ERRCODE = '42501';
  END IF;

  IF v_actor_role = 'admin' AND v_inv.role NOT IN ('manager', 'staff') THEN
    RAISE EXCEPTION 'Admins can only revoke manager or staff invitations.'
      USING ERRCODE = '42501';
  END IF;

  IF v_inv.status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending invitations can be revoked.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.tenant_invitations
     SET status = 'revoked',
         revoked_at = pg_catalog.now(),
         revoked_by = v_user_id
   WHERE id = v_inv.id;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    after_json
  ) VALUES (
    v_inv.tenant_id,
    'merchant_user',
    v_user_id,
    'team.invitation_revoked',
    'tenant_invitation',
    v_inv.id::text,
    pg_catalog.jsonb_build_object('email', v_inv.email, 'role', v_inv.role)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.revoke_tenant_invitation(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revoke_tenant_invitation(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_invitation_preview(p_token_hash TEXT)
RETURNS TABLE (
  access_state TEXT,
  business_name TEXT,
  invited_email TEXT,
  role public.tenant_role,
  status TEXT,
  expires_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_user_email TEXT;
  v_clean_hash TEXT := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_token_hash, '')));
  v_inv public.tenant_invitations%ROWTYPE;
  v_business TEXT;
  v_effective_status TEXT;
  v_is_tenant_admin BOOLEAN := false;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF v_clean_hash !~ '^[0-9a-f]{64}$' THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::text, NULL::text, NULL::public.tenant_role, NULL::text, NULL::timestamptz;
    RETURN;
  END IF;

  SELECT *
    INTO v_inv
    FROM public.tenant_invitations
   WHERE token_hash = v_clean_hash;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::text, NULL::text, NULL::public.tenant_role, NULL::text, NULL::timestamptz;
    RETURN;
  END IF;

  SELECT pg_catalog.lower(u.email)
    INTO v_user_email
    FROM auth.users u
   WHERE u.id = v_user_id;

  SELECT EXISTS (
    SELECT 1
      FROM public.tenant_memberships m
     WHERE m.tenant_id = v_inv.tenant_id
       AND m.user_id = v_user_id
       AND m.status = 'active'
       AND m.role IN ('owner', 'admin')
  ) INTO v_is_tenant_admin;

  IF v_user_email IS DISTINCT FROM pg_catalog.lower(v_inv.email) AND NOT v_is_tenant_admin THEN
    RETURN QUERY SELECT 'email_mismatch'::text, NULL::text, NULL::text, NULL::public.tenant_role, NULL::text, NULL::timestamptz;
    RETURN;
  END IF;

  SELECT t.business_name
    INTO v_business
    FROM public.tenants t
   WHERE t.id = v_inv.tenant_id;

  v_effective_status := CASE
    WHEN v_inv.status = 'pending' AND v_inv.expires_at <= pg_catalog.now() THEN 'expired'
    ELSE v_inv.status
  END;

  RETURN QUERY SELECT
    'ok'::text,
    v_business,
    v_inv.email,
    v_inv.role,
    v_effective_status,
    v_inv.expires_at;
END;
$$;

REVOKE ALL ON FUNCTION public.get_invitation_preview(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_invitation_preview(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.accept_tenant_invitation(p_token_hash TEXT)
RETURNS TABLE (
  tenant_id UUID,
  role public.tenant_role
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_user_email TEXT;
  v_email_confirmed TIMESTAMPTZ;
  v_clean_hash TEXT := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_token_hash, '')));
  v_inv public.tenant_invitations%ROWTYPE;
  v_business TEXT;
  v_owner_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT pg_catalog.lower(u.email), u.email_confirmed_at
    INTO v_user_email, v_email_confirmed
    FROM auth.users u
   WHERE u.id = v_user_id;

  IF v_email_confirmed IS NULL THEN
    RAISE EXCEPTION 'Verify your email address before accepting an invitation.'
      USING ERRCODE = '42501';
  END IF;

  IF v_clean_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid invitation link.' USING ERRCODE = '22023';
  END IF;

  SELECT *
    INTO v_inv
    FROM public.tenant_invitations
   WHERE token_hash = v_clean_hash
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found.' USING ERRCODE = 'P0002';
  END IF;

  IF v_user_email IS DISTINCT FROM pg_catalog.lower(v_inv.email) THEN
    RAISE EXCEPTION 'Sign in with the invited email address to accept this invitation.'
      USING ERRCODE = '42501';
  END IF;

  IF v_inv.status <> 'pending' OR v_inv.accepted_at IS NOT NULL THEN
    RAISE EXCEPTION 'This invitation is no longer active.' USING ERRCODE = '22023';
  END IF;

  IF v_inv.expires_at <= pg_catalog.now() THEN
    UPDATE public.tenant_invitations
       SET status = 'expired'
     WHERE id = v_inv.id;
    RAISE EXCEPTION 'This invitation has expired.' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.tenant_memberships m
     WHERE m.tenant_id = v_inv.tenant_id
       AND m.user_id = v_user_id
  ) THEN
    RAISE EXCEPTION 'You are already a member of this business.' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.tenant_memberships (
    tenant_id,
    user_id,
    role,
    status,
    invited_by
  ) VALUES (
    v_inv.tenant_id,
    v_user_id,
    v_inv.role,
    'active',
    v_inv.invited_by
  );

  UPDATE public.tenant_invitations
     SET status = 'accepted',
         accepted_at = pg_catalog.now(),
         accepted_by = v_user_id
   WHERE id = v_inv.id;

  SELECT t.business_name
    INTO v_business
    FROM public.tenants t
   WHERE t.id = v_inv.tenant_id;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    after_json
  ) VALUES (
    v_inv.tenant_id,
    'merchant_user',
    v_user_id,
    'team.invitation_accepted',
    'tenant_invitation',
    v_inv.id::text,
    pg_catalog.jsonb_build_object('email', v_inv.email, 'role', v_inv.role)
  );

  -- Notify active owners and the joining team member.
  FOR v_owner_id IN
    SELECT m.user_id
      FROM public.tenant_memberships m
     WHERE m.tenant_id = v_inv.tenant_id
       AND m.role = 'owner'
       AND m.status = 'active'
  LOOP
    INSERT INTO public.notifications (
      tenant_id,
      recipient_user_id,
      event_type,
      title,
      body,
      action_url
    ) VALUES (
      v_inv.tenant_id,
      v_owner_id,
      'team.member_joined',
      'Invitation accepted',
      v_inv.email || ' joined ' || COALESCE(v_business, 'your business') || ' as ' || v_inv.role::text || '.',
      '/dashboard/team'
    );
  END LOOP;

  INSERT INTO public.notifications (
    tenant_id,
    recipient_user_id,
    event_type,
    title,
    body,
    action_url
  ) VALUES (
    v_inv.tenant_id,
    v_user_id,
    'team.joined_business',
    'Joined ' || COALESCE(v_business, 'business'),
    'You now have ' || v_inv.role::text || ' access to this workspace.',
    '/dashboard'
  );

  RETURN QUERY SELECT v_inv.tenant_id, v_inv.role;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_tenant_invitation(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_tenant_invitation(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.reject_tenant_invitation(p_token_hash TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_user_email TEXT;
  v_clean_hash TEXT := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_token_hash, '')));
  v_inv public.tenant_invitations%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT pg_catalog.lower(u.email)
    INTO v_user_email
    FROM auth.users u
   WHERE u.id = v_user_id;

  IF v_clean_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid invitation link.' USING ERRCODE = '22023';
  END IF;

  SELECT *
    INTO v_inv
    FROM public.tenant_invitations
   WHERE token_hash = v_clean_hash
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found.' USING ERRCODE = 'P0002';
  END IF;

  IF v_user_email IS DISTINCT FROM pg_catalog.lower(v_inv.email) THEN
    RAISE EXCEPTION 'Sign in with the invited email address to decline this invitation.'
      USING ERRCODE = '42501';
  END IF;

  IF v_inv.status <> 'pending' THEN
    RAISE EXCEPTION 'This invitation is no longer pending.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.tenant_invitations
     SET status = 'rejected',
         rejected_at = pg_catalog.now()
   WHERE id = v_inv.id;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    after_json
  ) VALUES (
    v_inv.tenant_id,
    'merchant_user',
    v_user_id,
    'team.invitation_rejected',
    'tenant_invitation',
    v_inv.id::text,
    pg_catalog.jsonb_build_object('email', v_inv.email, 'role', v_inv.role)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reject_tenant_invitation(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reject_tenant_invitation(TEXT) TO authenticated;

-- ------------------------------------------------------------------------------
-- 6. Atomic team member management & permission override RPCs
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.list_tenant_team_members(p_tenant_id UUID)
RETURNS TABLE (
  membership_id UUID,
  user_id UUID,
  full_name TEXT,
  email TEXT,
  role public.tenant_role,
  status public.member_status,
  created_at TIMESTAMPTZ,
  permission_overrides JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_caller_role public.tenant_role;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT m.role
    INTO v_caller_role
    FROM public.tenant_memberships m
   WHERE m.tenant_id = p_tenant_id
     AND m.user_id = v_user_id
     AND m.status = 'active';

  IF v_caller_role IS NULL THEN
    RAISE EXCEPTION 'Not authorized to view this team.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    m.id,
    m.user_id,
    p.full_name,
    CASE
      WHEN v_caller_role IN ('owner', 'admin', 'manager') OR m.user_id = v_user_id
        THEN u.email::text
      ELSE NULL::text
    END AS email,
    m.role,
    m.status,
    m.created_at,
    COALESCE(
      (
        SELECT pg_catalog.jsonb_object_agg(sp.permission_key, sp.granted)
          FROM public.staff_permissions sp
         WHERE sp.tenant_id = m.tenant_id
           AND sp.membership_id = m.id
      ),
      '{}'::jsonb
    ) AS permission_overrides
  FROM public.tenant_memberships m
  JOIN auth.users u ON u.id = m.user_id
  LEFT JOIN public.user_profiles p ON p.id = m.user_id
  WHERE m.tenant_id = p_tenant_id
  ORDER BY
    CASE m.role
      WHEN 'owner' THEN 1
      WHEN 'admin' THEN 2
      WHEN 'manager' THEN 3
      ELSE 4
    END,
    m.created_at ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.list_tenant_team_members(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_tenant_team_members(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.update_tenant_member_role(
  p_membership_id UUID,
  p_new_role public.tenant_role
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_actor_role public.tenant_role;
  v_target public.tenant_memberships%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_target
    FROM public.tenant_memberships
   WHERE id = p_membership_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team member not found.' USING ERRCODE = 'P0002';
  END IF;

  SELECT m.role
    INTO v_actor_role
    FROM public.tenant_memberships m
   WHERE m.tenant_id = v_target.tenant_id
     AND m.user_id = v_user_id
     AND m.status = 'active';

  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Only owners and admins can change team roles.' USING ERRCODE = '42501';
  END IF;

  IF v_target.user_id = v_user_id THEN
    RAISE EXCEPTION 'You cannot change your own role.' USING ERRCODE = '42501';
  END IF;

  IF v_target.role = 'owner' OR p_new_role = 'owner' THEN
    RAISE EXCEPTION 'Ownership cannot be assigned or revoked via role updates.'
      USING ERRCODE = '42501';
  END IF;

  IF v_actor_role = 'admin' AND (v_target.role NOT IN ('manager', 'staff') OR p_new_role NOT IN ('manager', 'staff')) THEN
    RAISE EXCEPTION 'Admins can only manage manager and staff roles.'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.tenant_memberships
     SET role = p_new_role
   WHERE id = v_target.id;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    before_json,
    after_json
  ) VALUES (
    v_target.tenant_id,
    'merchant_user',
    v_user_id,
    'team.member_role_updated',
    'tenant_membership',
    v_target.id::text,
    pg_catalog.jsonb_build_object('role', v_target.role),
    pg_catalog.jsonb_build_object('role', p_new_role)
  );

  INSERT INTO public.notifications (
    tenant_id,
    recipient_user_id,
    event_type,
    title,
    body,
    action_url
  ) VALUES (
    v_target.tenant_id,
    v_target.user_id,
    'team.role_changed',
    'Workspace role updated',
    'Your role was updated to ' || p_new_role::text || '.',
    '/dashboard'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.update_tenant_member_role(UUID, public.tenant_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_tenant_member_role(UUID, public.tenant_role) TO authenticated;

CREATE OR REPLACE FUNCTION public.update_tenant_member_status(
  p_membership_id UUID,
  p_new_status public.member_status
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_actor_role public.tenant_role;
  v_target public.tenant_memberships%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_target
    FROM public.tenant_memberships
   WHERE id = p_membership_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team member not found.' USING ERRCODE = 'P0002';
  END IF;

  SELECT m.role
    INTO v_actor_role
    FROM public.tenant_memberships m
   WHERE m.tenant_id = v_target.tenant_id
     AND m.user_id = v_user_id
     AND m.status = 'active';

  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Only owners and admins can suspend or reactivate team members.'
      USING ERRCODE = '42501';
  END IF;

  IF v_target.user_id = v_user_id THEN
    RAISE EXCEPTION 'You cannot change your own membership status.' USING ERRCODE = '42501';
  END IF;

  IF v_target.role = 'owner' THEN
    RAISE EXCEPTION 'Business owners cannot be suspended from the team menu.'
      USING ERRCODE = '42501';
  END IF;

  IF v_actor_role = 'admin' AND v_target.role NOT IN ('manager', 'staff') THEN
    RAISE EXCEPTION 'Admins can only manage manager and staff members.'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.tenant_memberships
     SET status = p_new_status
   WHERE id = v_target.id;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    before_json,
    after_json
  ) VALUES (
    v_target.tenant_id,
    'merchant_user',
    v_user_id,
    'team.member_status_updated',
    'tenant_membership',
    v_target.id::text,
    pg_catalog.jsonb_build_object('status', v_target.status),
    pg_catalog.jsonb_build_object('status', p_new_status)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.update_tenant_member_status(UUID, public.member_status) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_tenant_member_status(UUID, public.member_status) TO authenticated;

CREATE OR REPLACE FUNCTION public.remove_tenant_member(p_membership_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_actor_role public.tenant_role;
  v_target public.tenant_memberships%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_target
    FROM public.tenant_memberships
   WHERE id = p_membership_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team member not found.' USING ERRCODE = 'P0002';
  END IF;

  SELECT m.role
    INTO v_actor_role
    FROM public.tenant_memberships m
   WHERE m.tenant_id = v_target.tenant_id
     AND m.user_id = v_user_id
     AND m.status = 'active';

  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Only owners and admins can remove team members.'
      USING ERRCODE = '42501';
  END IF;

  IF v_target.user_id = v_user_id THEN
    RAISE EXCEPTION 'You cannot remove yourself from the workspace.' USING ERRCODE = '42501';
  END IF;

  IF v_target.role = 'owner' THEN
    RAISE EXCEPTION 'Business owners cannot be removed from the team menu.'
      USING ERRCODE = '42501';
  END IF;

  IF v_actor_role = 'admin' AND v_target.role NOT IN ('manager', 'staff') THEN
    RAISE EXCEPTION 'Admins can only remove manager and staff members.'
      USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.tenant_memberships
   WHERE id = v_target.id;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    before_json
  ) VALUES (
    v_target.tenant_id,
    'merchant_user',
    v_user_id,
    'team.member_removed',
    'tenant_membership',
    v_target.id::text,
    pg_catalog.jsonb_build_object(
      'removed_user_id', v_target.user_id,
      'role', v_target.role
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.remove_tenant_member(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_tenant_member(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_staff_permission_override(
  p_tenant_id UUID,
  p_membership_id UUID,
  p_permission_key TEXT,
  p_granted BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_actor_role public.tenant_role;
  v_target public.tenant_memberships%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT m.role
    INTO v_actor_role
    FROM public.tenant_memberships m
   WHERE m.tenant_id = p_tenant_id
     AND m.user_id = v_user_id
     AND m.status = 'active';

  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Only owners and admins can configure permission overrides.'
      USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_target
    FROM public.tenant_memberships
   WHERE id = p_membership_id
     AND tenant_id = p_tenant_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Team member not found in this business.' USING ERRCODE = 'P0002';
  END IF;

  IF v_target.user_id = v_user_id THEN
    RAISE EXCEPTION 'You cannot modify your own permission overrides.'
      USING ERRCODE = '42501';
  END IF;

  IF v_target.role = 'owner' THEN
    RAISE EXCEPTION 'Owner permissions cannot be overridden.'
      USING ERRCODE = '42501';
  END IF;

  IF v_actor_role = 'admin' AND v_target.role NOT IN ('manager', 'staff') THEN
    RAISE EXCEPTION 'Admins can only configure overrides for managers and staff.'
      USING ERRCODE = '42501';
  END IF;

  IF p_permission_key !~ '^[a-z][a-z0-9._-]{2,64}$' THEN
    RAISE EXCEPTION 'Invalid permission key.' USING ERRCODE = '22023';
  END IF;

  IF p_granted IS NULL THEN
    DELETE FROM public.staff_permissions
     WHERE tenant_id = p_tenant_id
       AND membership_id = p_membership_id
       AND permission_key = p_permission_key;
  ELSE
    INSERT INTO public.staff_permissions (
      tenant_id,
      membership_id,
      permission_key,
      granted
    ) VALUES (
      p_tenant_id,
      p_membership_id,
      p_permission_key,
      p_granted
    )
    ON CONFLICT (tenant_id, membership_id, permission_key)
    DO UPDATE SET granted = EXCLUDED.granted, updated_at = pg_catalog.now();
  END IF;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    after_json
  ) VALUES (
    p_tenant_id,
    'merchant_user',
    v_user_id,
    'team.permission_override_updated',
    'staff_permission',
    p_membership_id::text,
    pg_catalog.jsonb_build_object(
      'permission_key', p_permission_key,
      'granted', p_granted
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.set_staff_permission_override(UUID, UUID, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_staff_permission_override(UUID, UUID, TEXT, BOOLEAN) TO authenticated;

-- ------------------------------------------------------------------------------
-- 7. Allowlisted audit event logger for owner/admin settings updates
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.record_tenant_audit_event(
  p_tenant_id UUID,
  p_action TEXT,
  p_resource_type TEXT,
  p_resource_id TEXT,
  p_after_json JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF NOT private.is_tenant_member(p_tenant_id, ARRAY['owner', 'admin']::public.tenant_role[]) THEN
    RAISE EXCEPTION 'Not authorized to record events for this business.'
      USING ERRCODE = '42501';
  END IF;

  IF p_action NOT IN (
    'tenant.settings_updated',
    'tenant.logo_updated',
    'tenant.logo_removed',
    'store.settings_updated'
  ) THEN
    RAISE EXCEPTION 'Audit action is not allowlisted.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    after_json
  ) VALUES (
    p_tenant_id,
    'merchant_user',
    v_user_id,
    p_action,
    p_resource_type,
    p_resource_id,
    COALESCE(p_after_json, '{}'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_tenant_audit_event(UUID, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_tenant_audit_event(UUID, TEXT, TEXT, TEXT, JSONB) TO authenticated;

-- ===== 20261230000006_phase4_storefronts.sql =====
-- ==============================================================================
-- Bizstorerify Migration 0006: Phase 4 Storefront Builder & Themes
-- Preserves all Phase 1-3 RLS protections and public RPC minimization.
-- ==============================================================================

-- 1. Storefront configuration table (draft vs published separation per store)
CREATE TABLE IF NOT EXISTS public.storefront_configs (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL,
  store_id UUID NOT NULL UNIQUE,
  publication_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (publication_status IN ('draft', 'published', 'paused')),
  theme_key TEXT NOT NULL DEFAULT 'modern-minimal'
    CHECK (
      theme_key IN (
        'modern-minimal',
        'fashion-boutique',
        'electronics-store',
        'beauty-cosmetics',
        'grocery-food',
        'general-retail'
      )
    ),
  draft_config JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (pg_catalog.jsonb_typeof(draft_config) = 'object'),
  published_config JSONB
    CHECK (published_config IS NULL OR pg_catalog.jsonb_typeof(published_config) = 'object'),
  published_version INTEGER NOT NULL DEFAULT 0 CHECK (published_version >= 0),
  published_at TIMESTAMPTZ,
  published_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  preview_token_hash TEXT UNIQUE
    CHECK (preview_token_hash IS NULL OR preview_token_hash ~ '^[0-9a-f]{64}$'),
  preview_token_expires_at TIMESTAMPTZ,
  seo_title TEXT CHECK (seo_title IS NULL OR pg_catalog.char_length(seo_title) <= 120),
  seo_description TEXT CHECK (seo_description IS NULL OR pg_catalog.char_length(seo_description) <= 320),
  favicon_path TEXT CHECK (
    favicon_path IS NULL
    OR (
      pg_catalog.char_length(favicon_path) <= 255
      AND favicon_path NOT LIKE '%..%'
    )
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, store_id)
    REFERENCES public.stores (tenant_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_storefront_configs_tenant
  ON public.storefront_configs (tenant_id);

DROP TRIGGER IF EXISTS trg_storefront_configs_updated_at ON public.storefront_configs;
CREATE TRIGGER trg_storefront_configs_updated_at
  BEFORE UPDATE ON public.storefront_configs
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- Enable & FORCE Row Level Security
ALTER TABLE public.storefront_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storefront_configs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS storefront_configs_select_member ON public.storefront_configs;
CREATE POLICY storefront_configs_select_member
  ON public.storefront_configs FOR SELECT
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id)
    OR private.is_platform_admin()
  );

DROP POLICY IF EXISTS storefront_configs_insert_member ON public.storefront_configs;
CREATE POLICY storefront_configs_insert_member
  ON public.storefront_configs FOR INSERT
  TO authenticated
  WITH CHECK (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[])
    AND publication_status = 'draft'
    AND published_config IS NULL
    AND published_version = 0
  );

DROP POLICY IF EXISTS storefront_configs_update_member ON public.storefront_configs;
CREATE POLICY storefront_configs_update_member
  ON public.storefront_configs FOR UPDATE
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[])
  )
  WITH CHECK (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[])
  );

-- Prevent non-owner/admin roles (and direct client updates) from forging publication state.
CREATE OR REPLACE FUNCTION private.guard_storefront_publish_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.role()) = 'authenticated' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.store_id IS DISTINCT FROM OLD.store_id
    THEN
      RAISE EXCEPTION 'Storefront tenant_id and store_id cannot be modified.'
        USING ERRCODE = '42501';
    END IF;

    IF (
      NEW.publication_status IS DISTINCT FROM OLD.publication_status
      OR NEW.published_config IS DISTINCT FROM OLD.published_config
      OR NEW.published_version IS DISTINCT FROM OLD.published_version
      OR NEW.published_at IS DISTINCT FROM OLD.published_at
      OR NEW.published_by IS DISTINCT FROM OLD.published_by
    ) AND NOT private.is_tenant_member(OLD.tenant_id, ARRAY['owner', 'admin']::public.tenant_role[]) THEN
      RAISE EXCEPTION 'Only business owners and admins can publish or unpublish a storefront.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_storefront_configs_guard_publish ON public.storefront_configs;
CREATE TRIGGER trg_storefront_configs_guard_publish
  BEFORE UPDATE ON public.storefront_configs
  FOR EACH ROW EXECUTE FUNCTION private.guard_storefront_publish_columns();

-- 2. Defense-in-depth: block dangerous extensions inside public storage bucket uploads.
DROP POLICY IF EXISTS store_public_write_tenant_member ON storage.objects;
CREATE POLICY store_public_write_tenant_member
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'store-public'
    AND name NOT LIKE '%..%'
    AND pg_catalog.lower(name) !~ '\.(exe|sh|bat|cmd|js|mjs|cjs|php|py|rb|html|htm|svg)$'
    AND (storage.foldername(name))[2] IS NOT NULL
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND private.is_tenant_member(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'admin', 'manager']::public.tenant_role[]
    )
  );

-- 3. Atomic storefront publication RPCs (owner/admin only)
CREATE OR REPLACE FUNCTION public.publish_storefront(p_store_id UUID)
RETURNS TABLE (
  published_version INTEGER,
  published_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_store public.stores%ROWTYPE;
  v_cfg public.storefront_configs%ROWTYPE;
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_new_ver INTEGER;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_store FROM public.stores WHERE id = p_store_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store not found.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT private.is_tenant_member(v_store.tenant_id, ARRAY['owner', 'admin']::public.tenant_role[]) THEN
    RAISE EXCEPTION 'Only business owners and admins can publish this storefront.'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.storefront_configs (tenant_id, store_id, theme_key, draft_config, publication_status)
  VALUES (v_store.tenant_id, v_store.id, 'modern-minimal', '{}'::jsonb, 'draft')
  ON CONFLICT (store_id) DO NOTHING;

  SELECT * INTO v_cfg
    FROM public.storefront_configs
   WHERE store_id = v_store.id
   FOR UPDATE;

  v_new_ver := v_cfg.published_version + 1;

  UPDATE public.storefront_configs
     SET publication_status = 'published',
         published_config = v_cfg.draft_config,
         published_version = v_new_ver,
         published_at = v_now,
         published_by = v_user_id
   WHERE id = v_cfg.id;

  UPDATE public.stores
     SET is_live = true,
         storefront_version = v_new_ver
   WHERE id = v_store.id;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    after_json
  ) VALUES (
    v_store.tenant_id,
    'merchant_user',
    v_user_id,
    'storefront.published',
    'storefront_config',
    v_cfg.id::text,
    pg_catalog.jsonb_build_object(
      'theme_key', v_cfg.theme_key,
      'published_version', v_new_ver
    )
  );

  RETURN QUERY SELECT v_new_ver, v_now;
END;
$$;

REVOKE ALL ON FUNCTION public.publish_storefront(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_storefront(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.unpublish_storefront(
  p_store_id UUID,
  p_target_status TEXT DEFAULT 'paused'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_store public.stores%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF p_target_status NOT IN ('draft', 'paused') THEN
    RAISE EXCEPTION 'Target status must be draft or paused.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_store FROM public.stores WHERE id = p_store_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store not found.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT private.is_tenant_member(v_store.tenant_id, ARRAY['owner', 'admin']::public.tenant_role[]) THEN
    RAISE EXCEPTION 'Only business owners and admins can unpublish this storefront.'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.storefront_configs (tenant_id, store_id, theme_key, draft_config, publication_status)
  VALUES (v_store.tenant_id, v_store.id, 'modern-minimal', '{}'::jsonb, p_target_status)
  ON CONFLICT (store_id) DO UPDATE
    SET publication_status = p_target_status;

  UPDATE public.stores
     SET is_live = false
   WHERE id = v_store.id;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    after_json
  ) VALUES (
    v_store.tenant_id,
    'merchant_user',
    v_user_id,
    'storefront.unpublished',
    'storefront_config',
    v_store.id::text,
    pg_catalog.jsonb_build_object('publication_status', p_target_status)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.unpublish_storefront(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unpublish_storefront(UUID, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.rotate_storefront_preview_token(
  p_store_id UUID,
  p_token_hash TEXT,
  p_expires_in_hours INTEGER DEFAULT 24
)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_store public.stores%ROWTYPE;
  v_clean_hash TEXT := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_token_hash, '')));
  v_hours INTEGER := GREATEST(1, LEAST(COALESCE(p_expires_in_hours, 24), 168));
  v_expires TIMESTAMPTZ := pg_catalog.now() + pg_catalog.make_interval(hours => v_hours);
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF v_clean_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid preview token hash.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_store FROM public.stores WHERE id = p_store_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store not found.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT private.is_tenant_member(v_store.tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]) THEN
    RAISE EXCEPTION 'Not authorized to generate preview links.' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.storefront_configs (
    tenant_id,
    store_id,
    theme_key,
    draft_config,
    publication_status,
    preview_token_hash,
    preview_token_expires_at
  ) VALUES (
    v_store.tenant_id,
    v_store.id,
    'modern-minimal',
    '{}'::jsonb,
    'draft',
    v_clean_hash,
    v_expires
  )
  ON CONFLICT (store_id) DO UPDATE
    SET preview_token_hash = v_clean_hash,
        preview_token_expires_at = v_expires;

  RETURN v_expires;
END;
$$;

REVOKE ALL ON FUNCTION public.rotate_storefront_preview_token(UUID, TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rotate_storefront_preview_token(UUID, TEXT, INTEGER) TO authenticated;

-- 4. Public & authorized preview storefront bundle RPCs (zero private tenant IDs leaked!)
CREATE OR REPLACE FUNCTION public.get_public_storefront_bundle(p_key TEXT)
RETURNS TABLE (
  store_name TEXT,
  business_name TEXT,
  default_currency CHAR(3),
  availability TEXT,
  theme_key TEXT,
  config JSONB,
  seo_title TEXT,
  seo_description TEXT,
  favicon_path TEXT,
  logo_path TEXT,
  support_email TEXT,
  contact_phone TEXT,
  address_json JSONB,
  canonical_hostname TEXT,
  is_preview BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clean TEXT := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_key, '')));
BEGIN
  IF v_clean = '' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    s.name,
    t.business_name,
    s.default_currency,
    CASE
      WHEN t.lifecycle_status NOT IN ('active', 'past_due', 'grace_period') THEN 'paused'
      WHEN NOT s.is_live OR COALESCE(sc.publication_status, 'draft') = 'paused' THEN 'paused'
      WHEN COALESCE(sc.publication_status, 'draft') = 'draft' THEN 'draft'
      ELSE 'live'
    END AS availability,
    COALESCE(sc.theme_key, 'modern-minimal'),
    COALESCE(sc.published_config, '{}'::jsonb),
    sc.seo_title,
    sc.seo_description,
    sc.favicon_path,
    t.logo_path,
    COALESCE(s.contact_email, t.support_email),
    COALESCE(s.contact_phone, t.contact_phone),
    t.address_json,
    (
      SELECT pd.hostname
        FROM public.domains pd
       WHERE pd.store_id = s.id
         AND pd.status = 'active'
       ORDER BY pd.is_primary DESC, pd.created_at ASC
       LIMIT 1
    ) AS canonical_hostname,
    false AS is_preview
  FROM public.stores s
  JOIN public.tenants t ON t.id = s.tenant_id
  LEFT JOIN public.storefront_configs sc ON sc.store_id = s.id
  LEFT JOIN public.domains d
    ON d.store_id = s.id
   AND d.hostname = v_clean
   AND d.status = 'active'
  WHERE (
      (s.subdomain = v_clean AND s.subdomain_released_at IS NULL)
      OR d.hostname = v_clean
    )
    AND t.lifecycle_status <> 'closed'
  ORDER BY (d.hostname = v_clean) DESC
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_storefront_bundle(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_storefront_bundle(TEXT) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_preview_storefront_bundle(
  p_key TEXT,
  p_token_hash TEXT DEFAULT NULL
)
RETURNS TABLE (
  store_name TEXT,
  business_name TEXT,
  default_currency CHAR(3),
  availability TEXT,
  theme_key TEXT,
  config JSONB,
  seo_title TEXT,
  seo_description TEXT,
  favicon_path TEXT,
  logo_path TEXT,
  support_email TEXT,
  contact_phone TEXT,
  address_json JSONB,
  canonical_hostname TEXT,
  is_preview BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clean TEXT := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_key, '')));
  v_hash TEXT := NULLIF(pg_catalog.lower(pg_catalog.btrim(COALESCE(p_token_hash, ''))), '');
  v_user_id UUID := (SELECT auth.uid());
BEGIN
  IF v_clean = '' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    s.name,
    t.business_name,
    s.default_currency,
    'live'::text AS availability,
    COALESCE(sc.theme_key, 'modern-minimal'),
    COALESCE(sc.draft_config, sc.published_config, '{}'::jsonb),
    sc.seo_title,
    sc.seo_description,
    sc.favicon_path,
    t.logo_path,
    COALESCE(s.contact_email, t.support_email),
    COALESCE(s.contact_phone, t.contact_phone),
    t.address_json,
    (
      SELECT pd.hostname
        FROM public.domains pd
       WHERE pd.store_id = s.id
         AND pd.status = 'active'
       ORDER BY pd.is_primary DESC, pd.created_at ASC
       LIMIT 1
    ) AS canonical_hostname,
    true AS is_preview
  FROM public.stores s
  JOIN public.tenants t ON t.id = s.tenant_id
  LEFT JOIN public.storefront_configs sc ON sc.store_id = s.id
  LEFT JOIN public.domains d
    ON d.store_id = s.id
   AND d.hostname = v_clean
   AND d.status = 'active'
  WHERE (
      (s.subdomain = v_clean AND s.subdomain_released_at IS NULL)
      OR d.hostname = v_clean
    )
    AND t.lifecycle_status <> 'closed'
    AND (
      (
        v_hash IS NOT NULL
        AND v_hash ~ '^[0-9a-f]{64}$'
        AND sc.preview_token_hash = v_hash
        AND sc.preview_token_expires_at > pg_catalog.now()
      )
      OR (
        v_user_id IS NOT NULL
        AND private.is_tenant_member(s.tenant_id)
      )
    )
  ORDER BY (d.hostname = v_clean) DESC
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.get_preview_storefront_bundle(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_preview_storefront_bundle(TEXT, TEXT) TO anon, authenticated, service_role;

-- ===== 20261230000007_phase5_catalog_and_inventory.sql =====
-- ==============================================================================
-- Bizstorerify Migration 0007: Phase 5 Products, Categories, Variants & Inventory
-- Composite (tenant_id, id) foreign keys enforce structural tenant isolation.
-- Monetary amounts use BIGINT minor units (zero floating-point columns).
-- Stock movements ledger is strictly append-only and audited.
-- ==============================================================================

-- 1. Categories (tenant-scoped, supports parent/child hierarchy)
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  parent_id UUID,
  name TEXT NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(name)) BETWEEN 2 AND 100),
  slug TEXT NOT NULL CHECK (slug ~ '^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$'),
  description TEXT CHECK (description IS NULL OR pg_catalog.char_length(description) <= 500),
  image_path TEXT CHECK (
    image_path IS NULL
    OR (pg_catalog.char_length(image_path) <= 255 AND image_path NOT LIKE '%..%')
  ),
  is_visible BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, slug),
  FOREIGN KEY (tenant_id, parent_id)
    REFERENCES public.categories (tenant_id, id)
    ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_categories_tenant_sort
  ON public.categories (tenant_id, sort_order, name);

DROP TRIGGER IF EXISTS trg_categories_updated_at ON public.categories;
CREATE TRIGGER trg_categories_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS categories_select_member ON public.categories;
CREATE POLICY categories_select_member
  ON public.categories FOR SELECT
  TO authenticated
  USING (private.is_tenant_member(tenant_id) OR private.is_platform_admin());

DROP POLICY IF EXISTS categories_manage_member ON public.categories;
CREATE POLICY categories_manage_member
  ON public.categories FOR ALL
  TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]));

-- 2. Products (physical & digital; BIGINT minor currency units)
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  category_id UUID,
  name TEXT NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(name)) BETWEEN 2 AND 160),
  slug TEXT NOT NULL CHECK (slug ~ '^[a-z0-9](?:[a-z0-9-]{0,138}[a-z0-9])?$'),
  short_description TEXT CHECK (short_description IS NULL OR pg_catalog.char_length(short_description) <= 300),
  description TEXT CHECK (description IS NULL OR pg_catalog.char_length(description) <= 8000),
  sku TEXT CHECK (sku IS NULL OR pg_catalog.char_length(pg_catalog.btrim(sku)) BETWEEN 1 AND 80),
  barcode TEXT CHECK (barcode IS NULL OR pg_catalog.char_length(barcode) <= 80),
  product_type TEXT NOT NULL DEFAULT 'physical' CHECK (product_type IN ('physical', 'digital')),
  brand TEXT CHECK (brand IS NULL OR pg_catalog.char_length(brand) <= 100),
  cost_price_minor BIGINT NOT NULL DEFAULT 0 CHECK (cost_price_minor >= 0),
  price_minor BIGINT NOT NULL DEFAULT 0 CHECK (price_minor >= 0),
  sale_price_minor BIGINT CHECK (sale_price_minor IS NULL OR sale_price_minor >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'NGN' CHECK (currency ~ '^[A-Z]{3}$'),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  is_visible BOOLEAN NOT NULL DEFAULT true,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  has_variants BOOLEAN NOT NULL DEFAULT false,
  allow_negative_stock BOOLEAN NOT NULL DEFAULT false,
  weight_grams INTEGER CHECK (weight_grams IS NULL OR weight_grams >= 0),
  length_mm INTEGER CHECK (length_mm IS NULL OR length_mm >= 0),
  width_mm INTEGER CHECK (width_mm IS NULL OR width_mm >= 0),
  height_mm INTEGER CHECK (height_mm IS NULL OR height_mm >= 0),
  seo_title TEXT CHECK (seo_title IS NULL OR pg_catalog.char_length(seo_title) <= 120),
  seo_description TEXT CHECK (seo_description IS NULL OR pg_catalog.char_length(seo_description) <= 320),
  digital_download_limit INTEGER CHECK (digital_download_limit IS NULL OR digital_download_limit >= 1),
  digital_expiry_days INTEGER CHECK (digital_expiry_days IS NULL OR digital_expiry_days >= 1),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, slug),
  FOREIGN KEY (tenant_id, category_id)
    REFERENCES public.categories (tenant_id, id)
    ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_products_tenant_sku_unique
  ON public.products (tenant_id, pg_catalog.lower(sku))
  WHERE sku IS NOT NULL AND pg_catalog.btrim(sku) <> '';

CREATE INDEX IF NOT EXISTS idx_products_tenant_status
  ON public.products (tenant_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_products_tenant_category
  ON public.products (tenant_id, category_id);

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS products_select_member ON public.products;
CREATE POLICY products_select_member
  ON public.products FOR SELECT
  TO authenticated
  USING (private.is_tenant_member(tenant_id) OR private.is_platform_admin());

DROP POLICY IF EXISTS products_manage_member ON public.products;
CREATE POLICY products_manage_member
  ON public.products FOR ALL
  TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]));

-- 3. Product images (multiple per product, ordered, primary flag)
CREATE TABLE IF NOT EXISTS public.product_images (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL,
  product_id UUID NOT NULL,
  storage_path TEXT NOT NULL
    CHECK (pg_catalog.char_length(storage_path) <= 255 AND storage_path NOT LIKE '%..%'),
  alt_text TEXT CHECK (alt_text IS NULL OR pg_catalog.char_length(alt_text) <= 200),
  is_primary BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, product_id)
    REFERENCES public.products (tenant_id, id)
    ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_product_images_one_primary
  ON public.product_images (product_id)
  WHERE is_primary = true;

CREATE INDEX IF NOT EXISTS idx_product_images_product_sort
  ON public.product_images (tenant_id, product_id, sort_order);

ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS product_images_select_member ON public.product_images;
CREATE POLICY product_images_select_member
  ON public.product_images FOR SELECT
  TO authenticated
  USING (private.is_tenant_member(tenant_id) OR private.is_platform_admin());

DROP POLICY IF EXISTS product_images_manage_member ON public.product_images;
CREATE POLICY product_images_manage_member
  ON public.product_images FOR ALL
  TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]));

-- 4. Product variants (options, SKU, pricing, assigned image)
CREATE TABLE IF NOT EXISTS public.product_variants (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL,
  product_id UUID NOT NULL,
  title TEXT NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(title)) BETWEEN 1 AND 160),
  sku TEXT CHECK (sku IS NULL OR pg_catalog.char_length(pg_catalog.btrim(sku)) BETWEEN 1 AND 80),
  barcode TEXT CHECK (barcode IS NULL OR pg_catalog.char_length(barcode) <= 80),
  option_values JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (pg_catalog.jsonb_typeof(option_values) = 'object'),
  cost_price_minor BIGINT CHECK (cost_price_minor IS NULL OR cost_price_minor >= 0),
  price_minor BIGINT CHECK (price_minor IS NULL OR price_minor >= 0),
  sale_price_minor BIGINT CHECK (sale_price_minor IS NULL OR sale_price_minor >= 0),
  image_id UUID,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, product_id)
    REFERENCES public.products (tenant_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, image_id)
    REFERENCES public.product_images (tenant_id, id)
    ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_product_variants_tenant_sku_unique
  ON public.product_variants (tenant_id, pg_catalog.lower(sku))
  WHERE sku IS NOT NULL AND pg_catalog.btrim(sku) <> '';

CREATE INDEX IF NOT EXISTS idx_product_variants_product
  ON public.product_variants (tenant_id, product_id, sort_order);

DROP TRIGGER IF EXISTS trg_product_variants_updated_at ON public.product_variants;
CREATE TRIGGER trg_product_variants_updated_at
  BEFORE UPDATE ON public.product_variants
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS product_variants_select_member ON public.product_variants;
CREATE POLICY product_variants_select_member
  ON public.product_variants FOR SELECT
  TO authenticated
  USING (private.is_tenant_member(tenant_id) OR private.is_platform_admin());

DROP POLICY IF EXISTS product_variants_manage_member ON public.product_variants;
CREATE POLICY product_variants_manage_member
  ON public.product_variants FOR ALL
  TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]));

-- 5. Inventory locations (multi-warehouse ready)
CREATE TABLE IF NOT EXISTS public.inventory_locations (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(name)) BETWEEN 2 AND 100),
  code TEXT NOT NULL CHECK (code ~ '^[A-Z0-9_-]{2,20}$'),
  is_default BOOLEAN NOT NULL DEFAULT false,
  address_json JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (pg_catalog.jsonb_typeof(address_json) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, code)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_inventory_locations_one_default
  ON public.inventory_locations (tenant_id)
  WHERE is_default = true;

DROP TRIGGER IF EXISTS trg_inventory_locations_updated_at ON public.inventory_locations;
CREATE TRIGGER trg_inventory_locations_updated_at
  BEFORE UPDATE ON public.inventory_locations
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.inventory_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_locations FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS inventory_locations_select_member ON public.inventory_locations;
CREATE POLICY inventory_locations_select_member
  ON public.inventory_locations FOR SELECT
  TO authenticated
  USING (private.is_tenant_member(tenant_id) OR private.is_platform_admin());

DROP POLICY IF EXISTS inventory_locations_manage_member ON public.inventory_locations;
CREATE POLICY inventory_locations_manage_member
  ON public.inventory_locations FOR ALL
  TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]));

-- 6. Inventory items (current quantities per product/variant + location)
CREATE TABLE IF NOT EXISTS public.inventory_items (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL,
  product_id UUID NOT NULL,
  variant_id UUID,
  location_id UUID NOT NULL,
  quantity_available INTEGER NOT NULL DEFAULT 0,
  quantity_reserved INTEGER NOT NULL DEFAULT 0 CHECK (quantity_reserved >= 0),
  quantity_incoming INTEGER NOT NULL DEFAULT 0 CHECK (quantity_incoming >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, product_id)
    REFERENCES public.products (tenant_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, variant_id)
    REFERENCES public.product_variants (tenant_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, location_id)
    REFERENCES public.inventory_locations (tenant_id, id)
    ON DELETE RESTRICT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_inventory_items_unique_scope
  ON public.inventory_items (
    tenant_id,
    product_id,
    COALESCE(variant_id, '00000000-0000-0000-0000-000000000000'::uuid),
    location_id
  );

CREATE INDEX IF NOT EXISTS idx_inventory_items_tenant_product
  ON public.inventory_items (tenant_id, product_id);

DROP TRIGGER IF EXISTS trg_inventory_items_updated_at ON public.inventory_items;
CREATE TRIGGER trg_inventory_items_updated_at
  BEFORE UPDATE ON public.inventory_items
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_items FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS inventory_items_select_member ON public.inventory_items;
CREATE POLICY inventory_items_select_member
  ON public.inventory_items FOR SELECT
  TO authenticated
  USING (private.is_tenant_member(tenant_id) OR private.is_platform_admin());

-- Direct updates allowed only for low_stock_threshold / initial inserts; quantities mutate via adjust_inventory_stock RPC.
DROP POLICY IF EXISTS inventory_items_insert_member ON public.inventory_items;
CREATE POLICY inventory_items_insert_member
  ON public.inventory_items FOR INSERT
  TO authenticated
  WITH CHECK (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[])
    AND quantity_available >= 0
    AND quantity_reserved = 0
  );

DROP POLICY IF EXISTS inventory_items_update_threshold ON public.inventory_items;
CREATE POLICY inventory_items_update_threshold
  ON public.inventory_items FOR UPDATE
  TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]));

-- 7. Append-only Stock Movements Ledger (immutable audit trail)
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL,
  inventory_item_id UUID NOT NULL,
  product_id UUID NOT NULL,
  variant_id UUID,
  location_id UUID NOT NULL,
  movement_type TEXT NOT NULL CHECK (
    movement_type IN (
      'initial',
      'addition',
      'reduction',
      'adjustment',
      'incoming',
      'reserved',
      'released',
      'sale',
      'return'
    )
  ),
  quantity_delta INTEGER NOT NULL,
  quantity_before INTEGER NOT NULL,
  quantity_after INTEGER NOT NULL,
  unit_cost_minor BIGINT CHECK (unit_cost_minor IS NULL OR unit_cost_minor >= 0),
  reason TEXT CHECK (reason IS NULL OR pg_catalog.char_length(reason) <= 300),
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  FOREIGN KEY (tenant_id, inventory_item_id)
    REFERENCES public.inventory_items (tenant_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, product_id)
    REFERENCES public.products (tenant_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_tenant_created
  ON public.stock_movements (tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_stock_movements_item
  ON public.stock_movements (inventory_item_id, created_at DESC);

CREATE OR REPLACE FUNCTION private.prevent_stock_movement_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'stock_movements is append-only and cannot be modified or deleted.';
END;
$$;

DROP TRIGGER IF EXISTS trg_stock_movements_immutable ON public.stock_movements;
CREATE TRIGGER trg_stock_movements_immutable
  BEFORE UPDATE OR DELETE ON public.stock_movements
  FOR EACH ROW EXECUTE FUNCTION private.prevent_stock_movement_mutation();

REVOKE UPDATE, DELETE, TRUNCATE ON public.stock_movements FROM PUBLIC, anon, authenticated;

ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS stock_movements_select_member ON public.stock_movements;
CREATE POLICY stock_movements_select_member
  ON public.stock_movements FOR SELECT
  TO authenticated
  USING (private.is_tenant_member(tenant_id) OR private.is_platform_admin());

-- 8. Digital product assets (private storage ONLY; no permanent public URLs)
CREATE TABLE IF NOT EXISTS public.digital_assets (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL,
  product_id UUID NOT NULL,
  storage_path TEXT NOT NULL
    CHECK (pg_catalog.char_length(storage_path) <= 255 AND storage_path NOT LIKE '%..%'),
  file_name TEXT NOT NULL CHECK (pg_catalog.char_length(file_name) BETWEEN 1 AND 200),
  description TEXT CHECK (description IS NULL OR pg_catalog.char_length(description) <= 400),
  mime_type TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 104857600),
  download_limit INTEGER CHECK (download_limit IS NULL OR download_limit >= 1),
  expiry_days INTEGER CHECK (expiry_days IS NULL OR expiry_days >= 1),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, product_id)
    REFERENCES public.products (tenant_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_digital_assets_product
  ON public.digital_assets (tenant_id, product_id);

DROP TRIGGER IF EXISTS trg_digital_assets_updated_at ON public.digital_assets;
CREATE TRIGGER trg_digital_assets_updated_at
  BEFORE UPDATE ON public.digital_assets
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.digital_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.digital_assets FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS digital_assets_select_member ON public.digital_assets;
CREATE POLICY digital_assets_select_member
  ON public.digital_assets FOR SELECT
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[])
    OR private.is_platform_admin()
  );

DROP POLICY IF EXISTS digital_assets_manage_member ON public.digital_assets;
CREATE POLICY digital_assets_manage_member
  ON public.digital_assets FOR ALL
  TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]));

-- 9. Atomic inventory location & stock adjustment RPCs (with row locking + alerts)
CREATE OR REPLACE FUNCTION public.ensure_default_inventory_location(p_tenant_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_location_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF NOT private.is_tenant_member(p_tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]) THEN
    RAISE EXCEPTION 'Not authorized to manage inventory for this business.'
      USING ERRCODE = '42501';
  END IF;

  SELECT id INTO v_location_id
    FROM public.inventory_locations
   WHERE tenant_id = p_tenant_id AND is_default = true
   LIMIT 1;

  IF v_location_id IS NULL THEN
    INSERT INTO public.inventory_locations (tenant_id, name, code, is_default)
    VALUES (p_tenant_id, 'Main Warehouse', 'MAIN', true)
    ON CONFLICT (tenant_id, code) DO UPDATE SET is_default = true
    RETURNING id INTO v_location_id;
  END IF;

  RETURN v_location_id;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_default_inventory_location(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_default_inventory_location(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.adjust_inventory_stock(
  p_inventory_item_id UUID,
  p_movement_type TEXT,
  p_quantity_delta INTEGER,
  p_reason TEXT DEFAULT NULL,
  p_unit_cost_minor BIGINT DEFAULT NULL
)
RETURNS TABLE (
  inventory_item_id UUID,
  quantity_before INTEGER,
  quantity_after INTEGER,
  stock_status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_actor_role public.tenant_role;
  v_item public.inventory_items%ROWTYPE;
  v_product public.products%ROWTYPE;
  v_before INTEGER;
  v_after INTEGER;
  v_delta INTEGER := COALESCE(p_quantity_delta, 0);
  v_status TEXT;
  v_recipient UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF p_movement_type NOT IN ('initial', 'addition', 'reduction', 'adjustment', 'incoming') THEN
    RAISE EXCEPTION 'Unsupported stock movement type.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_item
    FROM public.inventory_items
   WHERE id = p_inventory_item_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Inventory item not found.' USING ERRCODE = 'P0002';
  END IF;

  SELECT m.role INTO v_actor_role
    FROM public.tenant_memberships m
   WHERE m.tenant_id = v_item.tenant_id
     AND m.user_id = v_user_id
     AND m.status = 'active';

  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'admin', 'manager') THEN
    RAISE EXCEPTION 'Not authorized to adjust inventory.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_product
    FROM public.products
   WHERE id = v_item.product_id
     AND tenant_id = v_item.tenant_id;

  IF p_movement_type = 'incoming' THEN
    v_before := v_item.quantity_incoming;
    v_after := v_before + v_delta;
    IF v_after < 0 THEN
      RAISE EXCEPTION 'Incoming stock cannot be negative.' USING ERRCODE = '22023';
    END IF;
    UPDATE public.inventory_items
       SET quantity_incoming = v_after
     WHERE id = v_item.id;
  ELSE
    v_before := v_item.quantity_available;
    IF p_movement_type = 'addition' AND v_delta < 0 THEN
      v_delta := -v_delta;
    ELSIF p_movement_type = 'reduction' AND v_delta > 0 THEN
      v_delta := -v_delta;
    END IF;
    v_after := v_before + v_delta;

    IF v_after < 0 AND NOT (v_product.allow_negative_stock AND v_actor_role IN ('owner', 'admin')) THEN
      RAISE EXCEPTION 'Insufficient stock. Negative inventory is not permitted for this product.'
        USING ERRCODE = '22023';
    END IF;

    UPDATE public.inventory_items
       SET quantity_available = v_after
     WHERE id = v_item.id;
  END IF;

  INSERT INTO public.stock_movements (
    tenant_id,
    inventory_item_id,
    product_id,
    variant_id,
    location_id,
    movement_type,
    quantity_delta,
    quantity_before,
    quantity_after,
    unit_cost_minor,
    reason,
    actor_id
  ) VALUES (
    v_item.tenant_id,
    v_item.id,
    v_item.product_id,
    v_item.variant_id,
    v_item.location_id,
    p_movement_type,
    v_delta,
    v_before,
    v_after,
    COALESCE(p_unit_cost_minor, v_product.cost_price_minor),
    NULLIF(pg_catalog.btrim(COALESCE(p_reason, '')), ''),
    v_user_id
  );

  v_status := CASE
    WHEN p_movement_type = 'incoming' THEN
      CASE
        WHEN v_item.quantity_available <= 0 THEN 'out_of_stock'
        WHEN v_item.quantity_available <= v_item.low_stock_threshold THEN 'low_stock'
        ELSE 'in_stock'
      END
    WHEN v_after <= 0 THEN 'out_of_stock'
    WHEN v_after <= v_item.low_stock_threshold THEN 'low_stock'
    ELSE 'in_stock'
  END;

  -- Emit in-app low-stock / out-of-stock alerts when crossing thresholds.
  IF p_movement_type <> 'incoming' AND v_product.product_type = 'physical' THEN
    IF v_after <= 0 AND v_before > 0 THEN
      FOR v_recipient IN
        SELECT m.user_id FROM public.tenant_memberships m
         WHERE m.tenant_id = v_item.tenant_id
           AND m.status = 'active'
           AND m.role IN ('owner', 'admin', 'manager')
      LOOP
        INSERT INTO public.notifications (tenant_id, recipient_user_id, event_type, title, body, action_url)
        VALUES (
          v_item.tenant_id,
          v_recipient,
          'inventory.out_of_stock',
          'Out of stock: ' || v_product.name,
          v_product.name || ' reached 0 available units.',
          '/dashboard/inventory'
        );
      END LOOP;
    ELSIF v_after > 0 AND v_after <= v_item.low_stock_threshold AND v_before > v_item.low_stock_threshold THEN
      FOR v_recipient IN
        SELECT m.user_id FROM public.tenant_memberships m
         WHERE m.tenant_id = v_item.tenant_id
           AND m.status = 'active'
           AND m.role IN ('owner', 'admin', 'manager')
      LOOP
        INSERT INTO public.notifications (tenant_id, recipient_user_id, event_type, title, body, action_url)
        VALUES (
          v_item.tenant_id,
          v_recipient,
          'inventory.low_stock',
          'Low stock: ' || v_product.name,
          v_product.name || ' has ' || v_after::text || ' unit(s) remaining (threshold ' || v_item.low_stock_threshold::text || ').',
          '/dashboard/inventory'
        );
      END LOOP;
    END IF;
  END IF;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    after_json
  ) VALUES (
    v_item.tenant_id,
    'merchant_user',
    v_user_id,
    'inventory.stock_adjusted',
    'inventory_item',
    v_item.id::text,
    pg_catalog.jsonb_build_object(
      'product_id', v_item.product_id,
      'movement_type', p_movement_type,
      'quantity_before', v_before,
      'quantity_after', v_after,
      'delta', v_delta
    )
  );

  RETURN QUERY SELECT v_item.id, v_before, v_after, v_status;
END;
$$;

REVOKE ALL ON FUNCTION public.adjust_inventory_stock(UUID, TEXT, INTEGER, TEXT, BIGINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.adjust_inventory_stock(UUID, TEXT, INTEGER, TEXT, BIGINT) TO authenticated;

-- 10. Public & preview catalog RPCs (zero cost_price, zero private file paths, zero internal tenant_id)
CREATE OR REPLACE FUNCTION public.get_public_storefront_categories(
  p_key TEXT,
  p_preview_token_hash TEXT DEFAULT NULL
)
RETURNS TABLE (
  slug TEXT,
  name TEXT,
  description TEXT,
  image_path TEXT,
  parent_slug TEXT,
  product_count BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clean TEXT := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_key, '')));
  v_hash TEXT := NULLIF(pg_catalog.lower(pg_catalog.btrim(COALESCE(p_preview_token_hash, ''))), '');
  v_tenant_id UUID;
  v_is_authorized_preview BOOLEAN := false;
BEGIN
  SELECT
    s.tenant_id,
    (
      (
        v_hash IS NOT NULL
        AND v_hash ~ '^[0-9a-f]{64}$'
        AND sc.preview_token_hash = v_hash
        AND sc.preview_token_expires_at > pg_catalog.now()
      )
      OR (
        (SELECT auth.uid()) IS NOT NULL
        AND private.is_tenant_member(s.tenant_id)
      )
    )
    INTO v_tenant_id, v_is_authorized_preview
    FROM public.stores s
    JOIN public.tenants t ON t.id = s.tenant_id
    LEFT JOIN public.storefront_configs sc ON sc.store_id = s.id
    LEFT JOIN public.domains d ON d.store_id = s.id AND d.hostname = v_clean AND d.status = 'active'
   WHERE (
       (s.subdomain = v_clean AND s.subdomain_released_at IS NULL)
       OR d.hostname = v_clean
     )
     AND t.lifecycle_status <> 'closed'
     AND (
       (t.lifecycle_status IN ('active', 'past_due', 'grace_period') AND s.is_live AND sc.publication_status = 'published')
       OR (
         (v_hash IS NOT NULL AND v_hash ~ '^[0-9a-f]{64}$' AND sc.preview_token_hash = v_hash AND sc.preview_token_expires_at > pg_catalog.now())
         OR ((SELECT auth.uid()) IS NOT NULL AND private.is_tenant_member(s.tenant_id))
       )
     )
   ORDER BY (d.hostname = v_clean) DESC
   LIMIT 1;

  IF v_tenant_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    c.slug,
    c.name,
    c.description,
    c.image_path,
    parent.slug AS parent_slug,
    (
      SELECT pg_catalog.count(*)
        FROM public.products p
       WHERE p.tenant_id = v_tenant_id
         AND p.category_id = c.id
         AND p.status = 'published'
         AND p.is_visible = true
    ) AS product_count
  FROM public.categories c
  LEFT JOIN public.categories parent ON parent.id = c.parent_id AND parent.tenant_id = c.tenant_id
  WHERE c.tenant_id = v_tenant_id
    AND c.is_visible = true
  ORDER BY c.sort_order ASC, c.name ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_storefront_categories(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_storefront_categories(TEXT, TEXT) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_public_storefront_products(
  p_key TEXT,
  p_category_slug TEXT DEFAULT NULL,
  p_search TEXT DEFAULT NULL,
  p_preview_token_hash TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 48
)
RETURNS TABLE (
  slug TEXT,
  name TEXT,
  short_description TEXT,
  product_type TEXT,
  brand TEXT,
  category_slug TEXT,
  category_name TEXT,
  price_minor BIGINT,
  sale_price_minor BIGINT,
  currency CHAR(3),
  is_featured BOOLEAN,
  has_variants BOOLEAN,
  primary_image_path TEXT,
  stock_status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clean TEXT := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_key, '')));
  v_cat TEXT := NULLIF(pg_catalog.lower(pg_catalog.btrim(COALESCE(p_category_slug, ''))), '');
  v_search TEXT := NULLIF(pg_catalog.lower(pg_catalog.btrim(COALESCE(p_search, ''))), '');
  v_hash TEXT := NULLIF(pg_catalog.lower(pg_catalog.btrim(COALESCE(p_preview_token_hash, ''))), '');
  v_limit INTEGER := GREATEST(1, LEAST(COALESCE(p_limit, 48), 100));
  v_tenant_id UUID;
BEGIN
  SELECT s.tenant_id
    INTO v_tenant_id
    FROM public.stores s
    JOIN public.tenants t ON t.id = s.tenant_id
    LEFT JOIN public.storefront_configs sc ON sc.store_id = s.id
    LEFT JOIN public.domains d ON d.store_id = s.id AND d.hostname = v_clean AND d.status = 'active'
   WHERE (
       (s.subdomain = v_clean AND s.subdomain_released_at IS NULL)
       OR d.hostname = v_clean
     )
     AND t.lifecycle_status <> 'closed'
     AND (
       (t.lifecycle_status IN ('active', 'past_due', 'grace_period') AND s.is_live AND sc.publication_status = 'published')
       OR (
         (v_hash IS NOT NULL AND v_hash ~ '^[0-9a-f]{64}$' AND sc.preview_token_hash = v_hash AND sc.preview_token_expires_at > pg_catalog.now())
         OR ((SELECT auth.uid()) IS NOT NULL AND private.is_tenant_member(s.tenant_id))
       )
     )
   ORDER BY (d.hostname = v_clean) DESC
   LIMIT 1;

  IF v_tenant_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    p.slug,
    p.name,
    p.short_description,
    p.product_type,
    p.brand,
    c.slug AS category_slug,
    c.name AS category_name,
    p.price_minor,
    p.sale_price_minor,
    p.currency,
    p.is_featured,
    p.has_variants,
    (
      SELECT pi.storage_path
        FROM public.product_images pi
       WHERE pi.product_id = p.id
         AND pi.tenant_id = v_tenant_id
       ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.created_at ASC
       LIMIT 1
    ) AS primary_image_path,
    CASE
      WHEN p.product_type = 'digital' THEN 'in_stock'
      WHEN COALESCE((SELECT SUM(ii.quantity_available) FROM public.inventory_items ii WHERE ii.product_id = p.id AND ii.tenant_id = v_tenant_id), 0) <= 0 THEN 'out_of_stock'
      WHEN COALESCE((SELECT SUM(ii.quantity_available) FROM public.inventory_items ii WHERE ii.product_id = p.id AND ii.tenant_id = v_tenant_id), 0)
           <= COALESCE((SELECT MAX(ii.low_stock_threshold) FROM public.inventory_items ii WHERE ii.product_id = p.id AND ii.tenant_id = v_tenant_id), 5) THEN 'low_stock'
      ELSE 'in_stock'
    END AS stock_status
  FROM public.products p
  LEFT JOIN public.categories c ON c.id = p.category_id AND c.tenant_id = v_tenant_id
  WHERE p.tenant_id = v_tenant_id
    AND p.status = 'published'
    AND p.is_visible = true
    AND (v_cat IS NULL OR c.slug = v_cat)
    AND (
      v_search IS NULL
      OR pg_catalog.lower(p.name) LIKE '%' || v_search || '%'
      OR pg_catalog.lower(COALESCE(p.short_description, '')) LIKE '%' || v_search || '%'
      OR pg_catalog.lower(COALESCE(p.brand, '')) LIKE '%' || v_search || '%'
    )
  ORDER BY p.is_featured DESC, p.created_at DESC
  LIMIT v_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_storefront_products(TEXT, TEXT, TEXT, TEXT, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_storefront_products(TEXT, TEXT, TEXT, TEXT, INTEGER) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_public_storefront_product_detail(
  p_key TEXT,
  p_slug TEXT,
  p_preview_token_hash TEXT DEFAULT NULL
)
RETURNS TABLE (
  slug TEXT,
  name TEXT,
  short_description TEXT,
  description TEXT,
  product_type TEXT,
  brand TEXT,
  sku TEXT,
  category_slug TEXT,
  category_name TEXT,
  price_minor BIGINT,
  sale_price_minor BIGINT,
  currency CHAR(3),
  weight_grams INTEGER,
  seo_title TEXT,
  seo_description TEXT,
  images JSONB,
  variants JSONB,
  stock_status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clean TEXT := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_key, '')));
  v_slug TEXT := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_slug, '')));
  v_hash TEXT := NULLIF(pg_catalog.lower(pg_catalog.btrim(COALESCE(p_preview_token_hash, ''))), '');
  v_tenant_id UUID;
BEGIN
  SELECT s.tenant_id
    INTO v_tenant_id
    FROM public.stores s
    JOIN public.tenants t ON t.id = s.tenant_id
    LEFT JOIN public.storefront_configs sc ON sc.store_id = s.id
    LEFT JOIN public.domains d ON d.store_id = s.id AND d.hostname = v_clean AND d.status = 'active'
   WHERE (
       (s.subdomain = v_clean AND s.subdomain_released_at IS NULL)
       OR d.hostname = v_clean
     )
     AND t.lifecycle_status <> 'closed'
     AND (
       (t.lifecycle_status IN ('active', 'past_due', 'grace_period') AND s.is_live AND sc.publication_status = 'published')
       OR (
         (v_hash IS NOT NULL AND v_hash ~ '^[0-9a-f]{64}$' AND sc.preview_token_hash = v_hash AND sc.preview_token_expires_at > pg_catalog.now())
         OR ((SELECT auth.uid()) IS NOT NULL AND private.is_tenant_member(s.tenant_id))
       )
     )
   ORDER BY (d.hostname = v_clean) DESC
   LIMIT 1;

  IF v_tenant_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    p.slug,
    p.name,
    p.short_description,
    p.description,
    p.product_type,
    p.brand,
    p.sku,
    c.slug,
    c.name,
    p.price_minor,
    p.sale_price_minor,
    p.currency,
    p.weight_grams,
    p.seo_title,
    p.seo_description,
    COALESCE(
      (
        SELECT pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'storage_path', pi.storage_path,
            'alt_text', pi.alt_text,
            'is_primary', pi.is_primary
          ) ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.created_at ASC
        )
        FROM public.product_images pi
        WHERE pi.product_id = p.id AND pi.tenant_id = v_tenant_id
      ),
      '[]'::jsonb
    ) AS images,
    COALESCE(
      (
        SELECT pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'title', pv.title,
            'sku', pv.sku,
            'option_values', pv.option_values,
            'price_minor', COALESCE(pv.price_minor, p.price_minor),
            'sale_price_minor', pv.sale_price_minor,
            'image_path', vimg.storage_path
          ) ORDER BY pv.sort_order ASC, pv.created_at ASC
        )
        FROM public.product_variants pv
        LEFT JOIN public.product_images vimg ON vimg.id = pv.image_id AND vimg.tenant_id = v_tenant_id
        WHERE pv.product_id = p.id AND pv.tenant_id = v_tenant_id AND pv.is_active = true
      ),
      '[]'::jsonb
    ) AS variants,
    CASE
      WHEN p.product_type = 'digital' THEN 'in_stock'
      WHEN COALESCE((SELECT SUM(ii.quantity_available) FROM public.inventory_items ii WHERE ii.product_id = p.id AND ii.tenant_id = v_tenant_id), 0) <= 0 THEN 'out_of_stock'
      WHEN COALESCE((SELECT SUM(ii.quantity_available) FROM public.inventory_items ii WHERE ii.product_id = p.id AND ii.tenant_id = v_tenant_id), 0)
           <= COALESCE((SELECT MAX(ii.low_stock_threshold) FROM public.inventory_items ii WHERE ii.product_id = p.id AND ii.tenant_id = v_tenant_id), 5) THEN 'low_stock'
      ELSE 'in_stock'
    END AS stock_status
  FROM public.products p
  LEFT JOIN public.categories c ON c.id = p.category_id AND c.tenant_id = v_tenant_id
  WHERE p.tenant_id = v_tenant_id
    AND p.slug = v_slug
    AND p.status = 'published'
    AND p.is_visible = true
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_storefront_product_detail(TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_storefront_product_detail(TEXT, TEXT, TEXT) TO anon, authenticated, service_role;

-- 11. Extend allowlisted merchant audit event logger for storefront & catalog events
CREATE OR REPLACE FUNCTION public.record_tenant_audit_event(
  p_tenant_id UUID,
  p_action TEXT,
  p_resource_type TEXT,
  p_resource_id TEXT,
  p_after_json JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF NOT private.is_tenant_member(p_tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]) THEN
    RAISE EXCEPTION 'Not authorized to record events for this business.'
      USING ERRCODE = '42501';
  END IF;

  IF p_action NOT IN (
    'tenant.settings_updated',
    'tenant.logo_updated',
    'tenant.logo_removed',
    'store.settings_updated',
    'storefront.draft_updated',
    'storefront.published',
    'storefront.unpublished',
    'product.created',
    'product.updated',
    'product.archived',
    'product.deleted',
    'product.duplicated',
    'category.created',
    'category.updated',
    'category.deleted',
    'digital_asset.uploaded',
    'digital_asset.deleted'
  ) THEN
    RAISE EXCEPTION 'Audit action is not allowlisted.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    after_json
  ) VALUES (
    p_tenant_id,
    'merchant_user',
    v_user_id,
    p_action,
    p_resource_type,
    p_resource_id,
    COALESCE(p_after_json, '{}'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_tenant_audit_event(UUID, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_tenant_audit_event(UUID, TEXT, TEXT, TEXT, JSONB) TO authenticated;

-- ===== 20261230000008_phase6_commerce_orders_paystack.sql =====
-- ==============================================================================
-- Bizstorerify Migration 0008: Phase 6 — Cart, Checkout, Orders, Paystack,
-- Shipping, Taxes, Discounts, Digital Entitlements & Webhook Idempotency
-- ==============================================================================

-- 1. Commerce Enums
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_payment_status') THEN
    CREATE TYPE public.order_payment_status AS ENUM (
      'pending', 'processing', 'paid', 'failed', 'refunded', 'partially_refunded', 'disputed'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_fulfilment_status') THEN
    CREATE TYPE public.order_fulfilment_status AS ENUM (
      'unfulfilled', 'processing', 'ready_for_collection', 'shipped', 'delivered', 'cancelled', 'returned'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'shipping_method_type') THEN
    CREATE TYPE public.shipping_method_type AS ENUM ('flat_rate', 'free', 'pickup');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'discount_type') THEN
    CREATE TYPE public.discount_type AS ENUM ('percentage', 'fixed');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'merchant_payment_mode') THEN
    CREATE TYPE public.merchant_payment_mode AS ENUM ('unconfigured', 'merchant_paystack', 'paystack_subaccount');
  END IF;
END $$;

-- 2. Merchant Store Payment Settings (STRICTLY separated from platform billing!)
-- Secrets (if merchant_paystack is used) are AES-256-GCM envelope-encrypted server-side.
CREATE TABLE IF NOT EXISTS public.merchant_payment_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'paystack' CHECK (provider IN ('paystack')),
  mode public.merchant_payment_mode NOT NULL DEFAULT 'unconfigured',
  public_key TEXT,
  encrypted_secret_key TEXT,
  encryption_key_version TEXT,
  subaccount_code TEXT,
  platform_fee_bps INTEGER NOT NULL DEFAULT 0 CHECK (platform_fee_bps >= 0 AND platform_fee_bps <= 5000),
  fee_bearer TEXT NOT NULL DEFAULT 'subaccount' CHECK (fee_bearer IN ('account', 'subaccount')),
  is_test_mode BOOLEAN NOT NULL DEFAULT true,
  is_enabled BOOLEAN NOT NULL DEFAULT false,
  verified_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, provider)
);

-- 3. Tax Settings (Merchant-configured; no claim of automatic legal compliance)
CREATE TABLE IF NOT EXISTS public.tax_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
  is_enabled BOOLEAN NOT NULL DEFAULT false,
  tax_label TEXT NOT NULL DEFAULT 'VAT',
  rate_bps INTEGER NOT NULL DEFAULT 0 CHECK (rate_bps >= 0 AND rate_bps <= 5000),
  prices_include_tax BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Shipping Methods (Flat rate, free, local pickup)
CREATE TABLE IF NOT EXISTS public.shipping_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  method_type public.shipping_method_type NOT NULL DEFAULT 'flat_rate',
  zone_country_codes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  amount_minor BIGINT NOT NULL DEFAULT 0 CHECK (amount_minor >= 0),
  currency TEXT NOT NULL DEFAULT 'NGN',
  min_order_minor BIGINT NOT NULL DEFAULT 0 CHECK (min_order_minor >= 0),
  estimated_delivery TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);

-- 5. Discount Codes
CREATE TABLE IF NOT EXISTS public.discount_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  discount_type public.discount_type NOT NULL,
  value_amount BIGINT NOT NULL CHECK (value_amount > 0),
  currency TEXT NOT NULL DEFAULT 'NGN',
  min_purchase_minor BIGINT NOT NULL DEFAULT 0 CHECK (min_purchase_minor >= 0),
  max_uses INTEGER CHECK (max_uses IS NULL OR max_uses > 0),
  used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  starts_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

-- 6. Customers (Tenant-scoped customer directory)
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  auth_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  email TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  phone TEXT,
  default_address_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, email),
  UNIQUE (tenant_id, id)
);

-- 7. Shopping Carts (Strictly single-tenant scoped!)
CREATE TABLE IF NOT EXISTS public.carts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  session_token_hash TEXT,
  auth_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  currency TEXT NOT NULL DEFAULT 'NGN',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '14 days'),
  UNIQUE (tenant_id, id),
  CHECK (session_token_hash IS NOT NULL OR auth_user_id IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_carts_tenant_session
  ON public.carts (tenant_id, session_token_hash)
  WHERE session_token_hash IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_carts_tenant_user
  ON public.carts (tenant_id, auth_user_id)
  WHERE auth_user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  cart_id UUID NOT NULL,
  product_id UUID NOT NULL,
  variant_id UUID,
  quantity INTEGER NOT NULL CHECK (quantity > 0 AND quantity <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, cart_id) REFERENCES public.carts(tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, product_id) REFERENCES public.products(tenant_id, id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cart_items_unique
  ON public.cart_items (cart_id, product_id, COALESCE(variant_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- 8. Orders
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  customer_id UUID,
  auth_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  order_number TEXT NOT NULL,
  lookup_token_hash TEXT NOT NULL,
  idempotency_key TEXT,
  customer_email TEXT NOT NULL,
  customer_first_name TEXT NOT NULL,
  customer_last_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  shipping_address_json JSONB NOT NULL,
  billing_address_json JSONB,
  delivery_instructions TEXT,
  shipping_method_id UUID,
  shipping_method_name TEXT NOT NULL,
  discount_code TEXT,
  currency TEXT NOT NULL,
  subtotal_minor BIGINT NOT NULL CHECK (subtotal_minor >= 0),
  discount_minor BIGINT NOT NULL DEFAULT 0 CHECK (discount_minor >= 0),
  shipping_minor BIGINT NOT NULL DEFAULT 0 CHECK (shipping_minor >= 0),
  tax_minor BIGINT NOT NULL DEFAULT 0 CHECK (tax_minor >= 0),
  total_minor BIGINT NOT NULL CHECK (total_minor >= 0),
  refunded_minor BIGINT NOT NULL DEFAULT 0 CHECK (refunded_minor >= 0),
  payment_status public.order_payment_status NOT NULL DEFAULT 'pending',
  fulfilment_status public.order_fulfilment_status NOT NULL DEFAULT 'unfulfilled',
  tracking_carrier TEXT,
  tracking_number TEXT,
  tracking_url TEXT,
  internal_notes TEXT,
  reservation_expires_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, order_number),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, customer_id) REFERENCES public.customers(tenant_id, id) ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_tenant_idempotency
  ON public.orders (tenant_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_tenant_created ON public.orders (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_tenant_payment ON public.orders (tenant_id, payment_status);
CREATE INDEX IF NOT EXISTS idx_orders_tenant_fulfilment ON public.orders (tenant_id, fulfilment_status);

-- 9. Order Items (Immutable historical snapshot!)
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id UUID NOT NULL,
  product_id UUID,
  variant_id UUID,
  product_type TEXT NOT NULL CHECK (product_type IN ('physical', 'digital')),
  product_name_snapshot TEXT NOT NULL,
  variant_title_snapshot TEXT,
  sku_snapshot TEXT,
  image_path_snapshot TEXT,
  unit_price_minor BIGINT NOT NULL CHECK (unit_price_minor >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  line_total_minor BIGINT NOT NULL CHECK (line_total_minor >= 0),
  digital_download_limit INTEGER,
  digital_expiry_days INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, order_id) REFERENCES public.orders(tenant_id, id) ON DELETE CASCADE
);

-- 10. Order Timeline Events (Append-only)
CREATE TABLE IF NOT EXISTS public.order_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id UUID NOT NULL,
  event_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  actor_type TEXT NOT NULL DEFAULT 'system',
  actor_id UUID,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, order_id) REFERENCES public.orders(tenant_id, id) ON DELETE CASCADE
);

-- 11. Payments History (NEVER stores PAN/CVV/PIN)
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id UUID NOT NULL,
  provider TEXT NOT NULL DEFAULT 'paystack',
  provider_reference TEXT NOT NULL UNIQUE,
  provider_transaction_id TEXT,
  access_code TEXT,
  payment_mode public.merchant_payment_mode NOT NULL DEFAULT 'merchant_paystack',
  amount_minor BIGINT NOT NULL CHECK (amount_minor >= 0),
  fees_minor BIGINT,
  refunded_minor BIGINT NOT NULL DEFAULT 0 CHECK (refunded_minor >= 0),
  currency TEXT NOT NULL,
  status public.order_payment_status NOT NULL DEFAULT 'pending',
  channel TEXT,
  gateway_summary TEXT,
  paid_at TIMESTAMPTZ,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, order_id) REFERENCES public.orders(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.payment_refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id UUID NOT NULL,
  payment_id UUID NOT NULL,
  provider_refund_ref TEXT NOT NULL UNIQUE,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processed', 'failed')),
  initiated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, order_id) REFERENCES public.orders(tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, payment_id) REFERENCES public.payments(tenant_id, id) ON DELETE CASCADE
);

-- 12. Payment Webhook Event Deduplication (Idempotency)
CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL,
  dedupe_key TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  reference TEXT,
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
  signature_valid BOOLEAN NOT NULL DEFAULT false,
  processing_status TEXT NOT NULL DEFAULT 'received' CHECK (processing_status IN ('received', 'processed', 'ignored', 'failed')),
  error_summary TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ
);

-- 13. Digital Download Entitlements (Granted ONLY after verified payment)
CREATE TABLE IF NOT EXISTS public.digital_entitlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id UUID NOT NULL,
  order_item_id UUID NOT NULL REFERENCES public.order_items(id) ON DELETE CASCADE,
  product_id UUID NOT NULL,
  digital_asset_id UUID NOT NULL REFERENCES public.digital_assets(id) ON DELETE CASCADE,
  access_token_hash TEXT NOT NULL UNIQUE,
  download_count INTEGER NOT NULL DEFAULT 0 CHECK (download_count >= 0),
  download_limit INTEGER,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, order_id) REFERENCES public.orders(tenant_id, id) ON DELETE CASCADE
);

-- 14. Inventory Reservations (Tracks exact active holds per order)
CREATE TABLE IF NOT EXISTS public.inventory_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id UUID NOT NULL,
  inventory_item_id UUID NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  status TEXT NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'committed', 'released')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, order_id) REFERENCES public.orders(tenant_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_inv_res_order ON public.inventory_reservations (order_id, status);
CREATE INDEX IF NOT EXISTS idx_inv_res_expiry ON public.inventory_reservations (expires_at) WHERE status = 'reserved';

-- ==============================================================================
-- Enable + Force Row Level Security on every Phase 6 table
-- ==============================================================================
ALTER TABLE public.merchant_payment_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.merchant_payment_settings FORCE ROW LEVEL SECURITY;
ALTER TABLE public.tax_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_settings FORCE ROW LEVEL SECURITY;
ALTER TABLE public.shipping_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipping_methods FORCE ROW LEVEL SECURITY;
ALTER TABLE public.discount_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.discount_codes FORCE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers FORCE ROW LEVEL SECURITY;
ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carts FORCE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items FORCE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders FORCE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items FORCE ROW LEVEL SECURITY;
ALTER TABLE public.order_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.payment_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_refunds FORCE ROW LEVEL SECURITY;
ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_webhook_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.digital_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.digital_entitlements FORCE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_reservations FORCE ROW LEVEL SECURITY;

-- Tenant-member read/write RLS policies (using private.is_tenant_member from migration 0003)
CREATE POLICY payment_settings_owner_admin_select ON public.merchant_payment_settings
  FOR SELECT TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner','admin']::public.tenant_role[]));

CREATE POLICY payment_settings_owner_admin_write ON public.merchant_payment_settings
  FOR ALL TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner','admin']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner','admin']::public.tenant_role[]));

CREATE POLICY tax_settings_member_select ON public.tax_settings
  FOR SELECT TO authenticated USING (private.is_tenant_member(tenant_id));
CREATE POLICY tax_settings_owner_admin_write ON public.tax_settings
  FOR ALL TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner','admin']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner','admin']::public.tenant_role[]));

CREATE POLICY shipping_methods_member_select ON public.shipping_methods
  FOR SELECT TO authenticated USING (private.is_tenant_member(tenant_id));
CREATE POLICY shipping_methods_manage_write ON public.shipping_methods
  FOR ALL TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner','admin','manager']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner','admin','manager']::public.tenant_role[]));

CREATE POLICY discount_codes_member_select ON public.discount_codes
  FOR SELECT TO authenticated USING (private.is_tenant_member(tenant_id));
CREATE POLICY discount_codes_manage_write ON public.discount_codes
  FOR ALL TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner','admin','manager']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner','admin','manager']::public.tenant_role[]));

CREATE POLICY customers_member_select ON public.customers
  FOR SELECT TO authenticated USING (private.is_tenant_member(tenant_id));

CREATE POLICY orders_member_select ON public.orders
  FOR SELECT TO authenticated
  USING (private.is_tenant_member(tenant_id) OR auth_user_id = (SELECT auth.uid()));

CREATE POLICY order_items_member_select ON public.order_items
  FOR SELECT TO authenticated
  USING (
    private.is_tenant_member(tenant_id)
    OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.auth_user_id = (SELECT auth.uid()))
  );

CREATE POLICY order_events_member_select ON public.order_events
  FOR SELECT TO authenticated USING (private.is_tenant_member(tenant_id));

CREATE POLICY payments_member_select ON public.payments
  FOR SELECT TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner','admin','manager']::public.tenant_role[]));

CREATE POLICY refunds_member_select ON public.payment_refunds
  FOR SELECT TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner','admin','manager']::public.tenant_role[]));

CREATE POLICY digital_entitlements_select ON public.digital_entitlements
  FOR SELECT TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner','admin','manager']::public.tenant_role[])
    OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.auth_user_id = (SELECT auth.uid()))
  );

CREATE POLICY inventory_reservations_member_select ON public.inventory_reservations
  FOR SELECT TO authenticated USING (private.is_tenant_member(tenant_id));

-- Explicit immutability on order_items and order_events
REVOKE UPDATE, DELETE, TRUNCATE ON public.order_items FROM anon, authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON public.order_events FROM anon, authenticated;
-- Webhook events table is strictly service-role only (no direct anon/authenticated access)
REVOKE ALL ON public.payment_webhook_events FROM anon, authenticated;
-- Carts and Cart items are strictly mutated via server-validated routes/RPCs
REVOKE ALL ON public.carts FROM anon, authenticated;
REVOKE ALL ON public.cart_items FROM anon, authenticated;

-- ==============================================================================
-- Atomic Transaction RPCs (SECURITY DEFINER, locked search_path = '')
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.commit_verified_order_payment(
  p_order_id UUID,
  p_provider_reference TEXT,
  p_provider_transaction_id TEXT,
  p_amount_minor BIGINT,
  p_currency TEXT,
  p_fees_minor BIGINT,
  p_channel TEXT,
  p_paid_at TIMESTAMPTZ,
  p_gateway_summary TEXT
)
RETURNS TABLE (
  already_paid BOOLEAN,
  order_number TEXT,
  payment_status public.order_payment_status
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_payment public.payments%ROWTYPE;
  v_res RECORD;
  v_item RECORD;
  v_asset RECORD;
  v_inv_before INTEGER;
  v_inv_after INTEGER;
  v_member RECORD;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_payment
  FROM public.payments
  WHERE order_id = p_order_id AND provider_reference = p_provider_reference
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment reference mismatch' USING ERRCODE = '22023';
  END IF;

  -- Idempotency: duplicate callback or webhook reports success -> return cleanly without double deduction!
  IF v_order.payment_status = 'paid' OR v_payment.status = 'paid' THEN
    RETURN QUERY SELECT true, v_order.order_number, v_order.payment_status;
    RETURN;
  END IF;

  -- Strict amount & currency validation
  IF p_amount_minor <> v_order.total_minor OR upper(p_currency) <> upper(v_order.currency) THEN
    RAISE EXCEPTION 'Amount or currency mismatch on verified payment' USING ERRCODE = '22023';
  END IF;

  UPDATE public.payments
  SET
    status = 'paid',
    provider_transaction_id = COALESCE(p_provider_transaction_id, provider_transaction_id),
    fees_minor = p_fees_minor,
    channel = p_channel,
    gateway_summary = p_gateway_summary,
    paid_at = COALESCE(p_paid_at, now()),
    verified_at = now(),
    updated_at = now()
  WHERE id = v_payment.id;

  UPDATE public.orders
  SET
    payment_status = 'paid',
    paid_at = COALESCE(p_paid_at, now()),
    reservation_expires_at = NULL,
    updated_at = now()
  WHERE id = v_order.id;

  -- Commit reserved inventory atomically & write immutable stock_movements ledger
  FOR v_res IN
    SELECT * FROM public.inventory_reservations
    WHERE order_id = v_order.id AND status = 'reserved'
    FOR UPDATE
  LOOP
    SELECT quantity_available INTO v_inv_before
    FROM public.inventory_items
    WHERE id = v_res.inventory_item_id
    FOR UPDATE;

    v_inv_after := GREATEST(0, COALESCE(v_inv_before, 0) - v_res.quantity);

    UPDATE public.inventory_items
    SET
      quantity_reserved = GREATEST(0, quantity_reserved - v_res.quantity),
      quantity_available = v_inv_after,
      updated_at = now()
    WHERE id = v_res.inventory_item_id;

    UPDATE public.inventory_reservations
    SET status = 'committed', updated_at = now()
    WHERE id = v_res.id;

    INSERT INTO public.stock_movements (
      tenant_id, inventory_item_id, product_id, variant_id, location_id, movement_type,
      quantity_delta, quantity_before, quantity_after, reason
    )
    SELECT
      v_res.tenant_id,
      ii.id,
      ii.product_id,
      ii.variant_id,
      ii.location_id,
      'sale',
      -v_res.quantity,
      COALESCE(v_inv_before, 0),
      v_inv_after,
      'Verified payment for order ' || v_order.order_number
    FROM public.inventory_items ii
    WHERE ii.id = v_res.inventory_item_id;
  END LOOP;

  -- Grant digital download entitlements strictly AFTER verified payment
  FOR v_item IN
    SELECT * FROM public.order_items
    WHERE order_id = v_order.id AND product_type = 'digital' AND product_id IS NOT NULL
  LOOP
    FOR v_asset IN
      SELECT id, download_limit, expiry_days
      FROM public.digital_assets
      WHERE product_id = v_item.product_id AND tenant_id = v_order.tenant_id
    LOOP
      INSERT INTO public.digital_entitlements (
        tenant_id, order_id, order_item_id, product_id, digital_asset_id,
        access_token_hash, download_limit, expires_at
      )
      VALUES (
        v_order.tenant_id,
        v_order.id,
        v_item.id,
        v_item.product_id,
        v_asset.id,
        encode(extensions.digest(v_order.id::text || ':' || v_asset.id::text || ':' || gen_random_uuid()::text, 'sha256'), 'hex'),
        COALESCE(v_item.digital_download_limit, v_asset.download_limit),
        CASE
          WHEN COALESCE(v_item.digital_expiry_days, v_asset.expiry_days) IS NOT NULL
          THEN now() + make_interval(days => COALESCE(v_item.digital_expiry_days, v_asset.expiry_days))
          ELSE NULL
        END
      );
    END LOOP;
  END LOOP;

  INSERT INTO public.order_events (tenant_id, order_id, event_type, summary, actor_type, metadata_json)
  VALUES (
    v_order.tenant_id,
    v_order.id,
    'payment.confirmed',
    'Payment verified (' || p_provider_reference || ')',
    'system',
    jsonb_build_object('amount_minor', p_amount_minor, 'currency', p_currency, 'channel', p_channel)
  );

  -- In-app notifications for owners/admins/managers
  FOR v_member IN
    SELECT user_id FROM public.tenant_memberships
    WHERE tenant_id = v_order.tenant_id
      AND status = 'active'
      AND role IN ('owner', 'admin', 'manager')
  LOOP
    INSERT INTO public.notifications (tenant_id, recipient_user_id, event_type, title, body, action_url)
    VALUES (
      v_order.tenant_id,
      v_member.user_id,
      'order.paid',
      'New paid order ' || v_order.order_number,
      'Verified payment received from ' || v_order.customer_first_name || ' ' || v_order.customer_last_name || '.',
      '/dashboard/orders/' || v_order.id::text
    );
  END LOOP;

  INSERT INTO public.audit_logs (tenant_id, actor_type, action, resource_type, resource_id, after_json)
  VALUES (
    v_order.tenant_id,
    'system',
    'payment.confirmed',
    'order',
    v_order.id::text,
    jsonb_build_object('order_number', v_order.order_number, 'reference', p_provider_reference, 'amount_minor', p_amount_minor)
  );

  RETURN QUERY SELECT false, v_order.order_number, 'paid'::public.order_payment_status;
END $$;

REVOKE ALL ON FUNCTION public.commit_verified_order_payment(UUID, TEXT, TEXT, BIGINT, TEXT, BIGINT, TEXT, TIMESTAMPTZ, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.commit_verified_order_payment(UUID, TEXT, TEXT, BIGINT, TEXT, BIGINT, TEXT, TIMESTAMPTZ, TEXT) TO service_role;

CREATE OR REPLACE FUNCTION public.release_order_reservation(
  p_order_id UUID,
  p_reason TEXT DEFAULT 'Reservation expired or payment failed'
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_res RECORD;
  v_released INTEGER := 0;
BEGIN
  FOR v_res IN
    SELECT * FROM public.inventory_reservations
    WHERE order_id = p_order_id AND status = 'reserved'
    FOR UPDATE
  LOOP
    UPDATE public.inventory_items
    SET
      quantity_reserved = GREATEST(0, quantity_reserved - v_res.quantity),
      updated_at = now()
    WHERE id = v_res.inventory_item_id;

    UPDATE public.inventory_reservations
    SET status = 'released', updated_at = now()
    WHERE id = v_res.id;

    v_released := v_released + 1;
  END LOOP;

  IF v_released > 0 THEN
    INSERT INTO public.order_events (tenant_id, order_id, event_type, summary, actor_type)
    SELECT tenant_id, id, 'inventory.released', p_reason, 'system'
    FROM public.orders WHERE id = p_order_id;
  END IF;

  RETURN v_released;
END $$;

REVOKE ALL ON FUNCTION public.release_order_reservation(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_order_reservation(UUID, TEXT) TO service_role;

CREATE OR REPLACE FUNCTION public.release_expired_order_reservations()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order RECORD;
  v_count INTEGER := 0;
BEGIN
  FOR v_order IN
    SELECT id FROM public.orders
    WHERE payment_status IN ('pending', 'processing')
      AND reservation_expires_at IS NOT NULL
      AND reservation_expires_at < now()
    FOR UPDATE SKIP LOCKED
  LOOP
    PERFORM public.release_order_reservation(v_order.id, 'Checkout reservation expired');
    UPDATE public.orders
    SET payment_status = 'failed', fulfilment_status = 'cancelled', updated_at = now()
    WHERE id = v_order.id;
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END $$;

REVOKE ALL ON FUNCTION public.release_expired_order_reservations() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_expired_order_reservations() TO service_role;

CREATE OR REPLACE FUNCTION public.reserve_inventory_for_order(
  p_tenant_id UUID,
  p_order_id UUID,
  p_product_id UUID,
  p_variant_id UUID,
  p_quantity INTEGER,
  p_expires_at TIMESTAMPTZ
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_inv RECORD;
  v_free INTEGER;
BEGIN
  SELECT ii.id, ii.quantity_available, ii.quantity_reserved, p.allow_negative_stock, p.product_type
  INTO v_inv
  FROM public.inventory_items ii
  JOIN public.products p ON p.id = ii.product_id AND p.tenant_id = ii.tenant_id
  WHERE ii.tenant_id = p_tenant_id
    AND ii.product_id = p_product_id
    AND (
      (p_variant_id IS NULL AND ii.variant_id IS NULL)
      OR ii.variant_id = p_variant_id
    )
  ORDER BY ii.updated_at ASC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    -- Digital products do not need physical stock reservation
    IF EXISTS (
      SELECT 1 FROM public.products
      WHERE id = p_product_id AND tenant_id = p_tenant_id AND product_type = 'digital'
    ) THEN
      RETURN true;
    END IF;
    RETURN false;
  END IF;

  IF v_inv.product_type = 'digital' THEN
    RETURN true;
  END IF;

  v_free := COALESCE(v_inv.quantity_available, 0) - COALESCE(v_inv.quantity_reserved, 0);
  IF v_free < p_quantity AND NOT v_inv.allow_negative_stock THEN
    RETURN false;
  END IF;

  UPDATE public.inventory_items
  SET quantity_reserved = quantity_reserved + p_quantity, updated_at = now()
  WHERE id = v_inv.id;

  INSERT INTO public.inventory_reservations (
    tenant_id, order_id, inventory_item_id, quantity, status, expires_at
  )
  VALUES (
    p_tenant_id, p_order_id, v_inv.id, p_quantity, 'reserved', p_expires_at
  );

  RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.reserve_inventory_for_order(UUID, UUID, UUID, UUID, INTEGER, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_inventory_for_order(UUID, UUID, UUID, UUID, INTEGER, TIMESTAMPTZ) TO service_role;

CREATE OR REPLACE FUNCTION public.get_guest_order_by_lookup(
  p_order_number TEXT,
  p_lookup_token_hash TEXT
)
RETURNS TABLE (
  order_number TEXT,
  currency TEXT,
  subtotal_minor BIGINT,
  discount_minor BIGINT,
  shipping_minor BIGINT,
  tax_minor BIGINT,
  total_minor BIGINT,
  payment_status public.order_payment_status,
  fulfilment_status public.order_fulfilment_status,
  shipping_method_name TEXT,
  shipping_address_json JSONB,
  tracking_carrier TEXT,
  tracking_number TEXT,
  tracking_url TEXT,
  customer_first_name TEXT,
  created_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  items JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN QUERY
  SELECT
    o.order_number,
    o.currency,
    o.subtotal_minor,
    o.discount_minor,
    o.shipping_minor,
    o.tax_minor,
    o.total_minor,
    o.payment_status,
    o.fulfilment_status,
    o.shipping_method_name,
    o.shipping_address_json,
    o.tracking_carrier,
    o.tracking_number,
    o.tracking_url,
    o.customer_first_name,
    o.created_at,
    o.paid_at,
    COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'product_name', oi.product_name_snapshot,
        'variant_title', oi.variant_title_snapshot,
        'product_type', oi.product_type,
        'image_path', oi.image_path_snapshot,
        'unit_price_minor', oi.unit_price_minor::text,
        'quantity', oi.quantity,
        'line_total_minor', oi.line_total_minor::text
      ))
      FROM public.order_items oi
      WHERE oi.order_id = o.id
    ), '[]'::jsonb)
  FROM public.orders o
  WHERE upper(o.order_number) = upper(p_order_number)
    AND o.lookup_token_hash = p_lookup_token_hash
  LIMIT 1;
END $$;

GRANT EXECUTE ON FUNCTION public.get_guest_order_by_lookup(TEXT, TEXT) TO anon, authenticated, service_role;

-- Update Phase 6 event allowlist in record_tenant_audit_event
CREATE OR REPLACE FUNCTION public.record_tenant_audit_event(
  p_tenant_id UUID,
  p_action TEXT,
  p_resource_type TEXT,
  p_resource_id TEXT DEFAULT NULL,
  p_after_json JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  IF NOT private.is_tenant_member(p_tenant_id) THEN
    RAISE EXCEPTION 'Not authorized for this tenant' USING ERRCODE = '42501';
  END IF;

  IF p_action NOT IN (
    'business.updated',
    'store.updated',
    'storefront.draft_updated',
    'storefront.published',
    'storefront.unpublished',
    'category.created',
    'category.updated',
    'category.deleted',
    'product.created',
    'product.updated',
    'product.archived',
    'product.duplicated',
    'product.deleted',
    'inventory.adjusted',
    'digital_asset.uploaded',
    'digital_asset.deleted',
    'order.created',
    'order.updated',
    'order.cancelled',
    'order.fulfilled',
    'payment.settings_updated',
    'payment.refund_initiated',
    'shipping.method_saved',
    'discount.saved',
    'tax.settings_updated'
  ) THEN
    RAISE EXCEPTION 'Unsupported audit action' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.audit_logs (
    tenant_id, actor_type, actor_id, action, resource_type, resource_id, after_json
  )
  VALUES (
    p_tenant_id, 'merchant_user', auth.uid(), p_action, p_resource_type, p_resource_id, COALESCE(p_after_json, '{}'::jsonb)
  );
END $$;
