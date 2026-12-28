import { BULK, LOYALTY, MAX_DISCOUNT, PROMO_CODES } from './pricing-rules';
import type { CartItem, Customer } from './types';

type Items = readonly CartItem[];
type Promo = string | null;
type User = Customer | null | undefined;

const subtotalOf = (items: Items) => items.reduce((sum, item) => sum + item.price * item.qty, 0);

// Три копії з CartService перенесено як є. Вони дають різні результати, це виправляється окремим кроком
export class DiscountCalculator {
  /** З getDiscount: знижки додаються, разом не більше MAX_DISCOUNT */
  shownDiscount(items: Items, promo: Promo, user: User): number {
    const subtotal = subtotalOf(items);
    let discount = subtotal * (PROMO_CODES.get(promo ?? '') ?? 0);
    for (const item of items) {
      if (item.qty >= BULK.minQuantity) discount += item.price * item.qty * BULK.rate;
    }
    if (user && user.orders > LOYALTY.ordersOver) discount += subtotal * LOYALTY.rate;
    return Math.round(Math.min(discount, subtotal * MAX_DISCOUNT) * 100) / 100;
  }

  /** З getTotal: знижки додаються без обмеження, межі зсунуто на одиницю */
  shownPrice(items: Items, promo: Promo, user: User): number {
    const subtotal = subtotalOf(items);
    let rate = PROMO_CODES.get(promo ?? '') ?? 0;
    if (user && user.orders >= LOYALTY.ordersOver) rate += LOYALTY.rate;

    let price = subtotal - subtotal * rate;
    for (const item of items) {
      if (item.qty > BULK.minQuantity) price -= item.price * item.qty * BULK.rate;
    }
    return price;
  }

  /** З checkout: знижки множаться, разом не більше MAX_DISCOUNT */
  chargedPrice(items: Items, promo: Promo, user: User): number {
    let price = 0;
    for (const item of items) {
      const line = item.price * item.qty;
      price += item.qty >= BULK.minQuantity ? line - line * BULK.rate : line;
    }
    price -= price * (PROMO_CODES.get(promo?.toUpperCase() ?? '') ?? 0);
    if (user && user.orders > LOYALTY.ordersOver) price -= price * LOYALTY.rate;
    return Math.max(price, subtotalOf(items) * (1 - MAX_DISCOUNT));
  }
}
