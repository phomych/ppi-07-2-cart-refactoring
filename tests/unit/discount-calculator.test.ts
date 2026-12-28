import { DiscountCalculator } from '../../src/discount-calculator';
import type { CartItem } from '../../src/types';

const item = (price: number, qty = 1): CartItem => ({ id: 1, name: 'A', price, weight: 0.5, qty });
const calculate = (items: CartItem[], promo: string | null = null, orders?: number) =>
  new DiscountCalculator().calculate(items, promo, orders === undefined ? null : { orders });

describe('DiscountCalculator', () => {
  it.each([
    ['без знижок', 1, null, undefined, 0],
    ['9 штук: ще без знижки', 9, null, undefined, 0],
    ['10 штук: 10 %', 10, null, undefined, 100],
    ['5 замовлень: ще без знижки', 1, null, 5, 0],
    ['6 замовлень: 10 %', 1, null, 6, 10],
    ['промокод малими літерами', 1, 'save10', undefined, 10],
    ['промокод і лояльність множаться', 1, 'SAVE10', 6, 19],
    ['кількість, промокод і лояльність: 27.1 % обмежено до 25 %', 10, 'SAVE10', 6, 250],
    ['BLACKFRIDAY і лояльність: не більше 25 %', 1, 'BLACKFRIDAY', 10, 25],
    ['невідомий промокод', 1, 'XXX', undefined, 0],
  ])('%s', (_name, qty, promo, orders, expected) => {
    expect(calculate([item(100, qty)], promo, orders)).toBe(expected);
  });

  it('знижка за кількість діє лише на свою позицію', () => {
    expect(calculate([item(10, 10), item(100)])).toBe(10);
  });

  it('округлює до копійок', () => {
    expect(calculate([item(0.99)], 'SAVE15')).toBe(0.15);
  });

  it('порожній кошик не має знижки', () => {
    expect(calculate([], 'SAVE10', 6)).toBe(0);
  });
});
