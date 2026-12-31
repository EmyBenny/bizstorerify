-- ==============================================================================
-- Bizstorerify Migration 0011: Phase 6 Hardening & Atomic Commerce RPCs
-- Additive fixes for discount concurrency, digital download atomicity,
-- atomic refund accounting, expiry cleanup, and audit event allowlist.
-- ==============================================================================

-- 1. Atomic discount code consumption (prevents exceeding max_uses under concurrency)
CREATE OR REPLACE FUNCTION public.consume_discount_code(
  p_tenant_id UUID,
  p_discount_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_disc public.discount_codes%ROWTYPE;
BEGIN
  SELECT * INTO v_disc
  FROM public.discount_codes
  WHERE id = p_discount_id AND tenant_id = p_tenant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF NOT v_disc.is_active THEN
    RETURN false;
  END IF;

  IF v_disc.starts_at IS NOT NULL AND v_disc.starts_at > now() THEN
    RETURN false;
  END IF;

  IF v_disc.expires_at IS NOT NULL AND v_disc.expires_at < now() THEN
    RETURN false;
  END IF;

  IF v_disc.max_uses IS NOT NULL AND v_disc.used_count >= v_disc.max_uses THEN
    RETURN false;
  END IF;

  UPDATE public.discount_codes
  SET used_count = used_count + 1, updated_at = now()
  WHERE id = v_disc.id;

  RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.consume_discount_code(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_discount_code(UUID, UUID) TO service_role;

-- 2. Atomic discount usage release (used on payment init failure, charge.failed, expiry, or cancel)
CREATE OR REPLACE FUNCTION public.release_discount_code_usage(
  p_tenant_id UUID,
  p_code TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_code IS NULL OR btrim(p_code) = '' THEN
    RETURN;
  END IF;

  UPDATE public.discount_codes
  SET used_count = GREATEST(0, used_count - 1), updated_at = now()
  WHERE tenant_id = p_tenant_id AND upper(code) = upper(btrim(p_code));
END $$;

REVOKE ALL ON FUNCTION public.release_discount_code_usage(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_discount_code_usage(UUID, TEXT) TO service_role;

-- 3. Atomic digital download verification & counter increment (prevents concurrent limit bypass)
CREATE OR REPLACE FUNCTION public.consume_digital_download(
  p_token_hash TEXT
)
RETURNS TABLE (
  status TEXT,
  entitlement_id UUID,
  storage_path TEXT,
  file_name TEXT,
  download_count INTEGER,
  download_limit INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ent public.digital_entitlements%ROWTYPE;
  v_payment_status public.order_payment_status;
  v_storage_path TEXT;
  v_file_name TEXT;
BEGIN
  SELECT * INTO v_ent
  FROM public.digital_entitlements
  WHERE access_token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::TEXT, NULL::UUID, NULL::TEXT, NULL::TEXT, 0, NULL::INTEGER;
    RETURN;
  END IF;

  SELECT o.payment_status INTO v_payment_status
  FROM public.orders o
  WHERE o.id = v_ent.order_id;

  IF v_payment_status IS NULL OR v_payment_status NOT IN ('paid', 'partially_refunded') THEN
    RETURN QUERY SELECT 'unpaid'::TEXT, v_ent.id, NULL::TEXT, NULL::TEXT, v_ent.download_count, v_ent.download_limit;
    RETURN;
  END IF;

  IF v_ent.revoked_at IS NOT NULL THEN
    RETURN QUERY SELECT 'revoked'::TEXT, v_ent.id, NULL::TEXT, NULL::TEXT, v_ent.download_count, v_ent.download_limit;
    RETURN;
  END IF;

  IF v_ent.expires_at IS NOT NULL AND v_ent.expires_at < now() THEN
    RETURN QUERY SELECT 'expired'::TEXT, v_ent.id, NULL::TEXT, NULL::TEXT, v_ent.download_count, v_ent.download_limit;
    RETURN;
  END IF;

  IF v_ent.download_limit IS NOT NULL AND v_ent.download_count >= v_ent.download_limit THEN
    RETURN QUERY SELECT 'limit_reached'::TEXT, v_ent.id, NULL::TEXT, NULL::TEXT, v_ent.download_count, v_ent.download_limit;
    RETURN;
  END IF;

  SELECT da.storage_path, da.file_name INTO v_storage_path, v_file_name
  FROM public.digital_assets da
  WHERE da.id = v_ent.digital_asset_id;

  IF v_storage_path IS NULL THEN
    RETURN QUERY SELECT 'asset_missing'::TEXT, v_ent.id, NULL::TEXT, NULL::TEXT, v_ent.download_count, v_ent.download_limit;
    RETURN;
  END IF;

  UPDATE public.digital_entitlements
  SET download_count = public.digital_entitlements.download_count + 1
  WHERE id = v_ent.id;

  RETURN QUERY SELECT 'ok'::TEXT, v_ent.id, v_storage_path, v_file_name, v_ent.download_count + 1, v_ent.download_limit;
END $$;

REVOKE ALL ON FUNCTION public.consume_digital_download(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_digital_download(TEXT) TO service_role;

-- 4. Atomic refund accounting RPC (prevents concurrent double-refunds exceeding total_minor)
CREATE OR REPLACE FUNCTION public.record_order_refund(
  p_tenant_id UUID,
  p_order_id UUID,
  p_payment_id UUID,
  p_provider_refund_ref TEXT,
  p_amount_minor BIGINT,
  p_currency TEXT,
  p_reason TEXT,
  p_status TEXT,
  p_initiated_by UUID
)
RETURNS TABLE (
  is_full_refund BOOLEAN,
  new_refunded_minor BIGINT,
  payment_status public.order_payment_status
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_payment public.payments%ROWTYPE;
  v_new_order_refunded BIGINT;
  v_new_pay_refunded BIGINT;
  v_full BOOLEAN;
  v_next_status public.order_payment_status;
BEGIN
  IF p_amount_minor <= 0 THEN
    RAISE EXCEPTION 'Refund amount must be positive' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id AND tenant_id = p_tenant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_payment
  FROM public.payments
  WHERE id = p_payment_id AND order_id = p_order_id AND tenant_id = p_tenant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_order.refunded_minor + p_amount_minor > v_order.total_minor THEN
    RAISE EXCEPTION 'Refund exceeds remaining refundable order balance' USING ERRCODE = '22023';
  END IF;

  v_new_order_refunded := v_order.refunded_minor + p_amount_minor;
  v_new_pay_refunded := v_payment.refunded_minor + p_amount_minor;
  v_full := v_new_order_refunded >= v_order.total_minor;
  v_next_status := CASE WHEN v_full THEN 'refunded'::public.order_payment_status ELSE 'partially_refunded'::public.order_payment_status END;

  INSERT INTO public.payment_refunds (
    tenant_id, order_id, payment_id, provider_refund_ref,
    amount_minor, currency, reason, status, initiated_by
  )
  VALUES (
    p_tenant_id, p_order_id, p_payment_id, p_provider_refund_ref,
    p_amount_minor, upper(p_currency), NULLIF(btrim(COALESCE(p_reason, '')), ''),
    CASE WHEN p_status IN ('pending', 'processed', 'failed') THEN p_status ELSE 'pending' END,
    p_initiated_by
  );

  UPDATE public.payments
  SET
    refunded_minor = v_new_pay_refunded,
    status = v_next_status,
    updated_at = now()
  WHERE id = v_payment.id;

  UPDATE public.orders
  SET
    refunded_minor = v_new_order_refunded,
    payment_status = v_next_status,
    updated_at = now()
  WHERE id = v_order.id;

  IF v_full THEN
    UPDATE public.digital_entitlements
    SET revoked_at = now()
    WHERE order_id = v_order.id AND revoked_at IS NULL;
  END IF;

  INSERT INTO public.order_events (
    tenant_id, order_id, event_type, summary, actor_type, actor_id, metadata_json
  )
  VALUES (
    p_tenant_id, p_order_id, 'payment.refund_initiated',
    'Refund initiated (' || p_provider_refund_ref || ').',
    'merchant_user', p_initiated_by,
    jsonb_build_object('amount_minor', p_amount_minor::text, 'status', p_status)
  );

  INSERT INTO public.audit_logs (
    tenant_id, actor_type, actor_id, action, resource_type, resource_id, after_json
  )
  VALUES (
    p_tenant_id, 'merchant_user', p_initiated_by,
    'payment.refund_initiated', 'order', p_order_id::text,
    jsonb_build_object('refund_ref', p_provider_refund_ref, 'amount_minor', p_amount_minor::text)
  );

  RETURN QUERY SELECT v_full, v_new_order_refunded, v_next_status;
END $$;

REVOKE ALL ON FUNCTION public.record_order_refund(UUID, UUID, UUID, TEXT, BIGINT, TEXT, TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_order_refund(UUID, UUID, UUID, TEXT, BIGINT, TEXT, TEXT, TEXT, UUID) TO service_role;

-- 5. Release expired order reservations AND any consumed discount code usage atomically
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
    SELECT id, tenant_id, discount_code FROM public.orders
    WHERE payment_status IN ('pending', 'processing')
      AND reservation_expires_at IS NOT NULL
      AND reservation_expires_at < now()
    FOR UPDATE SKIP LOCKED
  LOOP
    PERFORM public.release_order_reservation(v_order.id, 'Checkout reservation expired');
    IF v_order.discount_code IS NOT NULL THEN
      PERFORM public.release_discount_code_usage(v_order.tenant_id, v_order.discount_code);
    END IF;
    UPDATE public.orders
    SET payment_status = 'failed', fulfilment_status = 'cancelled', cancelled_at = COALESCE(cancelled_at, now()), updated_at = now()
    WHERE id = v_order.id;
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END $$;

REVOKE ALL ON FUNCTION public.release_expired_order_reservations() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_expired_order_reservations() TO service_role;

-- 6. Allow logging shipping/discount deletions in record_tenant_audit_event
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

REVOKE ALL ON FUNCTION public.record_tenant_audit_event(UUID, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_tenant_audit_event(UUID, TEXT, TEXT, TEXT, JSONB) TO authenticated;
