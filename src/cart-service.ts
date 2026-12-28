import { DiscountCalculator } from './discount-calculator';
import { roundMoney } from './money';
import { DEFAULT_WEIGHT, PROMO_CODES } from './pricing-rules';
import { parseQuantity } from './quantity';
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

  /**
   * @returns false, якщо товару бракує на складі
   * @throws {CartError} якщо кількість не є цілим числом від 1
   */
  addItem(product: Product, qty: number | string = 1): boolean {
    const item = this.find(product.id);
    const quantity = parseQuantity(qty, 1) + (item?.qty ?? 0);
    if (!this.isInStock(product.id, quantity)) return false;

    if (item) {
      item.qty = quantity;
    } else {
      this.items.push({
        id: product.id,
        name: product.name,
        price: product.price,
        weight: product.weight ?? DEFAULT_WEIGHT,
        qty: quantity,
      });
    }
    this.save();
    return true;
  }

  /** @returns false, якщо товару немає в кошику */
  removeItem(productId: ProductId): boolean {
    if (!this.find(productId)) return false;
    this.items = this.items.filter(({ id }) => id !== productId);
    this.save();
    return true;
  }

  /**
   * Кількість 0 прибирає товар із кошика.
   * @returns false, якщо товару немає в кошику або бракує на складі
   * @throws {CartError} якщо кількість не є цілим числом від 0
   */
  updateQuantity(productId: ProductId, qty: number | string): boolean {
    const quantity = parseQuantity(qty, 0);
    if (quantity === 0) return this.removeItem(productId);

    const item = this.find(productId);
    if (!item || !this.isInStock(productId, quantity)) return false;
    item.qty = quantity;
    this.save();
    return true;
  }

  /** @returns false, якщо такого промокоду немає */
  applyPromo(code: string): boolean {
    if (typeof code !== 'string' || !PROMO_CODES.has(code.toUpperCase())) return false;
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

    const missing = this.items.find((item) => !this.isInStock(item.id, item.qty));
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

    if (user) user.orders = (user.orders ?? 0) + 1;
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

  private isInStock(productId: ProductId, quantity: number): boolean {
    return !(this.inventory.getStock(productId) < quantity);
  }

  private find(productId: ProductId): CartItem | undefined {
    return this.items.find(({ id }) => id === productId);
  }
}
