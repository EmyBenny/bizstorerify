-- ===== 20261230000009_phase7_custom_domains.sql =====
-- ==============================================================================
-- Bizstorerify Migration 0009: Phase 7 Custom Domains, DNS Verification & Email Safety
-- Extends existing public.domains table — does NOT duplicate tables.
-- Preserves and strengthens all Phase 1-6 RLS policies.
-- ==============================================================================

-- 1. Extend existing public.domain_status enum safely with Phase 7 lifecycle states.
-- NOTE: New enum values are NOT referenced inside DML/defaults in this migration
-- transaction so PostgreSQL runs cleanly in both CLI and SQL Editor transactions.
ALTER TYPE public.domain_status ADD VALUE IF NOT EXISTS 'verifying';
ALTER TYPE public.domain_status ADD VALUE IF NOT EXISTS 'failed';
ALTER TYPE public.domain_status ADD VALUE IF NOT EXISTS 'disconnected';

-- 2. Additive columns on existing public.domains table
ALTER TABLE public.domains
  ADD COLUMN IF NOT EXISTS is_root_domain BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS verification_txt_host TEXT,
  ADD COLUMN IF NOT EXISTS dns_records_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS email_dns_snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS email_provider_detected TEXT,
  ADD COLUMN IF NOT EXISTS verification_attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ssl_checked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS disconnected_at TIMESTAMPTZ;

-- Defensive constraints on new columns
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
     WHERE conname = 'chk_domains_verification_attempts_nonneg'
       AND conrelid = 'public.domains'::regclass
  ) THEN
    ALTER TABLE public.domains
      ADD CONSTRAINT chk_domains_verification_attempts_nonneg
      CHECK (verification_attempts >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
     WHERE conname = 'chk_domains_email_provider'
       AND conrelid = 'public.domains'::regclass
  ) THEN
    ALTER TABLE public.domains
      ADD CONSTRAINT chk_domains_email_provider
      CHECK (
        email_provider_detected IS NULL
        OR email_provider_detected IN (
          'google_workspace',
          'microsoft_365',
          'zoho_mail',
          'custom_mx',
          'none'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
     WHERE conname = 'chk_domains_dns_records_array'
       AND conrelid = 'public.domains'::regclass
  ) THEN
    ALTER TABLE public.domains
      ADD CONSTRAINT chk_domains_dns_records_array
      CHECK (pg_catalog.jsonb_typeof(dns_records_json) = 'array');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
     WHERE conname = 'chk_domains_email_snapshot_object'
       AND conrelid = 'public.domains'::regclass
  ) THEN
    ALTER TABLE public.domains
      ADD CONSTRAINT chk_domains_email_snapshot_object
      CHECK (pg_catalog.jsonb_typeof(email_dns_snapshot_json) = 'object');
  END IF;
END;
$$;

-- Indexes for fast domain routing lookups and verification token uniqueness
CREATE UNIQUE INDEX IF NOT EXISTS idx_domains_verification_token_unique
  ON public.domains (verification_token)
  WHERE verification_token IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_domains_active_hostname_lookup
  ON public.domains (hostname)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_domains_tenant_created
  ON public.domains (tenant_id, created_at DESC);

-- 3. Immutable guard on public.domains privileged columns for direct authenticated writes.
-- Prevents authenticated clients from forging verification, primary status, SSL, or provider refs.
CREATE OR REPLACE FUNCTION private.guard_domains_protected_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.role()) = 'authenticated'
     AND NOT private.is_platform_admin(ARRAY['super_admin', 'ops']::public.platform_admin_role[])
  THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.store_id IS DISTINCT FROM OLD.store_id
       OR NEW.hostname IS DISTINCT FROM OLD.hostname
       OR NEW.type IS DISTINCT FROM OLD.type
    THEN
      RAISE EXCEPTION 'Domain identity columns cannot be modified directly.'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status
       OR NEW.ssl_status IS DISTINCT FROM OLD.ssl_status
       OR NEW.is_primary IS DISTINCT FROM OLD.is_primary
       OR NEW.verified_at IS DISTINCT FROM OLD.verified_at
       OR NEW.verification_token IS DISTINCT FROM OLD.verification_token
       OR NEW.hosting_provider IS DISTINCT FROM OLD.hosting_provider
       OR NEW.hosting_provider_ref IS DISTINCT FROM OLD.hosting_provider_ref
       OR NEW.registrar_provider IS DISTINCT FROM OLD.registrar_provider
       OR NEW.registrar_ref IS DISTINCT FROM OLD.registrar_ref
    THEN
      RAISE EXCEPTION 'Protected domain verification columns must be updated via server verification workflows.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_domains_guard_protected_columns ON public.domains;
CREATE TRIGGER trg_domains_guard_protected_columns
  BEFORE UPDATE ON public.domains
  FOR EACH ROW EXECUTE FUNCTION private.guard_domains_protected_columns();

-- Keep existing domains_insert_owner_or_admin and domains_delete_owner_or_admin intact.
-- Ensure direct authenticated UPDATE is NOT permitted (all status changes go via verified server logic/RPC).
DROP POLICY IF EXISTS domains_update_owner_or_admin ON public.domains;

-- 4. Append-only domain verification attempt history table
CREATE TABLE public.domain_verification_attempts (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL,
  domain_id UUID NOT NULL,
  requested_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  check_type TEXT NOT NULL
    CHECK (check_type IN ('dns_ownership', 'dns_routing', 'vercel_status', 'email_safety')),
  result TEXT NOT NULL
    CHECK (result IN ('verified', 'pending', 'failed', 'error')),
  details_json JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (pg_catalog.jsonb_typeof(details_json) = 'object'),
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  FOREIGN KEY (tenant_id, domain_id)
    REFERENCES public.domains (tenant_id, id)
    ON DELETE CASCADE
);

CREATE INDEX idx_domain_verification_attempts_domain_created
  ON public.domain_verification_attempts (domain_id, created_at DESC);

CREATE INDEX idx_domain_verification_attempts_tenant_created
  ON public.domain_verification_attempts (tenant_id, created_at DESC);

ALTER TABLE public.domain_verification_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.domain_verification_attempts FORCE ROW LEVEL SECURITY;

-- Append-only protection matching audit_logs
REVOKE UPDATE, DELETE, TRUNCATE ON public.domain_verification_attempts FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.prevent_domain_attempt_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'domain_verification_attempts is append-only and cannot be modified or deleted.';
END;
$$;

DROP TRIGGER IF EXISTS trg_domain_verification_attempts_immutable ON public.domain_verification_attempts;
CREATE TRIGGER trg_domain_verification_attempts_immutable
  BEFORE UPDATE OR DELETE ON public.domain_verification_attempts
  FOR EACH ROW EXECUTE FUNCTION private.prevent_domain_attempt_mutation();

-- RLS: owner/admin can read their own tenant's verification attempts; platform admins can read all.
-- Direct authenticated inserts are denied; writes happen exclusively via service_role on the server.
CREATE POLICY domain_verification_attempts_select
  ON public.domain_verification_attempts FOR SELECT
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
    OR private.is_platform_admin()
  );

-- 5. Atomic RPC: set primary domain for a store (owner/admin only, verified/active domains only)
CREATE OR REPLACE FUNCTION public.set_primary_store_domain(p_domain_id UUID)
RETURNS TABLE (
  domain_id UUID,
  hostname TEXT,
  is_primary BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_target public.domains%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_target
    FROM public.domains
   WHERE id = p_domain_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Domain not found.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT private.is_tenant_member(v_target.tenant_id, ARRAY['owner', 'admin']::public.tenant_role[]) THEN
    RAISE EXCEPTION 'Only business owners and admins can change the primary domain.'
      USING ERRCODE = '42501';
  END IF;

  IF v_target.status <> 'active' THEN
    RAISE EXCEPTION 'Only verified, connected domains can be set as the primary domain.'
      USING ERRCODE = '22023';
  END IF;

  -- Serialize primary switches per store to preserve unique partial index cleanly
  PERFORM 1 FROM public.stores WHERE id = v_target.store_id FOR UPDATE;

  UPDATE public.domains
     SET is_primary = false
   WHERE store_id = v_target.store_id
     AND id <> v_target.id
     AND is_primary = true;

  UPDATE public.domains
     SET is_primary = true
   WHERE id = v_target.id;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_type,
    actor_id,
    action,
    resource_type,
    resource_id,
    after_json
  ) VALUES (
    v_target.tenant_id,
    'merchant_user',
    v_user_id,
    'domain.primary_changed',
    'domain',
    v_target.id::text,
    pg_catalog.jsonb_build_object(
      'hostname', v_target.hostname,
      'store_id', v_target.store_id,
      'type', v_target.type
    )
  );

  RETURN QUERY SELECT v_target.id, v_target.hostname, true;
END;
$$;

REVOKE ALL ON FUNCTION public.set_primary_store_domain(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_primary_store_domain(UUID) TO authenticated;

-- 6. Atomic RPC: disconnect a custom domain safely (never disconnects free subdomain)
CREATE OR REPLACE FUNCTION public.disconnect_custom_domain(p_domain_id UUID)
RETURNS TABLE (
  domain_id UUID,
  hostname TEXT,
  fallback_primary_hostname TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_target public.domains%ROWTYPE;
  v_fallback_host TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_target
    FROM public.domains
   WHERE id = p_domain_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Domain not found.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT private.is_tenant_member(v_target.tenant_id, ARRAY['owner', 'admin']::public.tenant_role[]) THEN
    RAISE EXCEPTION 'Only business owners and admins can disconnect a custom domain.'
      USING ERRCODE = '42501';
  END IF;

  IF v_target.type = 'subdomain' THEN
    RAISE EXCEPTION 'Your free Bizstorerify subdomain cannot be disconnected.'
      USING ERRCODE = '22023';
  END IF;

  PERFORM 1 FROM public.stores WHERE id = v_target.store_id FOR UPDATE;

  UPDATE public.domains
     SET status = 'disconnected'::public.domain_status,
         ssl_status = 'none'::public.ssl_status,
         is_primary = false,
         disconnected_at = pg_catalog.now(),
         last_error = NULL
   WHERE id = v_target.id;

  IF v_target.is_primary THEN
    SELECT d.hostname INTO v_fallback_host
      FROM public.domains d
     WHERE d.store_id = v_target.store_id
       AND d.type = 'subdomain'
       AND d.status = 'active'
     LIMIT 1;

    UPDATE public.domains
       SET is_primary = true
     WHERE store_id = v_target.store_id
       AND type = 'subdomain'
       AND status = 'active';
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
    v_target.tenant_id,
    'merchant_user',
    v_user_id,
    'domain.disconnected',
    'domain',
    v_target.id::text,
    pg_catalog.jsonb_build_object(
      'hostname', v_target.hostname,
      'fallback_primary_hostname', v_fallback_host
    )
  );

  RETURN QUERY SELECT v_target.id, v_target.hostname, v_fallback_host;
END;
$$;

REVOKE ALL ON FUNCTION public.disconnect_custom_domain(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.disconnect_custom_domain(UUID) TO authenticated;

-- 7. Public minimal routing lookup RPC for middleware & canonical redirects.
-- Exposes ONLY non-sensitive public routing fields; NEVER resolves unverified/disconnected domains.
CREATE OR REPLACE FUNCTION public.resolve_domain_route(p_hostname TEXT)
RETURNS TABLE (
  tenant_key TEXT,
  canonical_hostname TEXT,
  availability TEXT,
  is_custom_domain BOOLEAN,
  is_primary BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clean TEXT := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_hostname, '')));
BEGIN
  IF v_clean = '' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    s.subdomain AS tenant_key,
    (
      SELECT pd.hostname
        FROM public.domains pd
       WHERE pd.store_id = s.id
         AND pd.status = 'active'
       ORDER BY pd.is_primary DESC, pd.created_at ASC
       LIMIT 1
    ) AS canonical_hostname,
    CASE
      WHEN t.lifecycle_status NOT IN ('active', 'past_due', 'grace_period') THEN 'paused'
      WHEN NOT s.is_live OR COALESCE(sc.publication_status, 'draft') = 'paused' THEN 'paused'
      WHEN COALESCE(sc.publication_status, 'draft') = 'draft' THEN 'draft'
      ELSE 'live'
    END AS availability,
    (d.type <> 'subdomain') AS is_custom_domain,
    d.is_primary
  FROM public.domains d
  JOIN public.stores s ON s.id = d.store_id
  JOIN public.tenants t ON t.id = s.tenant_id
  LEFT JOIN public.storefront_configs sc ON sc.store_id = s.id
  WHERE d.hostname = v_clean
    AND d.status = 'active'
    AND s.subdomain_released_at IS NULL
    AND t.lifecycle_status NOT IN ('closed', 'eligible_for_release')
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_domain_route(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_domain_route(TEXT) TO anon, authenticated, service_role;
