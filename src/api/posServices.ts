 import apiClient from './client';
import {
  RestaurantDetailsPayload,
  BillingSettingsPayload,
  RestaurantTablePayload,
} from '../types/pos';

// ─── POS SETUP WIZARD ───────────────────────────────────────────────
export const posSetupApi = {
  getSettings: () =>
    apiClient.get('/pos/settings'),

  saveRestaurantDetails: (data: RestaurantDetailsPayload) =>
    apiClient.post('/pos/setup/restaurant-details', data),

  updateBillingSettings: (data: BillingSettingsPayload) =>
    apiClient.put('/pos/setup/billing-settings', data),

  updatePaymentMethods: (methods: string[]) =>
    apiClient.put('/pos/setup/payment-methods', { methods }),

  updatePrinterConfig: (receiptPrinterConfig: string, kitchenPrinterConfig: string) =>
    apiClient.put('/pos/setup/printers', { receiptPrinterConfig, kitchenPrinterConfig }),

  createTables: (tables: RestaurantTablePayload[]) =>
    apiClient.post('/pos/setup/tables', tables),

  importProducts: () =>
    apiClient.post('/pos/setup/import-products'),

  completeSetup: () =>
    apiClient.post('/pos/setup/complete'),
  getAllProducts: () =>
    apiClient.get('/pos/products'),

  updateProduct: (id: number, data: import('../types/pos').UpdateFranchiseProductPayload) =>
    apiClient.put(`/pos/products/${id}`, data),
  addCustomProduct: (data: import('../types/pos').CreateFranchiseProductPayload) =>
    apiClient.post('/pos/products', data),

  deleteProduct: (id: number) =>
    apiClient.delete(`/pos/products/${id}`),
   addStock: (id: number, payload: import('../types/pos').AddStockPayload) =>
    apiClient.post(`/pos/products/${id}/stock`, payload),

  getStockHistory: (id: number) =>
    apiClient.get(`/pos/products/${id}/stock-history`),

  // ─── Product option steps (groups) and choices (options) ──────────
  getOptionGroups: (productId: number) =>
    apiClient.get(`/pos/products/${productId}/option-groups`),

  createOptionGroup: (productId: number, data: import('../types/pos').ProductOptionGroupPayload) =>
    apiClient.post(`/pos/products/${productId}/option-groups`, data),

  updateOptionGroup: (groupId: number, data: import('../types/pos').ProductOptionGroupPayload) =>
    apiClient.put(`/pos/option-groups/${groupId}`, data),

  deleteOptionGroup: (groupId: number) =>
    apiClient.delete(`/pos/option-groups/${groupId}`),

  reorderOptionGroups: (productId: number, orderedIds: number[]) =>
    apiClient.put(`/pos/products/${productId}/option-groups/reorder`, { orderedIds }),

  createOption: (groupId: number, data: import('../types/pos').ProductOptionPayload) =>
    apiClient.post(`/pos/option-groups/${groupId}/options`, data),

  updateOption: (optionId: number, data: import('../types/pos').ProductOptionPayload) =>
    apiClient.put(`/pos/options/${optionId}`, data),

  deleteOption: (optionId: number) =>
    apiClient.delete(`/pos/options/${optionId}`),

  reorderOptions: (groupId: number, orderedIds: number[]) =>
    apiClient.put(`/pos/option-groups/${groupId}/options/reorder`, { orderedIds }),
};

 export const posBillingApi = {
  getProducts: () =>
    apiClient.get('/pos/billing/products'),

  getCategories: () =>
    apiClient.get('/pos/billing/categories'),

  searchCustomers: (query: string) =>
    apiClient.get('/pos/billing/customers', { params: { query } }),
   checkout: (payload: import('../types/pos').PosCheckoutPayload) =>
    apiClient.post('/pos/billing/checkout', payload),
   getOrderHistory: () =>
    apiClient.get('/pos/billing/orders'),
};