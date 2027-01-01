-- Restore least-privilege table grants for the authenticated role while keeping
-- ENABLE/FORCE ROW LEVEL SECURITY and all prior REVOKE protections intact.
-- Idempotent and safe even if optional later-phase tables are not yet created.

GRANT USAGE ON SCHEMA public TO anon, authenticated;

DO $$
DECLARE
  tbl TEXT;
  crud_tables TEXT[] := ARRAY[
    'tenants',
    'tenant_memberships',
    'tenant_invitations',
    'staff_permissions',
    'stores',
    'domains',
    'storefront_configs',
    'subscriptions',
    'categories',
    'products',
    'product_variants',
    'product_images',
    'digital_assets',
    'inventory_locations',
    'inventory_items',
    'inventory_reservations',
    'customers',
    'orders',
    'payments',
    'payment_refunds',
    'digital_entitlements',
    'shipping_methods',
    'tax_settings',
    'merchant_payment_settings',
    'discount_codes',
    'discount_redemptions',
    'analytics_events',
    'marketing_settings',
    'marketing_campaigns',
    'marketing_campaign_recipients'
  ];
  select_only_tables TEXT[] := ARRAY[
    'platform_settings',
    'reserved_subdomains',
    'subscription_plans',
    'platform_admins',
    'audit_logs',
    'subscription_payments',
    'subscription_invoices',
    'subscription_lifecycle_events'
  ];
  append_only_tables TEXT[] := ARRAY[
    'stock_movements',
    'order_items',
    'order_events',
    'domain_verification_attempts'
  ];
BEGIN
  FOREACH tbl IN ARRAY crud_tables LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated;', tbl);
    END IF;
  END LOOP;

  FOREACH tbl IN ARRAY select_only_tables LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT ON TABLE public.%I TO authenticated;', tbl);
    END IF;
  END LOOP;

  FOREACH tbl IN ARRAY append_only_tables LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT, INSERT ON TABLE public.%I TO authenticated;', tbl);
    END IF;
  END LOOP;

  IF to_regclass('public.user_profiles') IS NOT NULL THEN
    GRANT SELECT, UPDATE ON TABLE public.user_profiles TO authenticated;
  END IF;

  IF to_regclass('public.notifications') IS NOT NULL THEN
    GRANT SELECT, UPDATE ON TABLE public.notifications TO authenticated;
  END IF;

  IF to_regclass('public.subscription_plans') IS NOT NULL THEN
    GRANT SELECT ON TABLE public.subscription_plans TO anon;
  END IF;

  IF to_regclass('public.reserved_subdomains') IS NOT NULL THEN
    GRANT SELECT ON TABLE public.reserved_subdomains TO anon;
  END IF;

  -- Preserve strict column-level secret restriction on marketing_settings
  IF to_regclass('public.marketing_settings') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'marketing_settings'
        AND column_name = 'encrypted_whatsapp_token'
    ) THEN
      REVOKE SELECT (encrypted_whatsapp_token) ON public.marketing_settings FROM authenticated, anon;
    END IF;
  END IF;

  -- Ensure immutable / server-only tables remain strictly locked down
  IF to_regclass('public.audit_logs') IS NOT NULL THEN
    REVOKE UPDATE, DELETE, TRUNCATE ON public.audit_logs FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regclass('public.stock_movements') IS NOT NULL THEN
    REVOKE UPDATE, DELETE, TRUNCATE ON public.stock_movements FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regclass('public.order_items') IS NOT NULL THEN
    REVOKE UPDATE, DELETE, TRUNCATE ON public.order_items FROM anon, authenticated;
  END IF;
  IF to_regclass('public.order_events') IS NOT NULL THEN
    REVOKE UPDATE, DELETE, TRUNCATE ON public.order_events FROM anon, authenticated;
  END IF;
  IF to_regclass('public.domain_verification_attempts') IS NOT NULL THEN
    REVOKE UPDATE, DELETE, TRUNCATE ON public.domain_verification_attempts FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regclass('public.payment_webhook_events') IS NOT NULL THEN
    REVOKE ALL ON public.payment_webhook_events FROM anon, authenticated;
  END IF;
  IF to_regclass('public.carts') IS NOT NULL THEN
    REVOKE ALL ON public.carts FROM anon, authenticated;
  END IF;
  IF to_regclass('public.cart_items') IS NOT NULL THEN
    REVOKE ALL ON public.cart_items FROM anon, authenticated;
  END IF;
  IF to_regclass('public.subscription_payments') IS NOT NULL THEN
    REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.subscription_payments FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regclass('public.subscription_invoices') IS NOT NULL THEN
    REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.subscription_invoices FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regclass('public.subscription_lifecycle_events') IS NOT NULL THEN
    REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.subscription_lifecycle_events FROM PUBLIC, anon, authenticated;
  END IF;
END $$;
