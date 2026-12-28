import { DiscountCalculator } from './discount-calculator';
import { roundMoney } from './money';
import { DEFAULT_WEIGHT, PROMO_CODES } from './pricing-rules';
import { ShippingCalculator } from './shipping-calculator';
import type {
  Address,
  CartItem,
  CheckoutResult,
  Customer,
  Inventory,
  KeyValueStorage,
  Order,
  Product,
  ProductId,
} from './types';

export class CartService {
  items: CartItem[] = [];
  promo: string | null = null;

  private readonly storage: KeyValueStorage;
  private readonly session: KeyValueStorage;
  private readonly inventory: Inventory;
  private readonly discounts = new DiscountCalculator();
  private readonly shipping = new ShippingCalculator();

  constructor(
    storage: KeyValueStorage | null | undefined,
    inventory: Inventory,
    session?: KeyValueStorage | null,
  ) {
    this.storage = storage ?? localStorage;
    this.session = session ?? (typeof sessionStorage === 'undefined' ? this.storage : sessionStorage);
    this.inventory = inventory;
  }

  /** @returns false, якщо товару бракує на складі */
  addItem(product: Product, qty?: number): boolean {
    const quantity = qty || 1;
    if (this.inventory.getStock(product.id) < quantity) return false;

    const item = this.find(product.id);
    if (item) {
      item.qty += quantity;
    } else {
      this.items.push({
        id: product.id,
        name: product.name,
        price: product.price,
        weight: product.weight || DEFAULT_WEIGHT,
        qty: quantity,
      });
    }
    this.save();
    return true;
  }

  removeItem(productId: ProductId): void {
    this.items.splice(this.items.findIndex(({ id }) => id === productId), 1);
    this.save();
  }

  /** @returns false, якщо товару немає в кошику */
  updateQuantity(productId: ProductId, qty: number): boolean {
    const item = this.find(productId);
    if (!item) return false;
    item.qty = qty;
    this.save();
    return true;
  }

  /** @returns false, якщо такого промокоду немає */
  applyPromo(code: string): boolean {
    if (!PROMO_CODES.has(code.toUpperCase())) return false;
    this.promo = code;
    this.session.setItem('promo', code);
    return true;
  }

  getSubtotal(): number {
    return roundMoney(this.items.reduce((sum, item) => sum + item.price * item.qty, 0));
  }

  getDiscount(user?: Customer | null): number {
    return this.discounts.calculate(this.items, this.promo, user);
  }

  /** @returns 0, доки адресу не вказано */
  getShipping(address?: Address | null): number {
    return this.shipping.calculate(this.items, address, this.getSubtotal());
  }

  getTotal(user?: Customer | null, address?: Address | null): number {
    return roundMoney(this.getSubtotal() - this.getDiscount(user) + this.getShipping(address));
  }

  checkout(user?: Customer | null, address?: Address | null): CheckoutResult {
    if (this.items.length === 0) return { success: false, error: 'EMPTY_CART' };

    const missing = this.items.find((item) => this.inventory.getStock(item.id) < item.qty);
    if (missing) return { success: false, error: 'OUT_OF_STOCK', productId: missing.id };

    const order: Order = {
      success: true,
      id: Date.now(),
      items: this.items,
      subtotal: this.getSubtotal(),
      discount: this.getDiscount(user),
      shipping: this.getShipping(address),
      total: this.getTotal(user, address),
    };
    this.storage.setItem('lastOrder', JSON.stringify(order));

    if (user) user.orders += 1;
    this.items = [];
    this.promo = null;
    this.save();
    return order;
  }

  load(): CartItem[] {
    const raw = this.storage.getItem('cart');
    if (raw) this.items = JSON.parse(raw).items;
    this.promo = this.session.getItem('promo');
    return this.items;
  }

  save(): void {
    this.storage.setItem('cart', JSON.stringify({ items: this.items }));
  }

  private find(productId: ProductId): CartItem | undefined {
    return this.items.find(({ id }) => id === productId);
  }
}
