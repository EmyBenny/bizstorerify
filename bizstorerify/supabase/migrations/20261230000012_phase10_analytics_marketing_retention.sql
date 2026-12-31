-- ==============================================================================
-- Bizstorerify Migration 0012: Phase 10 Analytics, Marketing & Customer Retention
-- Strictly additive. Reuses existing customers, discount_codes, carts, orders,
-- products, categories, payments, payment_refunds, and audit_logs tables.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Extend public.customers with CRM notes, tags, and marketing consent fields
-- ------------------------------------------------------------------------------
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS marketing_opt_in BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS marketing_opt_in_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS marketing_unsubscribed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS whatsapp_opt_in BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS whatsapp_opt_in_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS unsubscribe_token_hash TEXT;

CREATE INDEX IF NOT EXISTS customers_tenant_tags_idx ON public.customers USING GIN (tags);
CREATE INDEX IF NOT EXISTS customers_tenant_optin_idx ON public.customers (tenant_id, marketing_opt_in);
CREATE UNIQUE INDEX IF NOT EXISTS customers_unsub_token_uidx
  ON public.customers (unsubscribe_token_hash)
  WHERE unsubscribe_token_hash IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 2. Extend public.discount_codes for Phase 10 coupon rules + redemption ledger
-- ------------------------------------------------------------------------------
ALTER TABLE public.discount_codes
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS max_discount_minor BIGINT CHECK (max_discount_minor IS NULL OR max_discount_minor >= 0),
  ADD COLUMN IF NOT EXISTS per_customer_limit INTEGER CHECK (per_customer_limit IS NULL OR per_customer_limit > 0),
  ADD COLUMN IF NOT EXISTS applies_to TEXT NOT NULL DEFAULT 'all'
    CHECK (applies_to IN ('all', 'products', 'categories')),
  ADD COLUMN IF NOT EXISTS applicable_product_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  ADD COLUMN IF NOT EXISTS applicable_category_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  ADD COLUMN IF NOT EXISTS allow_stacking BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.discount_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  discount_id UUID NOT NULL REFERENCES public.discount_codes(id) ON DELETE CASCADE,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  customer_email TEXT NOT NULL,
  discount_minor BIGINT NOT NULL CHECK (discount_minor >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'NGN',
  status TEXT NOT NULL DEFAULT 'reserved'
    CHECK (status IN ('reserved', 'committed', 'released')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS discount_redemptions_tenant_disc_idx
  ON public.discount_redemptions (tenant_id, discount_id, status);
CREATE INDEX IF NOT EXISTS discount_redemptions_customer_idx
  ON public.discount_redemptions (tenant_id, discount_id, lower(customer_email), status);
CREATE UNIQUE INDEX IF NOT EXISTS discount_redemptions_order_uidx
  ON public.discount_redemptions (order_id, discount_id)
  WHERE order_id IS NOT NULL;

DROP TRIGGER IF EXISTS discount_redemptions_set_updated_at ON public.discount_redemptions;
CREATE TRIGGER discount_redemptions_set_updated_at
  BEFORE UPDATE ON public.discount_redemptions
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.discount_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.discount_redemptions FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS discount_redemptions_select_member ON public.discount_redemptions;
CREATE POLICY discount_redemptions_select_member ON public.discount_redemptions
  FOR SELECT TO authenticated
  USING (private.is_tenant_member(tenant_id));

-- ------------------------------------------------------------------------------
-- 3. Extend public.carts & public.orders for abandoned cart recovery + UTM
-- ------------------------------------------------------------------------------
ALTER TABLE public.carts
  ADD COLUMN IF NOT EXISTS customer_email TEXT,
  ADD COLUMN IF NOT EXISTS recovery_token_hash TEXT,
  ADD COLUMN IF NOT EXISTS recovery_status TEXT NOT NULL DEFAULT 'active'
    CHECK (recovery_status IN ('active', 'abandoned', 'reminder_sent', 'recovered', 'expired')),
  ADD COLUMN IF NOT EXISTS abandoned_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reminder_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recovered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recovered_order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS last_activity_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS carts_tenant_recovery_idx
  ON public.carts (tenant_id, recovery_status, last_activity_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS carts_recovery_token_uidx
  ON public.carts (recovery_token_hash)
  WHERE recovery_token_hash IS NOT NULL;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS utm_source TEXT,
  ADD COLUMN IF NOT EXISTS utm_medium TEXT,
  ADD COLUMN IF NOT EXISTS utm_campaign TEXT,
  ADD COLUMN IF NOT EXISTS recovery_cart_id UUID REFERENCES public.carts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS orders_tenant_campaign_idx
  ON public.orders (tenant_id, utm_campaign)
  WHERE utm_campaign IS NOT NULL;
CREATE INDEX IF NOT EXISTS orders_tenant_created_idx
  ON public.orders (tenant_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 4. Marketing settings (abandonment threshold, segments, provider config)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.marketing_settings (
  tenant_id UUID PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  abandonment_threshold_minutes INTEGER NOT NULL DEFAULT 60
    CHECK (abandonment_threshold_minutes >= 15 AND abandonment_threshold_minutes <= 10080),
  high_value_threshold_minor BIGINT NOT NULL DEFAULT 10000000
    CHECK (high_value_threshold_minor >= 0),
  inactive_days_threshold INTEGER NOT NULL DEFAULT 60
    CHECK (inactive_days_threshold >= 7 AND inactive_days_threshold <= 365),
  frequent_buyer_min_orders INTEGER NOT NULL DEFAULT 3
    CHECK (frequent_buyer_min_orders >= 2 AND frequent_buyer_min_orders <= 100),
  email_sender_name TEXT,
  email_reply_to TEXT,
  whatsapp_enabled BOOLEAN NOT NULL DEFAULT false,
  whatsapp_phone_number_id TEXT,
  whatsapp_business_account_id TEXT,
  whatsapp_template_name TEXT,
  encrypted_whatsapp_token TEXT,
  whatsapp_key_version TEXT,
  whatsapp_last_verified_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS marketing_settings_set_updated_at ON public.marketing_settings;
CREATE TRIGGER marketing_settings_set_updated_at
  BEFORE UPDATE ON public.marketing_settings
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.marketing_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_settings FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS marketing_settings_select_member ON public.marketing_settings;
CREATE POLICY marketing_settings_select_member ON public.marketing_settings
  FOR SELECT TO authenticated
  USING (private.is_tenant_member(tenant_id));

DROP POLICY IF EXISTS marketing_settings_write_admin ON public.marketing_settings;
CREATE POLICY marketing_settings_write_admin ON public.marketing_settings
  FOR ALL TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin']::public.tenant_role[]));

-- Restrict direct SELECT of encrypted_whatsapp_token from authenticated clients
REVOKE SELECT (encrypted_whatsapp_token) ON public.marketing_settings FROM authenticated, anon;

-- ------------------------------------------------------------------------------
-- 5. Marketing campaigns & recipient delivery audit ledger
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.marketing_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 120),
  channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp', 'social')),
  campaign_type TEXT NOT NULL DEFAULT 'promotional'
    CHECK (campaign_type IN ('promotional', 'product_announcement', 'coupon_promo', 'abandoned_cart', 'announcement')),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'scheduled', 'sending', 'sent', 'partial', 'failed', 'cancelled')),
  audience_segment TEXT NOT NULL DEFAULT 'all_opted_in'
    CHECK (audience_segment IN ('all_opted_in', 'new', 'returning', 'high_value', 'inactive', 'frequent_buyer', 'custom_tag')),
  audience_tag TEXT,
  subject TEXT,
  body_text TEXT NOT NULL DEFAULT '',
  whatsapp_template_name TEXT,
  discount_code TEXT,
  utm_campaign TEXT,
  scheduled_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  recipient_count INTEGER NOT NULL DEFAULT 0 CHECK (recipient_count >= 0),
  delivered_count INTEGER NOT NULL DEFAULT 0 CHECK (delivered_count >= 0),
  failed_count INTEGER NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  last_error TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS marketing_campaigns_tenant_idx
  ON public.marketing_campaigns (tenant_id, created_at DESC);

DROP TRIGGER IF EXISTS marketing_campaigns_set_updated_at ON public.marketing_campaigns;
CREATE TRIGGER marketing_campaigns_set_updated_at
  BEFORE UPDATE ON public.marketing_campaigns
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.marketing_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_campaigns FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS marketing_campaigns_select_member ON public.marketing_campaigns;
CREATE POLICY marketing_campaigns_select_member ON public.marketing_campaigns
  FOR SELECT TO authenticated
  USING (private.is_tenant_member(tenant_id));

DROP POLICY IF EXISTS marketing_campaigns_write_manager ON public.marketing_campaigns;
CREATE POLICY marketing_campaigns_write_manager ON public.marketing_campaigns
  FOR ALL TO authenticated
  USING (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]))
  WITH CHECK (private.is_tenant_member(tenant_id, ARRAY['owner', 'admin', 'manager']::public.tenant_role[]));

CREATE TABLE IF NOT EXISTS public.marketing_campaign_recipients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  campaign_id UUID NOT NULL REFERENCES public.marketing_campaigns(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  destination TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'sent', 'failed', 'skipped_unsubscribed', 'provider_not_configured')),
  provider_message_id TEXT,
  error_message TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS marketing_campaign_recipients_campaign_idx
  ON public.marketing_campaign_recipients (tenant_id, campaign_id, status);

ALTER TABLE public.marketing_campaign_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_campaign_recipients FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS marketing_campaign_recipients_select_member ON public.marketing_campaign_recipients;
CREATE POLICY marketing_campaign_recipients_select_member ON public.marketing_campaign_recipients
  FOR SELECT TO authenticated
  USING (private.is_tenant_member(tenant_id));

-- ------------------------------------------------------------------------------
-- 6. Privacy-safe analytics events (deduped, zero payment/credential data)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.analytics_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  store_id UUID REFERENCES public.stores(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'product_view',
    'add_to_cart',
    'checkout_started',
    'order_completed',
    'coupon_used',
    'cart_recovered',
    'campaign_visit'
  )),
  dedupe_key TEXT,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  cart_id UUID REFERENCES public.carts(id) ON DELETE SET NULL,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  discount_code TEXT,
  currency CHAR(3),
  value_minor BIGINT CHECK (value_minor IS NULL OR value_minor >= 0),
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS analytics_events_dedupe_uidx
  ON public.analytics_events (tenant_id, dedupe_key)
  WHERE dedupe_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS analytics_events_tenant_type_idx
  ON public.analytics_events (tenant_id, event_type, created_at DESC);

ALTER TABLE public.analytics_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analytics_events FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS analytics_events_select_member ON public.analytics_events;
CREATE POLICY analytics_events_select_member ON public.analytics_events
  FOR SELECT TO authenticated
  USING (private.is_tenant_member(tenant_id));

-- ------------------------------------------------------------------------------
-- 7. Atomic RPCs: discount consumption with per-customer limit & cart recovery
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.consume_discount_code_v2(
  p_tenant_id UUID,
  p_discount_id UUID,
  p_customer_email TEXT,
  p_order_id UUID,
  p_discount_minor BIGINT,
  p_currency TEXT
)
RETURNS TABLE (ok BOOLEAN, reason TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_disc public.discount_codes%ROWTYPE;
  v_customer_uses INTEGER;
BEGIN
  SELECT * INTO v_disc
  FROM public.discount_codes
  WHERE id = p_discount_id AND tenant_id = p_tenant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'Discount code not found.'::TEXT;
    RETURN;
  END IF;

  IF NOT v_disc.is_active THEN
    RETURN QUERY SELECT false, 'Discount code is inactive.'::TEXT;
    RETURN;
  END IF;

  IF v_disc.starts_at IS NOT NULL AND v_disc.starts_at > now() THEN
    RETURN QUERY SELECT false, 'Discount code is not active yet.'::TEXT;
    RETURN;
  END IF;

  IF v_disc.expires_at IS NOT NULL AND v_disc.expires_at < now() THEN
    RETURN QUERY SELECT false, 'Discount code has expired.'::TEXT;
    RETURN;
  END IF;

  IF v_disc.max_uses IS NOT NULL AND v_disc.used_count >= v_disc.max_uses THEN
    RETURN QUERY SELECT false, 'Discount code usage limit reached.'::TEXT;
    RETURN;
  END IF;

  IF v_disc.per_customer_limit IS NOT NULL AND NULLIF(btrim(COALESCE(p_customer_email, '')), '') IS NOT NULL THEN
    SELECT COUNT(*) INTO v_customer_uses
    FROM public.discount_redemptions
    WHERE tenant_id = p_tenant_id
      AND discount_id = v_disc.id
      AND lower(customer_email) = lower(btrim(p_customer_email))
      AND status IN ('reserved', 'committed');

    IF v_customer_uses >= v_disc.per_customer_limit THEN
      RETURN QUERY SELECT false, 'You have already used this discount code the maximum number of times.'::TEXT;
      RETURN;
    END IF;
  END IF;

  UPDATE public.discount_codes
  SET used_count = used_count + 1, updated_at = now()
  WHERE id = v_disc.id;

  IF p_order_id IS NOT NULL THEN
    INSERT INTO public.discount_redemptions (
      tenant_id, discount_id, order_id, customer_email, discount_minor, currency, status
    )
    VALUES (
      p_tenant_id, v_disc.id, p_order_id, lower(btrim(COALESCE(p_customer_email, ''))),
      GREATEST(0, COALESCE(p_discount_minor, 0)), upper(COALESCE(p_currency, 'NGN')), 'reserved'
    )
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN QUERY SELECT true, NULL::TEXT;
END $$;

REVOKE ALL ON FUNCTION public.consume_discount_code_v2(UUID, UUID, TEXT, UUID, BIGINT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_discount_code_v2(UUID, UUID, TEXT, UUID, BIGINT, TEXT) TO service_role;

CREATE OR REPLACE FUNCTION public.mark_cart_recovered(
  p_tenant_id UUID,
  p_cart_id UUID,
  p_order_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_cart_id IS NULL OR p_order_id IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.carts
  SET
    recovery_status = 'recovered',
    recovered_at = COALESCE(recovered_at, now()),
    recovered_order_id = p_order_id,
    updated_at = now()
  WHERE id = p_cart_id
    AND tenant_id = p_tenant_id
    AND recovery_status IN ('abandoned', 'reminder_sent', 'active');
END $$;

REVOKE ALL ON FUNCTION public.mark_cart_recovered(UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_cart_recovered(UUID, UUID, UUID) TO service_role;

-- ------------------------------------------------------------------------------
-- 8. Expand record_tenant_audit_event allowlist for Phase 10 actions
-- ------------------------------------------------------------------------------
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
    'shipping.method_deleted',
    'discount.saved',
    'discount.deleted',
    'tax.settings_updated',
    'customer.updated',
    'marketing.settings_updated',
    'marketing.campaign_saved',
    'marketing.campaign_dispatched',
    'marketing.cart_recovery_generated'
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

REVOKE ALL ON FUNCTION public.record_tenant_audit_event(UUID, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_tenant_audit_event(UUID, TEXT, TEXT, TEXT, JSONB) TO authenticated;
