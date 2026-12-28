export type ProductId = number | string;

export interface Product {
  id: ProductId;
  name: string;
  /** Гривні */
  price: number;
  /** Кілограми */
  weight?: number;
}

export interface CartItem extends Product {
  weight: number;
  qty: number;
}

export interface Customer {
  /** Скільки замовлень покупець уже зробив */
  orders?: number;
}

export interface Address {
  city?: string;
}

/** Склад */
export interface Inventory {
  getStock(productId: ProductId): number;
}

/** Підходять localStorage і sessionStorage */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface Order {
  success: true;
  id: number;
  items: CartItem[];
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
}

/** Неправильні дані від коду, який викликає кошик */
export class CartError extends Error {
  override name = 'CartError';
}

export type CheckoutResult =
  | Order
  | { success: false; error: 'EMPTY_CART' }
  | { success: false; error: 'OUT_OF_STOCK'; productId: ProductId };
