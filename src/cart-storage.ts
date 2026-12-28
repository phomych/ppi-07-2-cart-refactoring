import type { CartItem, KeyValueStorage, Order } from './types';
import { isAmount } from './validation';

const KEYS = { cart: 'cart', promo: 'promo', order: 'lastOrder' };

const NO_STORAGE: KeyValueStorage = { getItem: () => null, setItem: () => undefined };

/**
 * Зберігає кошик у браузері. Збій сховища (переповнене, заборонене, зіпсовані дані)
 * записується в консоль і не заважає користуватися кошиком.
 */
export class CartStorage {
  private readonly local: KeyValueStorage;
  private readonly session: KeyValueStorage;

  constructor(local?: KeyValueStorage | null, session?: KeyValueStorage | null) {
    this.local = local ?? browserStorage('localStorage') ?? NO_STORAGE;
    this.session = session ?? browserStorage('sessionStorage') ?? this.local;
  }

  /** @returns лише правильні позиції; порожній масив, якщо кошик не прочитався */
  async loadItems(): Promise<CartItem[]> {
    try {
      const saved: unknown = JSON.parse((await this.local.getItem(KEYS.cart)) ?? '{}');
      const items = (saved as { items?: unknown } | null)?.items;
      return Array.isArray(items) ? items.filter(isCartItem) : [];
    } catch (error) {
      console.error('Не вдалося прочитати кошик:', error);
      return [];
    }
  }

  async loadPromo(): Promise<string | null> {
    try {
      return (await this.session.getItem(KEYS.promo)) || null;
    } catch (error) {
      console.error('Не вдалося прочитати промокод:', error);
      return null;
    }
  }

  saveItems(items: readonly CartItem[]): Promise<void> {
    return this.write(this.local, KEYS.cart, JSON.stringify({ items }));
  }

  savePromo(promo: string | null): Promise<void> {
    return this.write(this.session, KEYS.promo, promo ?? '');
  }

  saveOrder(order: Order): Promise<void> {
    return this.write(this.local, KEYS.order, JSON.stringify(order));
  }

  private async write(storage: KeyValueStorage, key: string, value: string): Promise<void> {
    try {
      await storage.setItem(key, value);
    } catch (error) {
      console.error(`Не вдалося зберегти «${key}»:`, error);
    }
  }
}

/** Браузер може заборонити доступ до сховища, тоді саме звернення до нього кидає помилку */
function browserStorage(name: 'localStorage' | 'sessionStorage'): KeyValueStorage | null {
  try {
    return globalThis[name] ?? null;
  } catch (error) {
    console.error(`Сховище ${name} недоступне:`, error);
    return null;
  }
}

function isCartItem(value: unknown): value is CartItem {
  const item = value as Partial<CartItem> | null;
  return (
    (typeof item?.id === 'number' || typeof item?.id === 'string') &&
    typeof item.name === 'string' &&
    isAmount(item.price) &&
    isAmount(item.weight) &&
    Number.isSafeInteger(item.qty) &&
    item.qty! > 0
  );
}
