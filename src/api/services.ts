 import apiClient from './client';

import {
  LoginPayload,
  RegisterPayload,
  AuthResponse,
  CreateOrderPayload,
  CreateKitchenPayload,
  CreateUserPayload,
  TakeToStorePayload,
  FranchiseWarehouseAdjustPayload,
} from '../types';

// ─── AUTH ─────────────────────────────────────────────────────────
export const authApi = {
  login: (data: LoginPayload) =>
    apiClient.post<AuthResponse>('/auth/login', data),

  register: (data: RegisterPayload) =>
    apiClient.post<AuthResponse>('/auth/register', data),
};

// ─── USER ORDERS ──────────────────────────────────────────────────
export const userApi = {
  getMyOrders: () =>
    apiClient.get('/orders'),

  createOrder: (data: CreateOrderPayload) =>
    apiClient.post('/orders', data),

  confirmDelivery: (orderId: string) =>
    apiClient.put(`/orders/${orderId}/confirm-delivery`),

  getOrderById: (orderId: string) =>
    apiClient.get(`/orders/${orderId}`),

  resubmitOrder: (data: CreateOrderPayload) =>
    apiClient.post('/orders/resubmit', data),

   getMinOrderAmount: () =>
    apiClient.get('/orders/min-amount'),

  uploadOrderScreenshot: (orderId: string | number, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.post(`/orders/${orderId}/screenshot`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
};

// ─── MATERIALS (user + admin browse) ──────────────────────────────
export const materialApi = {
  getAllMaterials: () =>
    apiClient.get('/materials'),

  getByCategory: (category: string) =>
    apiClient.get(`/materials/category/${category}`),

  searchByName: (name: string) =>
    apiClient.get(`/materials/search?name=${encodeURIComponent(name)}`),

  getMaterialById: (id: string) =>
    apiClient.get(`/materials/${id}`),
};

// ─── ADMIN ────────────────────────────────────────────────────────
export const adminApi = {
  // Orders
  getAllOrders: () =>
    apiClient.get('/admin/orders'),

  getOrderById: (id: string) =>
    apiClient.get(`/admin/orders/${id}`),

  acceptOrder: (orderId: string) =>
    apiClient.put(`/admin/orders/${orderId}/accept`),

  rejectOrder: (orderId: string) =>
    apiClient.put(`/admin/orders/${orderId}/reject`),

  assignKitchenToOrder: (orderId: string, kitchenId: string) =>
    apiClient.put(`/admin/orders/${orderId}/assign`, { kitchenId }),

  markDelivered: (orderId: string) =>
    apiClient.put(`/admin/orders/${orderId}/deliver`),

  // ACCEPTED order -> DISPATCHED straight from warehouse stock (no kitchen)
  dispatchFromWarehouse: (
    orderId: string,
    data: { driverName?: string; vehicleNumber?: string; estimatedDeliveryTime?: string }
  ) => apiClient.put(`/admin/orders/${orderId}/dispatch-from-warehouse`, data),

  approveDelivery: (orderId: string, deliveryAddress: string) =>
    apiClient.put(`/admin/orders/${orderId}/approve-delivery`, { deliveryAddress }),

  getOrderHistory: (orderId: string) =>
    apiClient.get(`/admin/orders/${orderId}/history`),

  // Materials
  addMaterial: (data: any) =>
    apiClient.post('/admin/materials', data),

  updateMaterial: (id: string, data: any) =>
    apiClient.put(`/admin/materials/${id}`, data),

  deleteMaterial: (id: string) =>
    apiClient.delete(`/admin/materials/${id}`),

  restoreMaterial: (id: string) =>
    apiClient.put(`/admin/materials/${id}/restore`),

  getAllMaterials: () =>
    apiClient.get('/admin/materials'),

  // Users
  createUser: (data: CreateUserPayload) =>
    apiClient.post('/admin/users', data),

  getAllUsers: () =>
    apiClient.get('/admin/users'),

  deleteUser: (id: string) =>
    apiClient.delete(`/admin/users/${id}`),

  // Kitchens
  createKitchen: (data: CreateKitchenPayload) =>
    apiClient.post('/admin/kitchens', data),

  getAllKitchens: () =>
    apiClient.get('/admin/kitchens'),

  getUserSales: (userId: string) =>
    apiClient.get(`/admin/users/${userId}/sales`),

  getUserPosOrders: (userId: string) =>
    apiClient.get(`/admin/users/${userId}/pos-orders`),

  getUserProducts: (userId: string) =>
    apiClient.get(`/pos/admin/products/${userId}`),

  // Settings
  getSettings: () =>
    apiClient.get('/admin/settings'),

  updateMinOrderAmount: (minOrderAmount: number) =>
    apiClient.put('/admin/settings/min-order-amount', { minOrderAmount }),

  updateAccountNumber: (accountNumber: string) =>
    apiClient.put('/admin/settings/account-number', { accountNumber }),

  updateBankDetails: (data: { accountHolderName: string; bankName: string; ifscCode: string }) =>
    apiClient.put('/admin/settings/bank-details', data),

  uploadUpiQr: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.post('/admin/settings/upi-qr', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  getPendingPayments: () =>
    apiClient.get('/admin/orders/pending-payments'),
  markPaymentReceived: (orderId: string) =>
    apiClient.put(`/admin/orders/${orderId}/mark-payment-received`),


  


};


export const warehouseApi = {
  getStock: () =>
    apiClient.get('/admin/warehouse/stock'),

  getMaterials: () =>
    apiClient.get('/admin/warehouse/materials'),

  getFranchises: () =>
    apiClient.get('/admin/warehouse/franchises'),

  getTransactions: () =>
    apiClient.get('/admin/warehouse/transactions'),

  getProductPricing: () =>
  apiClient.get('/admin/warehouse/pricing'),

updateProductPricing: (
  materialId: number,
  franchiseSellingPricePerPiece: number
) =>
  apiClient.put(
    `/admin/warehouse/pricing/${materialId}`,
    { franchiseSellingPricePerPiece }
  ),

  // unitType PACKET: quantity = packets; PIECE: quantity = pieces.
  // purchasePricePerPiece = B2B price per piece.
  stockInward: (data: {
    materialId: number;
    unitType: 'PACKET' | 'PIECE';
    quantity: number;
    piecesPerPacket?: number;
    purchasePricePerPiece: number;
    supplierName?: string;
    notes?: string;
  }) =>
    apiClient.post('/admin/warehouse/inward', data),

  // sellingPricePerPiece = B2C price per piece.
  dispatchStock: (data: {
    materialId: number;
    franchiseId: number;
    unitType: 'PACKET' | 'PIECE';
    quantity: number;
    piecesPerPacket?: number;
    sellingPricePerPiece: number;
    notes?: string;
  }) =>
    apiClient.post('/admin/warehouse/dispatch', data),
};


// ─── FRANCHISE WAREHOUSE ──────────────────────────────────────────
// Franchise (USER): own warehouse. Dates are yyyy-MM-dd (default: last 30 days).
export const franchiseWarehouseApi = {
  getStock: () =>
    apiClient.get('/franchise-warehouse/stock'),

  getTransactions: (params?: { from?: string; to?: string; type?: string }) =>
    apiClient.get('/franchise-warehouse/transactions', { params }),

  getDailyToStore: (params?: { from?: string; to?: string }) =>
    apiClient.get('/franchise-warehouse/daily-to-store', { params }),

  // unitType PACKET: quantity = packets; PIECE: quantity = pieces.
  takeToStore: (data: TakeToStorePayload) =>
    apiClient.post('/franchise-warehouse/take-to-store', data),
};

// Admin: any franchise's warehouse
export const adminFranchiseWarehouseApi = {
  getStock: (franchiseId: string | number) =>
    apiClient.get(`/admin/franchise-warehouse/${franchiseId}/stock`),

  getTransactions: (franchiseId: string | number, params?: { from?: string; to?: string; type?: string }) =>
    apiClient.get(`/admin/franchise-warehouse/${franchiseId}/transactions`, { params }),

  getDailyToStore: (franchiseId: string | number, params?: { from?: string; to?: string }) =>
    apiClient.get(`/admin/franchise-warehouse/${franchiseId}/daily-to-store`, { params }),

  // pieces: + adds, - removes. note is required.
  adjust: (franchiseId: string | number, data: FranchiseWarehouseAdjustPayload) =>
    apiClient.post(`/admin/franchise-warehouse/${franchiseId}/adjust`, data),
};

// ─── KITCHEN ──────────────────────────────────────────────────────
export const kitchenApi = {
  getAssignedOrders: () =>
    apiClient.get('/kitchen/orders'),

  acceptOrder: (orderId: string) =>
    apiClient.put(`/kitchen/orders/${orderId}/accept`),

  markReady: (orderId: string) =>
    apiClient.put(`/kitchen/orders/${orderId}/ready`),

  dispatchOrder: (orderId: string, data: { driverName: string; vehicleNumber: string; estimatedDeliveryTime: string }) =>
    apiClient.put(`/kitchen/orders/${orderId}/dispatch`, data),

  updateLocation: (orderId: string, currentLocation: string) =>
    apiClient.put(`/kitchen/orders/${orderId}/location`, { currentLocation }),

  markDelivered: (orderId: string) =>
    apiClient.put(`/kitchen/orders/${orderId}/deliver`),

};

export const dashboardApi = {
  getAdminDashboard: () =>
    apiClient.get('/dashboard/admin'),

  getUserDashboard: () =>
    apiClient.get('/dashboard/user'),

  getKitchenDashboard: () =>
    apiClient.get('/dashboard/kitchen'),
};

export const salesApi = {
  logDailySales: (data: { reportDate: string; totalSales: number; totalOrders: number; itemsSold: string }) =>
    apiClient.post('/sales/daily', data),

  getToday: () =>
    apiClient.get('/sales/today'),

  getWeekly: () =>
    apiClient.get('/sales/weekly'),

  getMonthly: () =>
    apiClient.get('/sales/monthly'),
  getMySales: () =>
    apiClient.get('/sales'),
};
export const pdfApi = {
  downloadOrderPdf: (orderId: string) =>
    apiClient.get(`/pdf/order/${orderId}`, { responseType: 'blob' }),
};
 

export const orderMediaApi = {
  uploadScreenshot: (orderId: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return apiClient.post(`/orders/${orderId}/screenshot`, form);
  },
};

export const notificationApi = {
  getAll: () =>
    apiClient.get('/admin/notifications'),

  getUnreadCount: () =>
    apiClient.get('/admin/notifications/unread-count'),

  markAsRead: (id: number) =>
    apiClient.put(`/admin/notifications/${id}/read`),

  markAllAsRead: () =>
    apiClient.put('/admin/notifications/read-all'),

  sendCustom: (data: { targetUserId?: number | null; title: string; message: string }) =>
    apiClient.post('/admin/notifications/send', data),

  triggerCheck: () =>
    apiClient.post('/admin/notifications/trigger-check'),
};

export const franchiseNotificationApi = {
  getAll: () => apiClient.get('/user/notifications'),
  getUnreadCount: () => apiClient.get('/user/notifications/unread-count'),
  markAsRead: (id: number) => apiClient.put(`/user/notifications/${id}/read`),
  markAllAsRead: () => apiClient.put('/user/notifications/read-all'),
};