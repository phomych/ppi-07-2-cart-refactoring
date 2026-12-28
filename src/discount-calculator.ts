import { roundMoney } from './money';
import { BULK, LOYALTY, MAX_DISCOUNT, PROMO_CODES } from './pricing-rules';
import type { CartItem, Customer } from './types';

export class DiscountCalculator {
  /**
   * Знижка на весь кошик у гривнях. Знижки діють одна за одною:
   * кількість, промокод, лояльність. Разом не більше MAX_DISCOUNT.
   */
  calculate(items: readonly CartItem[], promo: string | null, user?: Customer | null): number {
    const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);
    let price = items.reduce((sum, item) => sum + item.price * item.qty * (1 - bulkRate(item)), 0);
    price *= 1 - promoRate(promo);
    price *= 1 - loyaltyRate(user);
    price = roundMoney(Math.max(price, subtotal * (1 - MAX_DISCOUNT)));
    return roundMoney(subtotal - price);
  }
}

const bulkRate = (item: CartItem) => (item.qty >= BULK.minQuantity ? BULK.rate : 0);
const promoRate = (promo: string | null) => PROMO_CODES.get(promo?.toUpperCase() ?? '') ?? 0;
const loyaltyRate = (user?: Customer | null) => ((user?.orders ?? 0) > LOYALTY.ordersOver ? LOYALTY.rate : 0);
