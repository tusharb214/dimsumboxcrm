 import { CartItem, FranchiseProduct } from '../../../types/pos';

// UNKNOWN = the stock-owning product is not in the loaded list, so no badge is shown.
export type StockStatus = 'OK' | 'LOW' | 'OUT' | 'UNKNOWN';

export interface StockInfo {
  status: StockStatus;
  // Whole plates left after what is already in the cart (0 when out of stock).
  // Used for badges only — billing is never blocked by stock.
  platesLeft: number;
}

const DEFAULT_LOW_STOCK_THRESHOLD = 20;

export const piecesPerPlateOf = (product: FranchiseProduct): number =>
  product.piecesPerPlate && product.piecesPerPlate > 0 ? product.piecesPerPlate : 1;

// The product whose stockPieces are consumed when this product is sold.
export const stockOwnerIdOf = (product: FranchiseProduct): number =>
  product.stockProductId ?? product.id;

// Stock-owning product: the product itself, or its mapped stockProduct when that is loaded.
const stockOwnerOf = (
  product: FranchiseProduct,
  products: FranchiseProduct[]
): FranchiseProduct | undefined =>
  product.stockProductId ? products.find((p) => p.id === product.stockProductId) : product;

// Current stock in pieces, as last fetched from the backend; null when it cannot be known.
export const availablePiecesOf = (
  product: FranchiseProduct,
  products: FranchiseProduct[]
): number | null => {
  if (typeof product.effectiveStockPieces === 'number') return product.effectiveStockPieces;
  const owner = stockOwnerOf(product, products);
  return owner ? owner.stockPieces ?? 0 : null;
};

// Pieces already in the cart for one stock owner (across all lines and options).
export const piecesInCart = (cart: CartItem[], stockOwnerId: number): number =>
  cart
    .filter((item) => item.stockOwnerId === stockOwnerId)
    .reduce((sum, item) => sum + item.quantity * item.piecesPerPlate, 0);

export const getStockInfo = (
  product: FranchiseProduct,
  products: FranchiseProduct[],
  cart: CartItem[]
): StockInfo => {
  const available = availablePiecesOf(product, products);
  if (available === null) return { status: 'UNKNOWN', platesLeft: 0 };

  const remainingPieces = available - piecesInCart(cart, stockOwnerIdOf(product));
  const platesLeft = Math.max(0, Math.floor(remainingPieces / piecesPerPlateOf(product)));
  const threshold =
    stockOwnerOf(product, products)?.lowStockThreshold ??
    product.lowStockThreshold ??
    DEFAULT_LOW_STOCK_THRESHOLD;

  if (platesLeft <= 0) return { status: 'OUT', platesLeft: 0 };
  if (remainingPieces <= threshold) return { status: 'LOW', platesLeft };
  return { status: 'OK', platesLeft };
};