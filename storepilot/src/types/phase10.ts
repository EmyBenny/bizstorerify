export type DateRangePreset =
  | "today"
  | "yesterday"
  | "7d"
  | "30d"
  | "90d"
  | "this_month"
  | "prev_month"
  | "custom";

export interface DateRangeWindow {
  preset: DateRangePreset;
  fromIso: string; // YYYY-MM-DD (inclusive UTC)
  toIso: string; // YYYY-MM-DD (inclusive UTC)
  startMs: number;
  endMs: number; // exclusive end timestamp
  label: string;
}

export interface CurrencyFinancialSummary {
  currency: string;
  paidOrderCount: number;
  totalOrderCount: number;
  pendingOrderCount: number;
  failedOrderCount: number;
  grossSalesMinor: string; // item subtotals of paid/partially_refunded/refunded orders
  discountsMinor: string;
  refundsMinor: string;
  taxesMinor: string;
  shippingMinor: string;
  netSalesMinor: string; // gross - discounts - refunds (excludes tax & shipping so revenue != tax pass-through)
  totalCollectedMinor: string; // gross - discounts + shipping + tax (if added) - refunds
  averageOrderValueMinor: string;
  paymentFeesMinor: string | null; // null if no payment fees recorded
  cogsMinor: string | null; // null if no product cost data exists
  estimatedProfitMinor: string | null; // ONLY computed when COGS exists; never labels revenue as profit
  hasCompleteCostData: boolean;
  totalCustomers: number;
  newCustomers: number;
  returningCustomers: number;
}

export interface RevenueTrendPoint {
  date: string; // YYYY-MM-DD
  grossSalesMinor: string;
  netSalesMinor: string;
  refundsMinor: string;
  paidOrders: number;
}

export interface ProductPerformanceRow {
  productId: string;
  name: string;
  sku: string | null;
  categoryId: string | null;
  categoryName: string;
  currency: string;
  unitsSold: number;
  orderCount: number;
  revenueMinor: string;
  stockLevel: number | null;
  inventoryTurnoverPct: number | null; // unitsSold / (unitsSold + stockLevel) * 100 when physical stock tracked
  hasSales: boolean;
  status: string;
}

export interface CategoryPerformanceRow {
  categoryId: string | null;
  categoryName: string;
  currency: string;
  productCount: number;
  unitsSold: number;
  orderCount: number;
  revenueMinor: string;
}

export type CustomerSegment =
  | "new"
  | "returning"
  | "high_value"
  | "inactive"
  | "frequent_buyer";

export interface SegmentThresholds {
  highValueThresholdMinor: bigint;
  inactiveDaysThreshold: number;
  frequentBuyerMinOrders: number;
}

export interface EnrichedCustomerRecord {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  notes: string | null;
  tags: string[];
  marketingOptIn: boolean;
  marketingOptInAt: string | null;
  marketingUnsubscribedAt: string | null;
  whatsappOptIn: boolean;
  orderCount: number;
  currencyTotals: Record<string, string>;
  primaryCurrency: string;
  totalSpentMinor: string;
  averageOrderValueMinor: string;
  firstPurchaseAt: string | null;
  lastPurchaseAt: string | null;
  isReturning: boolean;
  segments: CustomerSegment[];
  createdAt: string;
}

export interface CustomerOrderHistoryItem {
  id: string;
  orderNumber: string;
  currency: string;
  totalMinor: string;
  refundedMinor: string;
  paymentStatus: string;
  fulfilmentStatus: string;
  discountCode: string | null;
  createdAt: string;
}

export interface ExtendedCouponRecord {
  id: string;
  tenantId: string;
  code: string;
  description: string | null;
  discountType: "percentage" | "fixed";
  valueAmount: string;
  currency: string;
  minPurchaseMinor: string;
  maxDiscountMinor: string | null;
  maxUses: number | null;
  perCustomerLimit: number | null;
  usedCount: number;
  appliesTo: "all" | "products" | "categories";
  applicableProductIds: string[];
  applicableCategoryIds: string[];
  allowStacking: boolean;
  startsAt: string | null;
  expiresAt: string | null;
  isActive: boolean;
  // Performance metrics from orders
  redemptionOrdersCount: number;
  totalDiscountGivenMinor: string;
  attributedRevenueMinor: string;
}

export type CartRecoveryStatus =
  | "active"
  | "abandoned"
  | "reminder_sent"
  | "recovered"
  | "expired";

export interface AbandonedCartRecord {
  id: string;
  customerEmail: string | null;
  itemCount: number;
  currency: string;
  estimatedSubtotalMinor: string;
  recoveryStatus: CartRecoveryStatus;
  abandonedAt: string | null;
  reminderSentAt: string | null;
  recoveredAt: string | null;
  recoveredOrderId: string | null;
  recoveredOrderNumber: string | null;
  lastActivityAt: string;
  hasRecoveryToken: boolean;
}

export type CampaignChannel = "email" | "whatsapp" | "social";
export type CampaignType =
  | "promotional"
  | "product_announcement"
  | "coupon_promo"
  | "abandoned_cart"
  | "announcement";
export type CampaignStatus =
  | "draft"
  | "scheduled"
  | "sending"
  | "sent"
  | "partial"
  | "failed"
  | "cancelled";
export type AudienceSegment =
  | "all_opted_in"
  | "new"
  | "returning"
  | "high_value"
  | "inactive"
  | "frequent_buyer"
  | "custom_tag";

export interface MarketingCampaignRecord {
  id: string;
  name: string;
  channel: CampaignChannel;
  campaignType: CampaignType;
  status: CampaignStatus;
  audienceSegment: AudienceSegment;
  audienceTag: string | null;
  subject: string | null;
  bodyText: string;
  whatsappTemplateName: string | null;
  discountCode: string | null;
  utmCampaign: string | null;
  scheduledAt: string | null;
  sentAt: string | null;
  recipientCount: number;
  deliveredCount: number;
  failedCount: number;
  lastError: string | null;
  createdAt: string;
}

export interface MarketingSettingsView {
  tenantId: string;
  abandonmentThresholdMinutes: number;
  highValueThresholdMinor: string;
  inactiveDaysThreshold: number;
  frequentBuyerMinOrders: number;
  emailSenderName: string | null;
  emailReplyTo: string | null;
  emailProviderConfigured: boolean;
  whatsappEnabled: boolean;
  whatsappPhoneNumberId: string | null;
  whatsappBusinessAccountId: string | null;
  whatsappTemplateName: string | null;
  whatsappHasAccessToken: boolean;
  whatsappConfigured: boolean;
  whatsappLastVerifiedAt: string | null;
  encryptionConfigured: boolean;
}
