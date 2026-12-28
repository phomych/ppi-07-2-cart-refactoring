import { CartStorage } from './cart-storage';
import { DiscountCalculator } from './discount-calculator';
import { roundMoney } from './money';
import { DEFAULT_WEIGHT, PROMO_CODES } from './pricing-rules';
import { ShippingCalculator } from './shipping-calculator';
import { CartError } from './types';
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
import { isAmount, parseQuantity } from './validation';

/** Методи, які змінюють кошик, повертають Promise і виконуються по черзі. Суми рахуються одразу. */
export class CartService {
  items: CartItem[] = [];
  promo: string | null = null;

  private readonly storage: CartStorage;
  private readonly inventory: Inventory;
  private readonly discounts = new DiscountCalculator();
  private readonly shipping = new ShippingCalculator();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    storage: KeyValueStorage | null | undefined,
    inventory: Inventory,
    session?: KeyValueStorage | null,
  ) {
    this.storage = new CartStorage(storage, session);
    this.inventory = inventory;
  }

  /**
   * @returns false, якщо товару бракує на складі
   * @throws {CartError} якщо кількість не є цілим числом від 1 або ціна чи вага неправильні
   */
  addItem(product: Product, qty: number | string = 1): Promise<boolean> {
    return this.enqueue(async () => {
      const { id, name, price } = product;
      const weight = product.weight ?? DEFAULT_WEIGHT;
      if (!isAmount(price) || !isAmount(weight)) throw new CartError(`Неправильна ціна або вага товару ${id}`);

      const item = this.find(id);
      const quantity = parseQuantity(qty, 1) + (item?.qty ?? 0);
      if (!(await this.isInStock(id, quantity))) return false;

      if (item) {
        item.qty = quantity;
      } else {
        this.items.push({ id, name, price, weight, qty: quantity });
      }
      await this.storage.saveItems(this.items);
      return true;
    });
  }

  /** @returns false, якщо товару немає в кошику */
  removeItem(productId: ProductId): Promise<boolean> {
    return this.enqueue(() => this.remove(productId));
  }

  /**
   * Кількість 0 прибирає товар із кошика.
   * @returns false, якщо товару немає в кошику або бракує на складі
   * @throws {CartError} якщо кількість не є цілим числом від 0
   */
  updateQuantity(productId: ProductId, qty: number | string): Promise<boolean> {
    return this.enqueue(async () => {
      const quantity = parseQuantity(qty, 0);
      if (quantity === 0) return this.remove(productId);

      const item = this.find(productId);
      if (!item || !(await this.isInStock(productId, quantity))) return false;
      item.qty = quantity;
      await this.storage.saveItems(this.items);
      return true;
    });
  }

  /** @returns false, якщо такого промокоду немає */
  applyPromo(code: string): Promise<boolean> {
    return this.enqueue(async () => {
      if (typeof code !== 'string' || !PROMO_CODES.has(code.toUpperCase())) return false;
      this.promo = code;
      await this.storage.savePromo(code);
      return true;
    });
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

  /** Повторний виклик, поки перший ще триває, отримає EMPTY_CART і не створить друге замовлення */
  checkout(user?: Customer | null, address?: Address | null): Promise<CheckoutResult> {
    return this.enqueue(async () => {
      if (this.items.length === 0) return { success: false, error: 'EMPTY_CART' };

      const inStock = await Promise.all(this.items.map((item) => this.isInStock(item.id, item.qty)));
      const missing = this.items[inStock.indexOf(false)];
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
      if (user) user.orders = (user.orders ?? 0) + 1;
      this.items = [];
      this.promo = null;

      await this.storage.saveOrder(order);
      await this.storage.saveItems(this.items);
      await this.storage.savePromo(null);
      return order;
    });
  }

  /** Відновлює кошик і промокод після перезавантаження сторінки */
  load(): Promise<CartItem[]> {
    return this.enqueue(async () => {
      const items = await this.storage.loadItems();
      this.promo = await this.storage.loadPromo();
      this.items = items;
      return items;
    });
  }

  /** Запускає дію після попередніх. Помилка однієї дії не зупиняє наступні */
  private enqueue<T>(action: () => Promise<T>): Promise<T> {
    const result = this.queue.then(action);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private async remove(productId: ProductId): Promise<boolean> {
    if (!this.find(productId)) return false;
    this.items = this.items.filter(({ id }) => id !== productId);
    await this.storage.saveItems(this.items);
    return true;
  }

  /** Невідомий залишок (undefined, NaN) означає, що товару немає */
  private async isInStock(productId: ProductId, quantity: number): Promise<boolean> {
    return (await this.inventory.getStock(productId)) >= quantity;
  }

  private find(productId: ProductId): CartItem | undefined {
    return this.items.find(({ id }) => id === productId);
  }
}
