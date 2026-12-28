import { CartService } from '../../src/cart-service';
import type { CartItem, KeyValueStorage } from '../../src/types';
import { A, B, memoryStorage, stockOf } from '../helpers';

const pause = () => new Promise((resolve) => setTimeout(resolve, 5));

/** Склад, який відповідає із затримкою, як справжній API */
const slowStock = (quantity: unknown) => ({
  getStock: jest.fn(async () => {
    await pause();
    return quantity as number;
  }),
});

/** Сховище, яке відповідає із затримкою, наприклад IndexedDB або сервер */
const slowStorage = (): KeyValueStorage => {
  const memory = memoryStorage();
  return {
    getItem: async (key) => { await pause(); return memory.getItem(key); },
    setItem: async (key, value) => { await pause(); memory.setItem(key, value); },
  };
};

const create = (stock: ReturnType<typeof slowStock>) => new CartService(memoryStorage(), stock, memoryStorage());

describe('склад відповідає через Promise', () => {
  it('нестачу товару видно під час додавання, зміни кількості й оформлення', async () => {
    let left = 5;
    const cart = new CartService(memoryStorage(), { getStock: async () => left }, memoryStorage());
    expect(await cart.addItem(A, 6)).toBe(false);
    expect(await cart.addItem(A, 5)).toBe(true);
    expect(await cart.updateQuantity(1, 6)).toBe(false);
    left = 4;
    expect(await cart.checkout()).toEqual({ success: false, error: 'OUT_OF_STOCK', productId: 1 });
  });

  it('оформлення називає перший товар, якого бракує', async () => {
    const stock = new Map([[1, 9], [2, 9]]);
    const cart = new CartService(memoryStorage(), { getStock: async (id) => stock.get(id as number)! }, memoryStorage());
    await cart.addItem(A, 2);
    await cart.addItem(B, 2);
    stock.set(2, 1);
    expect(await cart.checkout()).toMatchObject({ error: 'OUT_OF_STOCK', productId: 2 });
    stock.set(1, 1);
    expect(await cart.checkout()).toMatchObject({ error: 'OUT_OF_STOCK', productId: 1 });
  });

  it.each([undefined, null, NaN])('залишок %p означає, що товару немає', async (quantity) => {
    expect(await create(slowStock(quantity)).addItem(A)).toBe(false);
  });

  it('збій складу: дія завершується помилкою, кошик не змінюється, наступні дії працюють', async () => {
    const stock = { getStock: jest.fn().mockResolvedValue(10).mockRejectedValueOnce(new Error('503')) };
    const cart = new CartService(memoryStorage(), stock, memoryStorage());
    const [first, second] = await Promise.allSettled([cart.addItem(A, 2), cart.addItem(B)]);
    expect(first).toMatchObject({ status: 'rejected', reason: { message: '503' } });
    expect(second).toEqual({ status: 'fulfilled', value: true });
    expect(cart.items).toMatchObject([{ id: 2, qty: 1 }]);
  });
});

describe('одночасні дії', () => {
  it('подвійне натискання «Оформити» створює одне замовлення', async () => {
    const cart = create(slowStock(10));
    const user = { orders: 0 };
    await cart.addItem(A);
    const results = await Promise.all([cart.checkout(user), cart.checkout(user)]);
    expect(results).toMatchObject([{ success: true }, { success: false, error: 'EMPTY_CART' }]);
    expect(user.orders).toBe(1);
  });

  it('два додавання одного товару не губляться і не перевищують залишок', async () => {
    const cart = create(slowStock(3));
    expect(await Promise.all([cart.addItem(A, 2), cart.addItem(A, 2), cart.addItem(A, 1)])).toEqual([true, false, true]);
    expect(cart.items).toMatchObject([{ id: 1, qty: 3 }]);
  });

  it('товар, доданий під час оформлення, лишається в кошику для наступного замовлення', async () => {
    const cart = create(slowStock(10));
    await cart.addItem(A);
    const [order] = await Promise.all([cart.checkout(), cart.addItem(B)]);
    expect(order).toMatchObject({ items: [{ id: 1 }], total: 100 });
    expect(cart.items).toMatchObject([{ id: 2 }]);
  });

  it('зміни зберігаються в тому порядку, у якому їх зроблено', async () => {
    const cart = create(slowStock(10));
    await Promise.all([cart.addItem(A, 2), cart.updateQuantity(1, 5), cart.addItem(B), cart.removeItem(1), cart.applyPromo('SAVE10')]);
    expect(cart.items).toMatchObject([{ id: 2 }]);
    expect(cart.getTotal()).toBe(45);
  });
});

describe('сховище відповідає через Promise', () => {
  it('кошик і промокод відновлюються', async () => {
    const [storage, session] = [slowStorage(), slowStorage()];
    const cart = new CartService(storage, stockOf(10), session);
    await cart.addItem(A, 2);
    await cart.applyPromo('SAVE10');

    const restored = new CartService(storage, stockOf(10), session);
    expect(await restored.load()).toEqual<CartItem[]>([{ ...A, qty: 2 }]);
    expect(restored.getTotal()).toBe(180);
  });

  it('відхилений Promise не ламає кошик', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const fail = async () => { throw new Error('offline'); };
    const cart = new CartService({ getItem: fail, setItem: fail }, stockOf(10), memoryStorage());
    expect(await cart.load()).toEqual([]);
    expect(await cart.addItem(A)).toBe(true);
    expect(log).toHaveBeenCalledTimes(2);
    log.mockRestore();
  });
});
