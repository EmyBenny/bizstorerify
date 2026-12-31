import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { isSupabaseConfigured } from "@/config/env";
import {
  computeOrderTotals,
  formatOrderNumber,
  type DiscountRuleInput,
  type ShippingRuleInput,
  type TaxRuleInput,
} from "@/lib/commerce/calculations";
import type { CurrencyCode } from "@/lib/money";
import { resolveMerchantPaystack } from "@/lib/payments/merchant-config";
import { isSingleHostEnvironment, normalizeHostname } from "@/lib/security/headers";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { checkoutSubmitSchema } from "@/modules/commerce/schemas";
import {
  getCartCookieName,
  hashCartToken,
  hashLookupToken,
  loadValidatedCart,
  resolveStorefrontTenantByKey,
} from "@/modules/commerce/service";

function getClientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw).trim().toLowerCase();
  } catch {
    return "";
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ tenantKey: string }> },
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Store backend is not configured." }, { status: 503 });
  }

  const rl = await checkRateLimit("checkout", getClientIp(req), 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many checkout attempts. Please wait a minute and try again." },
      { status: 429 },
    );
  }

  const { tenantKey } = await context.params;
  const decodedKey = safeDecode(tenantKey);
  const tenant = await resolveStorefrontTenantByKey(decodedKey);
  if (!tenant) {
    return NextResponse.json({ error: "Store not found." }, { status: 404 });
  }

  if (tenant.availability !== "live") {
    return NextResponse.json(
      { error: "Checkout is unavailable while this store is not live." },
      { status: 403 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = checkoutSubmitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Please check your checkout details and try again.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const cookieStore = await cookies();
  const rawCartToken = cookieStore.get(getCartCookieName(decodedKey))?.value ?? null;
  const sessionTokenHash = rawCartToken ? hashCartToken(rawCartToken) : null;

  let authUserId: string | null = null;
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    authUserId = user?.id ?? null;
  } catch {
    authUserId = null;
  }

  const cart = await loadValidatedCart({
    tenantId: tenant.tenantId,
    currency: tenant.currency,
    sessionTokenHash,
    authUserId,
  });

  if (cart.items.length === 0) {
    return NextResponse.json({ error: "Your cart is empty." }, { status: 400 });
  }

  const unavailableItem = cart.items.find((i) => !i.available);
  if (unavailableItem) {
    return NextResponse.json(
      { error: `${unavailableItem.product_name} is no longer available in the requested quantity.` },
      { status: 409 },
    );
  }

  if (cart.has_physical_items) {
    if (!parsed.data.addressLine1 || !parsed.data.city) {
      return NextResponse.json(
        { error: "Shipping address and city are required for physical items." },
        { status: 400 },
      );
    }
    if (!parsed.data.shippingMethodId) {
      return NextResponse.json({ error: "Please select a shipping method." }, { status: 400 });
    }
  }

  const admin = createSupabaseAdminClient();

  // Check idempotency key to prevent duplicate orders on double-submit
  if (parsed.data.idempotencyKey) {
    const { data: existingOrder } = await admin
      .from("orders")
      .select("id, order_number, total_minor, currency, payment_status")
      .eq("tenant_id", tenant.tenantId)
      .eq("idempotency_key", parsed.data.idempotencyKey)
      .maybeSingle();

    if (existingOrder) {
      return NextResponse.json({
        duplicate: true,
        orderNumber: String(existingOrder.order_number),
        totalMinor: String(existingOrder.total_minor),
        currency: String(existingOrder.currency),
        paymentStatus: String(existingOrder.payment_status),
      });
    }
  }

  // Load shipping, tax, and discount strictly from server DB
  let shippingRule: ShippingRuleInput | null = null;
  let shippingMethodName = "Digital Delivery";
  if (cart.has_physical_items && parsed.data.shippingMethodId) {
    const { data: ship } = await admin
      .from("shipping_methods")
      .select("id, name, method_type, amount_minor, min_order_minor, zone_country_codes, is_active")
      .eq("tenant_id", tenant.tenantId)
      .eq("id", parsed.data.shippingMethodId)
      .maybeSingle();

    if (ship) {
      shippingMethodName = String(ship.name);
      shippingRule = {
        methodType: ship.method_type as ShippingRuleInput["methodType"],
        amountMinor: BigInt(String(ship.amount_minor ?? 0)),
        minOrderMinor: BigInt(String(ship.min_order_minor ?? 0)),
        zoneCountryCodes: Array.isArray(ship.zone_country_codes)
          ? ship.zone_country_codes.map(String)
          : [],
        isActive: Boolean(ship.is_active),
      };
    }
  }

  const { data: taxRow } = await admin
    .from("tax_settings")
    .select("is_enabled, rate_bps, prices_include_tax")
    .eq("tenant_id", tenant.tenantId)
    .maybeSingle();

  const taxRule: TaxRuleInput | null = taxRow
    ? {
        isEnabled: Boolean(taxRow.is_enabled),
        rateBps: Number(taxRow.rate_bps ?? 0),
        pricesIncludeTax: Boolean(taxRow.prices_include_tax),
      }
    : null;

  // Load product category IDs for category-scoped coupon evaluation
  const { data: cartProductCats } = await admin
    .from("products")
    .select("id, category_id")
    .eq("tenant_id", tenant.tenantId)
    .in(
      "id",
      cart.items.map((i) => i.product_id),
    );
  const categoryByProductId = new Map<string, string | null>(
    (cartProductCats ?? []).map((p) => [
      String(p.id),
      p.category_id ? String(p.category_id) : null,
    ]),
  );

  let discountRule: DiscountRuleInput | null = null;
  let appliedDiscountId: string | null = null;
  if (parsed.data.discountCode.trim()) {
    const code = parsed.data.discountCode.trim().toUpperCase();
    const { data: disc } = await admin
      .from("discount_codes")
      .select(
        "id, code, discount_type, value_amount, currency, min_purchase_minor, max_discount_minor, max_uses, used_count, starts_at, expires_at, is_active, applies_to, applicable_product_ids, applicable_category_ids",
      )
      .eq("tenant_id", tenant.tenantId)
      .eq("code", code)
      .maybeSingle();

    if (!disc) {
      return NextResponse.json({ error: "Discount code not found." }, { status: 400 });
    }
    appliedDiscountId = String(disc.id);
    discountRule = {
      code: String(disc.code),
      discountType: disc.discount_type as "percentage" | "fixed",
      valueAmount: BigInt(String(disc.value_amount ?? 0)),
      currency: String(disc.currency ?? tenant.currency),
      minPurchaseMinor: BigInt(String(disc.min_purchase_minor ?? 0)),
      maxDiscountMinor:
        disc.max_discount_minor !== null && disc.max_discount_minor !== undefined
          ? BigInt(String(disc.max_discount_minor))
          : null,
      maxUses: disc.max_uses !== null && disc.max_uses !== undefined ? Number(disc.max_uses) : null,
      usedCount: Number(disc.used_count ?? 0),
      startsAt: disc.starts_at ? String(disc.starts_at) : null,
      expiresAt: disc.expires_at ? String(disc.expires_at) : null,
      isActive: Boolean(disc.is_active),
      appliesTo:
        disc.applies_to === "products" || disc.applies_to === "categories"
          ? disc.applies_to
          : "all",
      applicableProductIds: Array.isArray(disc.applicable_product_ids)
        ? disc.applicable_product_ids.map(String)
        : [],
      applicableCategoryIds: Array.isArray(disc.applicable_category_ids)
        ? disc.applicable_category_ids.map(String)
        : [],
    };
  }

  const totals = computeOrderTotals({
    lines: cart.items.map((item) => ({
      unitPriceMinor: BigInt(item.unit_price_minor),
      quantity: item.quantity,
      productId: item.product_id,
      categoryId: categoryByProductId.get(item.product_id) ?? null,
    })),
    currency: tenant.currency,
    countryCode: parsed.data.countryCode,
    hasPhysicalItems: cart.has_physical_items,
    discountRule,
    shippingRule,
    taxRule,
  });

  if (!totals.discountValid) {
    return NextResponse.json({ error: totals.discountReason || "Invalid discount code." }, { status: 400 });
  }
  if (!totals.shippingValid) {
    return NextResponse.json({ error: totals.shippingReason || "Invalid shipping method." }, { status: 400 });
  }

  // Enforce explicit online payment readiness check (no silent pooling, honest message)
  const paystack =
    totals.totalMinor > 0n ? await resolveMerchantPaystack(tenant.tenantId, totals.totalMinor) : null;
  if (totals.totalMinor > 0n && !paystack) {
    return NextResponse.json(
      { error: "Online payment is not yet configured for this store." },
      { status: 503 },
    );
  }

  // Upsert customer record for this tenant without overwriting saved address on digital-only orders
  const normalizedEmail = parsed.data.customerEmail.toLowerCase();
  const customerPayload: Record<string, unknown> = {
    tenant_id: tenant.tenantId,
    auth_user_id: authUserId,
    email: normalizedEmail,
    first_name: parsed.data.firstName,
    last_name: parsed.data.lastName,
    phone: parsed.data.phone,
  };
  if (cart.has_physical_items) {
    customerPayload.default_address_json = {
      line1: parsed.data.addressLine1,
      line2: parsed.data.addressLine2,
      city: parsed.data.city,
      state: parsed.data.state,
      postal_code: parsed.data.postalCode,
      country_code: parsed.data.countryCode,
    };
  }
  const { data: customer, error: customerErr } = await admin
    .from("customers")
    .upsert(customerPayload, { onConflict: "tenant_id,email" })
    .select("id")
    .single();

  if (customerErr) {
    return NextResponse.json({ error: "Could not save customer details." }, { status: 500 });
  }

  const orderNumber = formatOrderNumber(crypto.randomBytes(3).toString("hex"));
  const lookupToken = crypto.randomBytes(24).toString("base64url");
  const reservationExpiresAt = new Date(Date.now() + 30 * 60_000).toISOString();

  const { data: order, error: orderErr } = await admin
    .from("orders")
    .insert({
      tenant_id: tenant.tenantId,
      store_id: tenant.storeId,
      customer_id: customer?.id ?? null,
      auth_user_id: authUserId,
      order_number: orderNumber,
      lookup_token_hash: hashLookupToken(lookupToken),
      idempotency_key: parsed.data.idempotencyKey || null,
      customer_email: parsed.data.customerEmail.toLowerCase(),
      customer_first_name: parsed.data.firstName,
      customer_last_name: parsed.data.lastName,
      customer_phone: parsed.data.phone,
      shipping_address_json: {
        line1: parsed.data.addressLine1,
        line2: parsed.data.addressLine2,
        city: parsed.data.city,
        state: parsed.data.state,
        postal_code: parsed.data.postalCode,
        country_code: parsed.data.countryCode,
      },
      delivery_instructions: parsed.data.deliveryInstructions || null,
      shipping_method_id: parsed.data.shippingMethodId || null,
      shipping_method_name: shippingMethodName,
      discount_code: discountRule ? discountRule.code : null,
      currency: tenant.currency,
      subtotal_minor: totals.subtotalMinor.toString(),
      discount_minor: totals.discountMinor.toString(),
      shipping_minor: totals.shippingMinor.toString(),
      tax_minor: totals.taxMinor.toString(),
      total_minor: totals.totalMinor.toString(),
      payment_status: "pending",
      fulfilment_status: "unfulfilled",
      reservation_expires_at: reservationExpiresAt,
      recovery_cart_id: cart.cart_id ?? null,
    })
    .select("id")
    .single();

  if (orderErr || !order?.id) {
    return NextResponse.json({ error: "Could not create order right now." }, { status: 500 });
  }

  const orderId = String(order.id);

  // Atomically reserve inventory for every physical item before charging
  for (const item of cart.items) {
    const { data: reservedOk, error: resErr } = await admin.rpc("reserve_inventory_for_order", {
      p_tenant_id: tenant.tenantId,
      p_order_id: orderId,
      p_product_id: item.product_id,
      p_variant_id: item.variant_id,
      p_quantity: item.quantity,
      p_expires_at: reservationExpiresAt,
    });

    if (resErr || !reservedOk) {
      await admin.rpc("release_order_reservation", {
        p_order_id: orderId,
        p_reason: "Insufficient stock during checkout",
      });
      await admin.from("orders").delete().eq("id", orderId);
      return NextResponse.json(
        { error: `${item.product_name} just ran out of available stock.` },
        { status: 409 },
      );
    }
  }

  // Atomically consume discount code usage with per-customer limit check & redemption log
  if (appliedDiscountId) {
    const { data: discRows, error: discErr } = await admin.rpc("consume_discount_code_v2", {
      p_tenant_id: tenant.tenantId,
      p_discount_id: appliedDiscountId,
      p_customer_email: normalizedEmail,
      p_order_id: orderId,
      p_discount_minor: Number(totals.discountMinor),
      p_currency: tenant.currency,
    });
    const discRow = Array.isArray(discRows) ? discRows[0] : discRows;
    const discOk = Boolean(discRow?.ok);
    if (discErr || !discOk) {
      await admin.rpc("release_order_reservation", {
        p_order_id: orderId,
        p_reason: "Discount code limit reached during checkout",
      });
      await admin.from("orders").delete().eq("id", orderId);
      return NextResponse.json(
        {
          error:
            discRow?.reason ||
            "That discount code is no longer available or reached its usage limit.",
        },
        { status: 409 },
      );
    }
  }

  // Insert immutable order item snapshots
  const { data: productMeta } = await admin
    .from("products")
    .select("id, sku, digital_download_limit, digital_expiry_days")
    .in(
      "id",
      cart.items.map((i) => i.product_id),
    );
  const metaMap = new Map((productMeta ?? []).map((p) => [String(p.id), p]));

  const { error: itemsErr } = await admin.from("order_items").insert(
    cart.items.map((item) => {
      const meta = metaMap.get(item.product_id);
      return {
        tenant_id: tenant.tenantId,
        order_id: orderId,
        product_id: item.product_id,
        variant_id: item.variant_id,
        product_type: item.product_type,
        product_name_snapshot: item.product_name,
        variant_title_snapshot: item.variant_title,
        sku_snapshot: meta?.sku ? String(meta.sku) : null,
        image_path_snapshot: item.image_path,
        unit_price_minor: item.unit_price_minor,
        quantity: item.quantity,
        line_total_minor: item.line_total_minor,
        digital_download_limit: meta?.digital_download_limit ?? null,
        digital_expiry_days: meta?.digital_expiry_days ?? null,
      };
    }),
  );

  if (itemsErr) {
    await admin.rpc("release_order_reservation", {
      p_order_id: orderId,
      p_reason: "Order line item creation failed",
    });
    if (discountRule?.code) {
      await admin.rpc("release_discount_code_usage", {
        p_tenant_id: tenant.tenantId,
        p_code: discountRule.code,
      });
    }
    await admin.from("orders").delete().eq("id", orderId);
    return NextResponse.json({ error: "Could not save order items." }, { status: 500 });
  }

  await admin.from("order_events").insert({
    tenant_id: tenant.tenantId,
    order_id: orderId,
    event_type: "order.created",
    summary: `Order ${orderNumber} placed.`,
    actor_type: authUserId ? "merchant_user" : "system",
    actor_id: authUserId,
  });

  // Handle 100% discounted (zero-total) orders safely
  if (totals.totalMinor === 0n) {
    const zeroRef = `sp_free_${orderNumber}_${crypto.randomBytes(4).toString("hex")}`;
    const { error: freePayErr } = await admin.from("payments").insert({
      tenant_id: tenant.tenantId,
      order_id: orderId,
      provider: "internal_free",
      provider_reference: zeroRef,
      payment_mode: "unconfigured",
      amount_minor: "0",
      currency: tenant.currency,
      status: "pending",
    });
    if (freePayErr) {
      await admin.rpc("release_order_reservation", {
        p_order_id: orderId,
        p_reason: "Zero-total payment record failed",
      });
      if (discountRule?.code) {
        await admin.rpc("release_discount_code_usage", {
          p_tenant_id: tenant.tenantId,
          p_code: discountRule.code,
        });
      }
      return NextResponse.json({ error: "Could not complete free order." }, { status: 500 });
    }
    const { error: commitFreeErr } = await admin.rpc("commit_verified_order_payment", {
      p_order_id: orderId,
      p_provider_reference: zeroRef,
      p_provider_transaction_id: zeroRef,
      p_amount_minor: 0,
      p_currency: tenant.currency,
      p_fees_minor: 0,
      p_channel: "discount",
      p_paid_at: new Date().toISOString(),
      p_gateway_summary: "Covered by discount code",
    });
    if (commitFreeErr) {
      return NextResponse.json({ error: "Could not finalize free order." }, { status: 500 });
    }

    if (cart.cart_id) {
      await admin.rpc("mark_cart_recovered", {
        p_tenant_id: tenant.tenantId,
        p_cart_id: cart.cart_id,
        p_order_id: orderId,
      });
      await admin.from("cart_items").delete().eq("cart_id", cart.cart_id);
    }

    return NextResponse.json({
      orderNumber,
      lookupToken,
      paymentRequired: false,
      totalMinor: "0",
      currency: tenant.currency,
    });
  }

  const paymentReference = `sp_${orderNumber}_${crypto.randomBytes(5).toString("hex")}`;
  const rawHost = req.headers.get("host");
  const cleanHost = normalizeHostname(rawHost);
  const singleHost = isSingleHostEnvironment(rawHost);
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || (singleHost ? "http" : "https");
  const callbackQuery = `ref=${encodeURIComponent(paymentReference)}&order=${encodeURIComponent(orderNumber)}&token=${encodeURIComponent(lookupToken)}`;
  const callbackUrl = singleHost
    ? `${(process.env.NEXT_PUBLIC_BIZSTORERIFY_URL?.replace(/\/$/, "") || req.nextUrl.origin)}/sites/${encodeURIComponent(decodedKey)}/checkout/callback?${callbackQuery}`
    : `${proto}://${cleanHost}/checkout/callback?${callbackQuery}`;

  const { error: payInsertErr } = await admin.from("payments").insert({
    tenant_id: tenant.tenantId,
    order_id: orderId,
    provider: "paystack",
    provider_reference: paymentReference,
    payment_mode: paystack!.mode,
    amount_minor: totals.totalMinor.toString(),
    currency: tenant.currency,
    status: "pending",
  });

  if (payInsertErr) {
    await admin.rpc("release_order_reservation", {
      p_order_id: orderId,
      p_reason: "Payment record creation failed",
    });
    if (discountRule?.code) {
      await admin.rpc("release_discount_code_usage", {
        p_tenant_id: tenant.tenantId,
        p_code: discountRule.code,
      });
    }
    return NextResponse.json({ error: "Could not initialize order payment." }, { status: 500 });
  }

  let initialized;
  try {
    initialized = await paystack!.provider.initializeCharge({
      reference: paymentReference,
      amountMinor: totals.totalMinor,
      currency: tenant.currency as CurrencyCode,
      customerEmail: parsed.data.customerEmail.toLowerCase(),
      callbackUrl,
      metadata: {
        order_id: orderId,
        order_number: orderNumber,
        tenant_id: tenant.tenantId,
      },
    });
  } catch {
    await admin.rpc("release_order_reservation", {
      p_order_id: orderId,
      p_reason: "Paystack session initialization failed",
    });
    if (discountRule?.code) {
      await admin.rpc("release_discount_code_usage", {
        p_tenant_id: tenant.tenantId,
        p_code: discountRule.code,
      });
    }
    await admin.from("orders").update({ payment_status: "failed", fulfilment_status: "cancelled" }).eq("id", orderId);
    await admin.from("payments").update({ status: "failed" }).eq("provider_reference", paymentReference);
    return NextResponse.json(
      { error: "Could not start payment session. Please try again." },
      { status: 502 },
    );
  }

  await admin
    .from("payments")
    .update({ access_code: initialized.accessCode, status: "processing" })
    .eq("provider_reference", paymentReference);
  await admin.from("orders").update({ payment_status: "processing" }).eq("id", orderId);

  // Clear cart items after successful order + reservation + Paystack session init
  if (cart.cart_id) {
    await admin.from("cart_items").delete().eq("cart_id", cart.cart_id);
  }

  return NextResponse.json({
    orderNumber,
    lookupToken,
    paymentRequired: true,
    reference: paymentReference,
    authorizationUrl: initialized.authorizationUrl,
    totalMinor: totals.totalMinor.toString(),
    currency: tenant.currency,
  });
}
