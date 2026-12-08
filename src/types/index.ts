 export type UserRole = 'USER' | 'ADMIN' | 'KITCHEN' | 'SUPER_ADMIN';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
  status?: 'ACTIVE' | 'INACTIVE';
}

export interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
}

export interface LoginPayload {
  email: string;
  password: string;
  platform?: 'APP' | 'WEB'; // APP = Android app → long-lived login
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  role?: UserRole;
}

export interface AuthResponse {
  token: string;
  user: User;
}

 
export type OrderStatus = 
  | 'REQUESTED'
  | 'ACCEPTED'
  | 'ASSIGNED'
  | 'PREPARING'
  | 'READY'
  | 'APPROVAL_PENDING'
  | 'DISPATCHED'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'REJECTED';

 export interface OrderItem {
  id?: number;
  materialId: number;
  materialName: string;
  category?: string;
  brand?: string;
  quantity: number;
  priceAtOrder?: number;
  price?: number;
  lineTotal?: number;
  // Pieces in one packet (from the material)
  unitsPerPacket?: number;
}
export type PaymentStatus = 'PENDING' | 'PARTIAL' | 'PAID' | 'CONFIRMED';
export interface Order {
  id: string;
  userId?: string;
  userName?: string;
  userEmail?: string;
  kitchenId?: string;
  kitchenName?: string;
  status: OrderStatus;
  items: OrderItem[];
  totalAmount: number;
  orderNotes?: string;
  screenshotPath?: string;
  deliveryAddress?: string;
  driverName?: string;
  vehicleNumber?: string;
  estimatedDeliveryTime?: string;
  currentLocation?: string;
  createdAt: string;
  updatedAt?: string;
  paymentStatus?: PaymentStatus;
amountPaid?: number;
amountRemaining?: number;
  // WAREHOUSE when sent directly from warehouse stock; empty = kitchen flow
  fulfilledFrom?: string | null;
}

 
export interface CreateOrderPayload {
  orderNotes?: string; 
  items: {
    materialId: number;  
    quantity: number;
  }[];
}

export interface Kitchen {
  id: string;
  name: string;
  location: string;
  status: 'ACTIVE' | 'INACTIVE';
  assignedOrders?: number;
  createdAt: string;
}

export interface CreateKitchenPayload {
  name: string;
  location: string;
}

export interface CreateUserPayload {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  unit: string;
  image?: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface ApiError {
  message: string;
  status?: number;
}

export interface PaginationState {
  page: number;
  limit: number;
  total: number;
}

// ─── FRANCHISE WAREHOUSE ──────────────────────────────────────────
export interface FranchiseWarehouseStock {
  materialId: number;
  materialName: string;
  category?: string;
  unitsPerPacket: number;
  quantityPieces: number;      // remaining in warehouse
  fullPackets: number;
  loosePieces: number;
  totalInPieces: number;       // total bought
  totalToStorePieces: number;  // total sent to store
  avgPricePerPiece: number;    // B2C
  stockValue: number;
  updatedAt?: string;
}

export type FranchiseWarehouseTxnType = 'PURCHASE_IN' | 'TO_STORE' | 'ADJUSTMENT';

export interface FranchiseWarehouseTxn {
  id: number;
  type: FranchiseWarehouseTxnType;
  materialId: number;
  materialName: string;
  packets?: number | null;
  pieces: number;              // + in, - out
  pricePerPiece?: number | null;
  totalAmount?: number | null;
  orderId?: number | null;
  balanceAfter: number;
  note?: string | null;
  createdByName?: string | null;
  createdAt: string;
}

export interface DailyToStore {
  date: string;
  materialId: number;
  materialName: string;
  unitsPerPacket: number;
  pieces: number;
  fullPackets: number;
  loosePieces: number;
}

export interface TakeToStorePayload {
  materialId: number;
  unitType: 'PACKET' | 'PIECE';
  quantity: number;
  note?: string;
}

export interface FranchiseWarehouseAdjustPayload {
  materialId: number;
  pieces: number;
  note: string;
}