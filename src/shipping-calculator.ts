import { SHIPPING } from './pricing-rules';
import type { Address, CartItem } from './types';

export class ShippingCalculator {
  /** @param subtotal Сума до знижок: за нею визначається безкоштовна доставка */
  calculate(items: readonly CartItem[], address: Address | null | undefined, subtotal: number): number {
    if (items.length === 0 || !address || subtotal >= SHIPPING.freeFrom) return 0;

    const weight = items.reduce((sum, item) => sum + item.weight * item.qty, 0);
    const base = address.city === SHIPPING.capital ? SHIPPING.capitalPrice : SHIPPING.otherPrice;
    // Округлення до грамів, бо 0.2 * 3 + 0.8 * 3 дає 3.0000000000000004
    const extra = Math.max(0, Math.ceil(Math.round((weight - SHIPPING.includedWeight) * 1000) / 1000));
    return base + extra * SHIPPING.extraKilogramPrice;
  }
}
