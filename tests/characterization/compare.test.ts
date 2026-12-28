// Порівнює оформлення замовлення в оригіналі та після рефакторингу на випадкових кошиках
import { memoryStorage, stockOf } from '../helpers';
import { CartService } from '../../src/cart-service';

const LegacyCart = require('../../original/cart-service.js');

const CARTS = 3000;
const PROMOS = [null, 'SAVE10', 'save15', 'BLACKFRIDAY'];
const ADDRESSES = [undefined, { city: 'Київ' }, { city: 'Одеса' }];

// Генератор із фіксованим зерном: той самий набір кошиків у кожному запуску
let seed = 20261228;
const random = (max: number) => {
  seed = (seed * 48271) % 2147483647;
  return seed % max;
};

const randomCase = () => ({
  products: Array.from({ length: 1 + random(4) }, (_, id) => ({
    product: { id, name: `Товар ${id}`, price: (1 + random(90000)) / 100, weight: (1 + random(30)) / 10 },
    qty: 1 + random(14),
  })),
  promo: PROMOS[random(PROMOS.length)]!,
  orders: random(9),
  address: ADDRESSES[random(ADDRESSES.length)],
});

async function checkout(Cart: any, { products, promo, orders, address }: ReturnType<typeof randomCase>) {
  const cart = new Cart(memoryStorage(), stockOf(100), memoryStorage());
  for (const { product, qty } of products) await cart.addItem(product, qty);
  if (promo) await cart.applyPromo(promo);
  const user = { orders };
  const shown = { discount: cart.getDiscount(user), total: cart.getTotal(user, address) };
  return { shown, order: await cart.checkout(user, address) };
}

it(`${CARTS} випадкових кошиків: сума до оплати не змінилася`, async () => {
  let shownWrong = 0;
  for (let i = 0; i < CARTS; i += 1) {
    const input = randomCase();
    const before = await checkout(LegacyCart, input);
    const after = await checkout(CartService, input);

    expect(after.order.shipping).toBe(before.order.shipping);
    expect(Math.abs(after.order.total - before.order.total)).toBeLessThan(0.011);
    expect(after.shown).toEqual({ discount: after.order.discount, total: after.order.total });
    if (Math.abs(before.shown.total - before.order.total) > 0.011) shownWrong += 1;
  }
  // В оригіналі покупець бачив не ту суму, яку з нього списували
  expect(shownWrong).toBeGreaterThan(0);
});
