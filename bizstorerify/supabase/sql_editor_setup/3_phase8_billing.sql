-- ===== 20261230000010_phase8_subscriptions_billing_super_admin.sql =====
-- ==============================================================================
-- Bizstorerify Migration 0010: Phase 8 — Subscriptions, Billing & Super Admin
-- Extends existing subscription_plans and subscriptions tables (no duplication).
-- Keeps Bizstorerify SaaS billing strictly separate from merchant store payments.
-- All monetary amounts use BIGINT integer minor units (kobo/cents) + ISO 4217.
-- ==============================================================================

-- 1. Extend tenant_lifecycle enum for complete Phase 8 subscription statuses.
-- NOTE: Do not reference newly added enum values inside DML in this same
-- migration transaction to avoid PostgreSQL 55P04 ("unsafe use of new value").
ALTER TYPE public.tenant_lifecycle ADD VALUE IF NOT EXISTS 'trial';
ALTER TYPE public.tenant_lifecycle ADD VALUE IF NOT EXISTS 'cancelled';
ALTER TYPE public.tenant_lifecycle ADD VALUE IF NOT EXISTS 'expired';

-- 2. Extend public.subscription_plans for configurable entitlements & pricing.
ALTER TABLE public.subscription_plans
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS features_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS paystack_monthly_plan_code TEXT,
  ADD COLUMN IF NOT EXISTS paystack_annual_plan_code TEXT;

DROP TRIGGER IF EXISTS trg_subscription_plans_updated_at ON public.subscription_plans;
CREATE TRIGGER trg_subscription_plans_updated_at
  BEFORE UPDATE ON public.subscription_plans
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- Ensure the 5 initial Phase 8 plans exist (Free, Starter, Professional, Business, Enterprise).
-- Existing plans keep custom admin overrides untouched; missing metadata is backfilled.
INSERT INTO public.subscription_plans (
  code,
  name,
  description,
  monthly_price_minor,
  annual_price_minor,
  currency,
  sort_order,
  is_active,
  is_public,
  limits_json,
  features_json
) VALUES
  (
    'free',
    'Free',
    'For new sellers launching their first Bizstorerify storefront.',
    0,
    0,
    'NGN',
    10,
    true,
    true,
    '{"max_products": 25, "max_staff": 1, "custom_domains": 0, "storage_mb": 250, "ai_credits_monthly": 0}'::jsonb,
    '{"custom_domain": false, "advanced_analytics": false, "ai_access": false, "marketing_tools": false, "integrations": false, "priority_support": false}'::jsonb
  ),
  (
    'starter',
    'Starter',
    'For growing brands connecting a custom domain and basic team access.',
    750000,
    7500000,
    'NGN',
    20,
    true,
    true,
    '{"max_products": 250, "max_staff": 3, "custom_domains": 1, "storage_mb": 2048, "ai_credits_monthly": 50}'::jsonb,
    '{"custom_domain": true, "advanced_analytics": false, "ai_access": false, "marketing_tools": true, "integrations": false, "priority_support": false}'::jsonb
  ),
  (
    'professional',
    'Professional',
    'For active commerce teams needing analytics, marketing tools, and multiple domains.',
    2000000,
    20000000,
    'NGN',
    30,
    true,
    true,
    '{"max_products": 2500, "max_staff": 10, "custom_domains": 3, "storage_mb": 10240, "ai_credits_monthly": 250}'::jsonb,
    '{"custom_domain": true, "advanced_analytics": true, "ai_access": true, "marketing_tools": true, "integrations": true, "priority_support": false}'::jsonb
  ),
  (
    'business',
    'Business',
    'For high-volume brands operating large catalogs and multi-role teams.',
    5000000,
    50000000,
    'NGN',
    40,
    true,
    true,
    '{"max_products": 25000, "max_staff": 50, "custom_domains": 10, "storage_mb": 51200, "ai_credits_monthly": 1000}'::jsonb,
    '{"custom_domain": true, "advanced_analytics": true, "ai_access": true, "marketing_tools": true, "integrations": true, "priority_support": true}'::jsonb
  ),
  (
    'enterprise',
    'Enterprise',
    'For large retail organizations requiring custom capacity and dedicated onboarding.',
    15000000,
    150000000,
    'NGN',
    50,
    true,
    true,
    '{"max_products": 100000, "max_staff": 200, "custom_domains": 50, "storage_mb": 204800, "ai_credits_monthly": 5000}'::jsonb,
    '{"custom_domain": true, "advanced_analytics": true, "ai_access": true, "marketing_tools": true, "integrations": true, "priority_support": true, "dedicated_support": true}'::jsonb
  )
ON CONFLICT (code) DO UPDATE SET
  description = COALESCE(public.subscription_plans.description, EXCLUDED.description),
  sort_order = EXCLUDED.sort_order,
  features_json = CASE
    WHEN public.subscription_plans.features_json = '{}'::jsonb THEN EXCLUDED.features_json
    ELSE public.subscription_plans.features_json
  END;

-- 3. Extend public.subscriptions with full lifecycle & notification timestamps.
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS expired_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_payment_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_payment_reference TEXT,
  ADD COLUMN IF NOT EXISTS last_reminder_7d_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_reminder_3d_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_expiry_notice_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_suspension_notice_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS scheduled_plan_id UUID REFERENCES public.subscription_plans(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS scheduled_billing_interval public.billing_interval,
  ADD COLUMN IF NOT EXISTS notes TEXT;

CREATE INDEX IF NOT EXISTS idx_subscriptions_period_end
  ON public.subscriptions (current_period_end)
  WHERE current_period_end IS NOT NULL;

-- 4. Bizstorerify SaaS subscription payments (STRICTLY separate from merchant public.payments).
CREATE TABLE IF NOT EXISTS public.subscription_payments (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  subscription_id UUID REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  plan_id UUID NOT NULL REFERENCES public.subscription_plans(id) ON DELETE RESTRICT,
  billing_interval public.billing_interval NOT NULL,
  provider TEXT NOT NULL DEFAULT 'paystack'
    CHECK (provider IN ('paystack', 'manual')),
  provider_reference TEXT NOT NULL UNIQUE,
  provider_transaction_id TEXT,
  amount_minor BIGINT NOT NULL CHECK (amount_minor >= 0),
  fees_minor BIGINT CHECK (fees_minor IS NULL OR fees_minor >= 0),
  refunded_amount_minor BIGINT NOT NULL DEFAULT 0 CHECK (refunded_amount_minor >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'NGN' CHECK (currency ~ '^[A-Z]{3}$'),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'succeeded', 'failed', 'refunded')),
  payment_purpose TEXT NOT NULL DEFAULT 'upgrade'
    CHECK (payment_purpose IN ('new', 'upgrade', 'renewal', 'downgrade', 'manual')),
  channel TEXT,
  customer_email TEXT,
  failure_reason TEXT,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  initiated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  paid_at TIMESTAMPTZ,
  refunded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_subscription_payments_tenant_created
  ON public.subscription_payments (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_subscription_payments_status_paid
  ON public.subscription_payments (status, paid_at DESC);
CREATE INDEX IF NOT EXISTS idx_subscription_payments_plan
  ON public.subscription_payments (plan_id, status);

DROP TRIGGER IF EXISTS trg_subscription_payments_updated_at ON public.subscription_payments;
CREATE TRIGGER trg_subscription_payments_updated_at
  BEFORE UPDATE ON public.subscription_payments
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- 5. Invoice number sequence inside private schema.
CREATE SEQUENCE IF NOT EXISTS private.subscription_invoice_seq START 1 INCREMENT 1;

CREATE OR REPLACE FUNCTION private.next_subscription_invoice_number()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_seq BIGINT;
BEGIN
  v_seq := pg_catalog.nextval('private.subscription_invoice_seq');
  RETURN 'SP-INV-' || pg_catalog.to_char(pg_catalog.now() AT TIME ZONE 'UTC', 'YYYYMM') || '-' ||
         pg_catalog.lpad(v_seq::TEXT, 6, '0');
END;
$$;

REVOKE ALL ON FUNCTION private.next_subscription_invoice_number() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.next_subscription_invoice_number() TO service_role;

-- 6. Subscription invoices (always backed by verified subscription_payments records).
CREATE TABLE IF NOT EXISTS public.subscription_invoices (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  subscription_id UUID REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  subscription_payment_id UUID NOT NULL UNIQUE,
  invoice_number TEXT NOT NULL UNIQUE,
  plan_code_snapshot TEXT NOT NULL,
  plan_name_snapshot TEXT NOT NULL,
  billing_interval public.billing_interval NOT NULL,
  billing_period_start TIMESTAMPTZ NOT NULL,
  billing_period_end TIMESTAMPTZ NOT NULL,
  merchant_name_snapshot TEXT NOT NULL,
  merchant_email_snapshot TEXT,
  merchant_address_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  amount_minor BIGINT NOT NULL CHECK (amount_minor >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'NGN' CHECK (currency ~ '^[A-Z]{3}$'),
  status TEXT NOT NULL DEFAULT 'paid'
    CHECK (status IN ('paid', 'refunded', 'void')),
  provider_reference TEXT NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  FOREIGN KEY (tenant_id, subscription_payment_id)
    REFERENCES public.subscription_payments (tenant_id, id)
    ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_subscription_invoices_tenant_issued
  ON public.subscription_invoices (tenant_id, issued_at DESC);

-- 7. Append-only subscription lifecycle events (cron idempotency & notice tracking).
CREATE TABLE IF NOT EXISTS public.subscription_lifecycle_events (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  subscription_id UUID REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL CHECK (event_type ~ '^[a-z][a-z0-9._-]{2,64}$'),
  dedupe_key TEXT NOT NULL UNIQUE,
  from_status TEXT,
  to_status TEXT,
  details_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  email_sent BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_subscription_lifecycle_events_tenant
  ON public.subscription_lifecycle_events (tenant_id, created_at DESC);

CREATE OR REPLACE FUNCTION private.prevent_lifecycle_event_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'subscription_lifecycle_events is append-only and cannot be modified or deleted.';
END;
$$;

DROP TRIGGER IF EXISTS trg_subscription_lifecycle_events_immutable ON public.subscription_lifecycle_events;
CREATE TRIGGER trg_subscription_lifecycle_events_immutable
  BEFORE UPDATE OR DELETE ON public.subscription_lifecycle_events
  FOR EACH ROW EXECUTE FUNCTION private.prevent_lifecycle_event_mutation();

-- 8. Row Level Security (ENABLE + FORCE RLS; zero weakened tenant isolation).
ALTER TABLE public.subscription_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_payments FORCE ROW LEVEL SECURITY;

ALTER TABLE public.subscription_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_invoices FORCE ROW LEVEL SECURITY;

ALTER TABLE public.subscription_lifecycle_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_lifecycle_events FORCE ROW LEVEL SECURITY;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.subscription_payments FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.subscription_invoices FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.subscription_lifecycle_events FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS subscription_payments_select_authorized ON public.subscription_payments;
CREATE POLICY subscription_payments_select_authorized
  ON public.subscription_payments FOR SELECT
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
    OR private.is_platform_admin(ARRAY['super_admin', 'finance', 'ops', 'support']::public.platform_admin_role[])
  );

DROP POLICY IF EXISTS subscription_invoices_select_authorized ON public.subscription_invoices;
CREATE POLICY subscription_invoices_select_authorized
  ON public.subscription_invoices FOR SELECT
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
    OR private.is_platform_admin(ARRAY['super_admin', 'finance', 'ops', 'support']::public.platform_admin_role[])
  );

DROP POLICY IF EXISTS subscription_lifecycle_events_select_authorized ON public.subscription_lifecycle_events;
CREATE POLICY subscription_lifecycle_events_select_authorized
  ON public.subscription_lifecycle_events FOR SELECT
  TO authenticated
  USING (
    private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[])
    OR private.is_platform_admin()
  );

-- 9. Atomic & idempotent RPC to activate a server-verified subscription payment.
CREATE OR REPLACE FUNCTION public.activate_verified_subscription_payment(
  p_provider_reference TEXT,
  p_provider_transaction_id TEXT DEFAULT NULL,
  p_amount_minor BIGINT DEFAULT 0,
  p_currency CHAR(3) DEFAULT 'NGN',
  p_fees_minor BIGINT DEFAULT NULL,
  p_channel TEXT DEFAULT NULL,
  p_paid_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
  payment_id UUID,
  invoice_id UUID,
  invoice_number TEXT,
  already_processed BOOLEAN,
  tenant_id UUID,
  new_period_end TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_payment public.subscription_payments%ROWTYPE;
  v_sub public.subscriptions%ROWTYPE;
  v_plan public.subscription_plans%ROWTYPE;
  v_tenant public.tenants%ROWTYPE;
  v_existing_invoice public.subscription_invoices%ROWTYPE;
  v_now TIMESTAMPTZ := COALESCE(p_paid_at, pg_catalog.now());
  v_period_start TIMESTAMPTZ;
  v_period_end TIMESTAMPTZ;
  v_invoice_id UUID;
  v_invoice_number TEXT;
  v_was_suspended BOOLEAN := false;
BEGIN
  SELECT *
    INTO v_payment
    FROM public.subscription_payments
   WHERE provider_reference = p_provider_reference
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Subscription payment reference not found.' USING ERRCODE = 'P0002';
  END IF;

  -- Idempotency: return existing invoice if already activated.
  IF v_payment.status = 'succeeded' THEN
    SELECT *
      INTO v_existing_invoice
      FROM public.subscription_invoices
     WHERE subscription_payment_id = v_payment.id
     LIMIT 1;

    SELECT * INTO v_sub FROM public.subscriptions WHERE tenant_id = v_payment.tenant_id;

    RETURN QUERY SELECT
      v_payment.id,
      v_existing_invoice.id,
      v_existing_invoice.invoice_number,
      true,
      v_payment.tenant_id,
      v_sub.current_period_end;
    RETURN;
  END IF;

  -- Strict server-side amount and currency verification against persisted record.
  IF p_amount_minor <> v_payment.amount_minor
     OR pg_catalog.upper(p_currency) <> pg_catalog.upper(v_payment.currency)
  THEN
    UPDATE public.subscription_payments
       SET status = 'failed',
           failure_reason = 'Verified amount or currency did not match expected plan amount.',
           updated_at = pg_catalog.now()
     WHERE id = v_payment.id;

    RAISE EXCEPTION 'Payment amount or currency mismatch.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_plan FROM public.subscription_plans WHERE id = v_payment.plan_id;
  SELECT * INTO v_tenant FROM public.tenants WHERE id = v_payment.tenant_id FOR UPDATE;
  SELECT * INTO v_sub FROM public.subscriptions WHERE tenant_id = v_payment.tenant_id FOR UPDATE;

  v_was_suspended := v_tenant.lifecycle_status IN ('suspended', 'subdomain_reserved', 'eligible_for_release');

  -- Compute renewal window without losing paid days when renewing early on same plan.
  IF v_sub.id IS NOT NULL
     AND v_sub.current_period_end IS NOT NULL
     AND v_sub.current_period_end > v_now
     AND v_sub.plan_id = v_payment.plan_id
  THEN
    v_period_start := v_sub.current_period_end;
  ELSE
    v_period_start := v_now;
  END IF;

  IF v_payment.billing_interval = 'annual' THEN
    v_period_end := v_period_start + INTERVAL '365 days';
  ELSE
    v_period_end := v_period_start + INTERVAL '30 days';
  END IF;

  -- Update payment row to succeeded.
  UPDATE public.subscription_payments
     SET status = 'succeeded',
         provider_transaction_id = COALESCE(p_provider_transaction_id, provider_transaction_id),
         fees_minor = COALESCE(p_fees_minor, fees_minor),
         channel = COALESCE(p_channel, channel),
         paid_at = v_now,
         failure_reason = NULL,
         updated_at = pg_catalog.now()
   WHERE id = v_payment.id;

  -- Activate or restore subscription.
  IF v_sub.id IS NULL THEN
    INSERT INTO public.subscriptions (
      tenant_id,
      plan_id,
      billing_interval,
      status,
      current_period_start,
      current_period_end,
      cancel_at_period_end,
      last_payment_at,
      last_payment_reference
    ) VALUES (
      v_payment.tenant_id,
      v_payment.plan_id,
      v_payment.billing_interval,
      'active',
      v_period_start,
      v_period_end,
      false,
      v_now,
      v_payment.provider_reference
    )
    RETURNING * INTO v_sub;
  ELSE
    UPDATE public.subscriptions
       SET plan_id = v_payment.plan_id,
           billing_interval = v_payment.billing_interval,
           status = 'active',
           current_period_start = v_period_start,
           current_period_end = v_period_end,
           past_due_at = NULL,
           grace_ends_at = NULL,
           suspended_at = NULL,
           reservation_ends_at = NULL,
           release_eligible_at = NULL,
           cancelled_at = NULL,
           expired_at = NULL,
           cancel_at_period_end = false,
           scheduled_plan_id = NULL,
           scheduled_billing_interval = NULL,
           last_reminder_7d_at = NULL,
           last_reminder_3d_at = NULL,
           last_expiry_notice_at = NULL,
           last_suspension_notice_at = NULL,
           last_payment_at = v_now,
           last_payment_reference = v_payment.provider_reference,
           updated_at = pg_catalog.now()
     WHERE id = v_sub.id
     RETURNING * INTO v_sub;
  END IF;

  -- Restore tenant lifecycle & storefront availability upon verified payment.
  UPDATE public.tenants
     SET lifecycle_status = 'active',
         status_changed_at = pg_catalog.now(),
         updated_at = pg_catalog.now()
   WHERE id = v_payment.tenant_id
     AND lifecycle_status <> 'closed';

  IF v_was_suspended THEN
    UPDATE public.stores
       SET is_live = true,
           updated_at = pg_catalog.now()
     WHERE tenant_id = v_payment.tenant_id
       AND subdomain_released_at IS NULL;
  END IF;

  -- Create immutable invoice snapshot.
  v_invoice_number := private.next_subscription_invoice_number();
  INSERT INTO public.subscription_invoices (
    tenant_id,
    subscription_id,
    subscription_payment_id,
    invoice_number,
    plan_code_snapshot,
    plan_name_snapshot,
    billing_interval,
    billing_period_start,
    billing_period_end,
    merchant_name_snapshot,
    merchant_email_snapshot,
    merchant_address_snapshot,
    amount_minor,
    currency,
    status,
    provider_reference,
    issued_at
  ) VALUES (
    v_payment.tenant_id,
    v_sub.id,
    v_payment.id,
    v_invoice_number,
    v_plan.code,
    v_plan.name,
    v_payment.billing_interval,
    v_period_start,
    v_period_end,
    v_tenant.business_name,
    COALESCE(v_payment.customer_email, v_tenant.support_email),
    COALESCE(v_tenant.address_json, '{}'::jsonb),
    v_payment.amount_minor,
    v_payment.currency,
    'paid',
    v_payment.provider_reference,
    v_now
  )
  RETURNING id INTO v_invoice_id;

  -- Record lifecycle event + in-app notification + audit log.
  INSERT INTO public.subscription_lifecycle_events (
    tenant_id,
    subscription_id,
    event_type,
    dedupe_key,
    from_status,
    to_status,
    details_json
  ) VALUES (
    v_payment.tenant_id,
    v_sub.id,
    CASE WHEN v_was_suspended THEN 'subscription.restored' ELSE 'subscription.payment_succeeded' END,
    'subpay:' || v_payment.provider_reference,
    v_tenant.lifecycle_status::TEXT,
    'active',
    pg_catalog.jsonb_build_object(
      'plan_code', v_plan.code,
      'billing_interval', v_payment.billing_interval,
      'amount_minor', v_payment.amount_minor,
      'currency', v_payment.currency,
      'invoice_number', v_invoice_number
    )
  )
  ON CONFLICT (dedupe_key) DO NOTHING;

  INSERT INTO public.notifications (
    tenant_id,
    recipient_user_id,
    event_type,
    title,
    body,
    action_url
  ) VALUES (
    v_payment.tenant_id,
    v_tenant.owner_user_id,
    CASE WHEN v_was_suspended THEN 'subscription.restored' ELSE 'subscription.payment_succeeded' END,
    CASE WHEN v_was_suspended THEN 'Store restored & subscription active' ELSE 'Subscription payment confirmed' END,
    'Your ' || v_plan.name || ' plan (' || v_payment.billing_interval || ') is active. Invoice ' || v_invoice_number || ' is ready.',
    '/dashboard/settings/billing'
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
    v_payment.tenant_id,
    'webhook',
    v_payment.initiated_by,
    CASE WHEN v_was_suspended THEN 'subscription.restored' ELSE 'subscription.activated' END,
    'subscription',
    v_sub.id::TEXT,
    pg_catalog.jsonb_build_object(
      'plan_code', v_plan.code,
      'billing_interval', v_payment.billing_interval,
      'amount_minor', v_payment.amount_minor,
      'currency', v_payment.currency,
      'provider_reference', v_payment.provider_reference,
      'invoice_number', v_invoice_number
    )
  );

  RETURN QUERY SELECT
    v_payment.id,
    v_invoice_id,
    v_invoice_number,
    false,
    v_payment.tenant_id,
    v_period_end;
END;
$$;

REVOKE ALL ON FUNCTION public.activate_verified_subscription_payment(TEXT, TEXT, BIGINT, CHAR, BIGINT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_verified_subscription_payment(TEXT, TEXT, BIGINT, CHAR, BIGINT, TEXT, TIMESTAMPTZ) TO service_role;

-- 10. Platform settings defaults for Super Admin configuration.
INSERT INTO public.platform_settings (key, value_json) VALUES
  ('platform_name', '"Bizstorerify"'::jsonb),
  ('platform_owner', '"Benny Digital Access"'::jsonb),
  ('platform_logo_url', '""'::jsonb),
  ('default_currency', '"NGN"'::jsonb),
  ('support_email', '"support@bizstorerify.com"'::jsonb),
  ('support_phone', '""'::jsonb),
  (
    'subscription_settings',
    '{"trial_days": 0, "reminder_days": [7, 3], "grace_period_days": 7, "suspension_days": 30, "subdomain_reservation_days": 90, "auto_suspend_enabled": true, "allow_self_service_upgrades": true}'::jsonb
  ),
  (
    'notification_settings',
    '{"in_app_enabled": true, "email_reminders_enabled": true, "billing_alerts_email": ""}'::jsonb
  ),
  (
    'feature_flags',
    '{"custom_domains_enabled": true, "ai_features_enabled": false, "super_admin_mfa_enforced": true, "csv_financial_exports": true}'::jsonb
  )
ON CONFLICT (key) DO NOTHING;
