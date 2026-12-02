 export interface RestaurantDetailsPayload {
  outletName: string;
  address: string;
  gstNumber?: string;
  contactNumber: string;
}

export interface BillingSettingsPayload {
  gstEnabled: boolean;
  gstPercentage: number;
  invoicePrefix: string;
  invoiceFooter?: string;
  receiptTemplate: string;
}

export interface RestaurantTablePayload {
  tableName: string;
  capacity: number;
}

export interface RestaurantTable {
  id: number;
  tableName: string;
  capacity: number;
  status: string;
  currentPosOrderId?: number;
}

 export interface FranchiseProduct {
  id: number;
  materialId?: number;
  name: string;
  category: string;
  brand?: string;
  sellingPrice: number;
  isAvailable: boolean;
  unitsPerPacket?: number;
  piecesPerPlate?: number;
  stockPieces?: number;
  stockUpdatedAt?: string;
  stockProductId?: number;
  lowStockThreshold?: number;
  isRawStockProduct?: boolean;
  // Hindi overrides for menu data — empty means "show English".
  nameHi?: string | null;
  categoryHi?: string | null;
  // Stock of the product that is actually consumed (this product, or its mapped stockProduct).
  effectiveStockPieces?: number;
  // Step-based options; only present when the product has option steps.
  optionGroups?: ProductOptionGroup[];
} 

// ─── PRODUCT OPTIONS (step-based choices) ───────────────────────────
// A group with parentOptionId is shown only after that option is chosen.
export interface ProductOption {
  id: number;
  groupId: number;
  label: string;
  labelHi?: string | null;
  priceDelta: number;
  sortOrder: number;
  active: boolean;
}

export interface ProductOptionGroup {
  id: number;
  productId: number;
  title: string;
  titleHi?: string | null;
  sortOrder: number;
  required: boolean;
  parentOptionId?: number | null;
  options: ProductOption[];
}

export interface ProductOptionGroupPayload {
  title: string;
  titleHi?: string | null;
  required: boolean;
  parentOptionId?: number | null;
}

export interface ProductOptionPayload {
  label: string;
  labelHi?: string | null;
  priceDelta: number;
  active: boolean;
}

 export interface UpdateFranchiseProductPayload {
  sellingPrice?: number;
  isAvailable?: boolean;
  piecesPerPlate?: number;
  lowStockThreshold?: number;
  unitsPerPacket?: number;
  stockProductId?: number | null;
  isRawStockProduct?: boolean;
  nameHi?: string | null;
  categoryHi?: string | null;
}

 export interface CreateFranchiseProductPayload {
  name: string;
  category?: string;
  sellingPrice: number;
  piecesPerPlate?: number;
  unitsPerPacket?: number;
  stockPieces?: number;
  lowStockThreshold?: number;
  stockProductId?: number | null;
  nameHi?: string | null;
  categoryHi?: string | null;
}

 export interface AddStockPayload {
  packets: number;
}

export interface StockHistoryEntry {
  id: number;
  productId: number;
  date: string;
  quantityPieces: number;
  note?: string;
  createdAt?: string;
}
 // Billing cart line item — built from a real FranchiseProduct, never mock data.
// materialId is optional — franchise-created products (no admin Material link) won't have one.
// sellingPrice is the unit price including the price deltas of the chosen options.
// The same product with different choices is a separate line (different lineKey).
export interface CartItem {
  lineKey: string;
  productId: number;
  materialId?: number;
  name: string;
  nameHi?: string | null;
  category: string;
  sellingPrice: number;
  quantity: number;
  optionIds: number[];
  optionPath: CartOptionSelection[];
  // Stock tracking: the product whose stock is consumed and pieces used per plate.
  stockOwnerId: number;
  piecesPerPlate: number;
}

export interface CartOptionSelection {
  optionId: number;
  label: string;
  labelHi?: string | null;
}

// ─── BILLING: Customer Selection ───────────────────────────────────
export type CustomerType = 'WALK_IN' | 'EXISTING' | 'NEW';

export interface CustomerSuggestion {
  customerName: string;
  customerPhone: string;
}

export interface BillingCustomer {
  customerType: CustomerType;
  customerName: string;
  customerPhone: string;
}
export type OrderType = 'DINE_IN' | 'TAKE_AWAY' | 'DELIVERY';
// ─── BILLING: Payment Method ───────────────────────────────────────
export type PaymentMethod = 'CASH' | 'UPI' | 'CARD';

// ─── BILLING: Checkout / Payment ────────────────────────────────────
export interface PosCheckoutItem {
  productId: number;
  quantity: number;
  // Chosen option ids, in step order. Omitted / empty for products without options.
  optionIds?: number[];
}

 export interface PosCheckoutPayload {
  items: PosCheckoutItem[];
  customerType: CustomerType;
  customerName: string;
  customerPhone: string;
  orderType: OrderType;
  paymentMethod: PaymentMethod;
  discountPercent: number;
  referenceNumber?: string;
  notes?: string;
  deviceNumber: string;
}

export interface PosOrderItemResult {
  productId: number;
  name: string;
  nameHi?: string | null;
  quantity: number;
  priceAtSale: number;
  lineTotal: number;
  // Chosen option labels joined with " - ", e.g. "Kurkure - Peri Peri".
  optionSummary?: string | null;
  optionSummaryHi?: string | null;
}

 
 export interface PosOrderResponse {
  id: number;
  invoiceNumber: string;
  orderType: OrderType;
  customerType: CustomerType;
  customerName: string;
  customerPhone: string;
  paymentMethod: PaymentMethod;
  status: string;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  billDateTime: string;
  deviceNumber: string;
  items: PosOrderItemResult[];
}