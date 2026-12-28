import { SHIPPING } from './pricing-rules';
import type { Address, CartItem } from './types';

export class ShippingCalculator {
  /** @param subtotal Сума до знижок: за нею визначається безкоштовна доставка */
  calculate(items: readonly CartItem[], address: Address | null | undefined, subtotal: number): number {
    if (items.length === 0 || !address || subtotal >= SHIPPING.freeFrom) return 0;

    const weight = items.reduce((sum, item) => sum + item.weight * item.qty, 0);
    const base = address.city === SHIPPING.capital ? SHIPPING.capitalPrice : SHIPPING.otherPrice;
    const extra = Math.max(0, Math.ceil(weight - SHIPPING.includedWeight));
    return base + extra * SHIPPING.extraKilogramPrice;
  }
}
