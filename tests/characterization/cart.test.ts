// Фіксує поведінку модуля до рефакторингу. Кожен блок виконується для версій зі свого списку.
import { A, B, kyiv, lviv, memoryStorage, stockOf } from '../helpers';

const original = ['original', require('../../original/cart-service.js')] as const;
const refactored = ['src', require('../../src/cart-service').CartService] as const;

type Options = { stock?: { getStock: (id: number) => unknown }; storage?: any; session?: any };

const create = (Cart: any, { stock = stockOf(100), storage = memoryStorage(), session = memoryStorage() }: Options = {}) =>
  new Cart(storage, stock, session);

describe.each([original, refactored])('%s: основна поведінка', (_version, Cart) => {
  describe('товари', () => {
    it('повторне додавання збільшує кількість, ціна лишається першою', async () => {
      const cart = create(Cart);
      expect(await cart.addItem(A, 1)).toBe(true);
      expect(await cart.addItem({ ...A, price: 200 }, 2)).toBe(true);
      expect(cart.getSubtotal()).toBe(300);
    });

    it('без кількості додає одну штуку, без ваги рахує 0.5 кг', async () => {
      const cart = create(Cart);
      await cart.addItem({ id: 3, name: 'C', price: 10 });
      expect(cart.items).toEqual([{ id: 3, name: 'C', price: 10, weight: 0.5, qty: 1 }]);
    });

    it('не додає більше, ніж є на складі', async () => {
      const cart = create(Cart, { stock: stockOf(5) });
      expect(await cart.addItem(A, 6)).toBe(false);
      expect(cart.getSubtotal()).toBe(0);
    });

    it('видаляє товар за id', async () => {
      const cart = create(Cart);
      await cart.addItem(A);
      await cart.addItem(B);
      await cart.removeItem(1);
      expect(cart.getSubtotal()).toBe(50);
    });

    it('updateQuantity змінює кількість, для товару поза кошиком повертає false', async () => {
      const cart = create(Cart);
      await cart.addItem(A);
      expect(await cart.updateQuantity(1, 4)).toBe(true);
      expect(await cart.updateQuantity(2, 4)).toBe(false);
      expect(cart.getSubtotal()).toBe(400);
    });
  });

  describe('оформлення', () => {
    it.each([
      ['без знижок', 1, null, undefined, 100],
      ['10 штук: 10 %', 10, null, undefined, 900],
      ['промокод SAVE10', 1, 'SAVE10', undefined, 90],
      ['промокод малими літерами', 1, 'save15', undefined, 85],
      ['6 замовлень: 10 % за лояльність', 1, null, { orders: 6 }, 90],
      ['5 замовлень: ще без знижки', 1, null, { orders: 5 }, 100],
      ['знижки множаться: 0.9 × 0.9', 1, 'SAVE10', { orders: 6 }, 81],
      ['разом не більше 25 %', 1, 'BLACKFRIDAY', { orders: 6 }, 75],
    ])('%s', async (_name, qty, promo, user, total) => {
      const cart = create(Cart);
      await cart.addItem(A, qty);
      if (promo) expect(await cart.applyPromo(promo)).toBe(true);
      expect(await cart.checkout(user)).toMatchObject({ success: true, subtotal: 100 * qty, total });
    });

    it('невідомий промокод не застосовується, попередній лишається', async () => {
      const cart = create(Cart);
      await cart.addItem(A);
      await cart.applyPromo('SAVE15');
      expect(await cart.applyPromo('XXX')).toBe(false);
      expect(await cart.checkout()).toMatchObject({ discount: 15, total: 85 });
    });

    it('порожній кошик і нестача товару дають код помилки', async () => {
      const left = { quantity: 5 };
      const cart = create(Cart, { stock: { getStock: () => left.quantity } });
      expect(await cart.checkout()).toEqual({ success: false, error: 'EMPTY_CART' });
      await cart.addItem(A, 3);
      left.quantity = 2;
      expect(await cart.checkout()).toEqual({ success: false, error: 'OUT_OF_STOCK', productId: 1 });
      expect(cart.getSubtotal()).toBe(300);
    });

    it('очищає кошик, зберігає замовлення, збільшує лічильник покупця', async () => {
      const storage = memoryStorage();
      const cart = create(Cart, { storage });
      const user = { orders: 2 };
      await cart.addItem(A, 2);
      const order = await cart.checkout(user, kyiv);
      expect(order).toMatchObject({ items: [{ id: 1, qty: 2 }], shipping: 60, total: 260 });
      expect(JSON.parse(storage.getItem('lastOrder')!)).toEqual(order);
      expect(user.orders).toBe(3);
      expect(cart.items).toEqual([]);
      expect(await create(Cart, { storage }).load()).toEqual([]);
    });
  });

  it.each([
    ['Київ, до 2 кг', 4, kyiv, 60],
    ['Київ, 2.5 кг: +12 за неповний кілограм', 5, kyiv, 72],
    ['інше місто', 4, lviv, 90],
    ['місто не вказано', 4, {}, 90],
    ['адреси ще немає', 4, undefined, 0],
    ['безкоштовно від 2000', 20, lviv, 0],
  ])('доставка: %s', async (_name, qty, address, cost) => {
    const cart = create(Cart);
    await cart.addItem(A, qty);
    expect(cart.getShipping(address)).toBe(cost);
  });

  it('поріг безкоштовної доставки рахується до знижки', async () => {
    const cart = create(Cart);
    await cart.addItem({ ...A, price: 2000 });
    await cart.applyPromo('BLACKFRIDAY');
    expect(await cart.checkout(null, kyiv)).toMatchObject({ shipping: 0, total: 1500 });
  });

  it('новий кошик відновлює товари й промокод зі сховищ', async () => {
    const storage = memoryStorage();
    const session = memoryStorage();
    const cart = create(Cart, { storage, session });
    await cart.addItem(A);
    await cart.applyPromo('SAVE10');

    const restored = create(Cart, { storage, session });
    expect(await restored.load()).toEqual([{ ...A, qty: 1 }]);
    expect(await restored.checkout()).toMatchObject({ total: 90 });
  });
});

describe.each([original])('%s: три копії розрахунку знижки', (_version, Cart) => {
  it.each([
    ['10 штук', 10, null, undefined, 100, 1000, 900],
    ['BLACKFRIDAY і лояльність', 1, 'BLACKFRIDAY', { orders: 10 }, 25, 65, 75],
    ['5 замовлень', 1, null, { orders: 5 }, 0, 90, 100],
    ['SAVE10 і лояльність', 1, 'SAVE10', { orders: 6 }, 20, 80, 81],
    ['промокод малими літерами', 1, 'save10', undefined, 0, 100, 90],
  ])('%s', async (_name, qty, promo, user, discount, shown, charged) => {
    const cart = create(Cart);
    await cart.addItem(A, qty);
    if (promo) await cart.applyPromo(promo);
    expect(cart.getDiscount(user)).toBe(discount);
    expect(cart.getTotal(user)).toBe(shown);
    expect((await cart.checkout(user)).total).toBe(charged);
  });

  it('суми не округлюються до копійок', async () => {
    const cart = create(Cart);
    await cart.addItem({ ...A, price: 0.1 }, 3);
    expect(cart.getSubtotal()).toBe(0.30000000000000004);
  });
});

describe.each([original])('%s: граничні значення', (_version, Cart) => {
  it('кількість 0 додає одну штуку', async () => {
    const cart = create(Cart);
    expect(await cart.addItem(A, 0)).toBe(true);
    expect(cart.getSubtotal()).toBe(100);
  });

  it('від’ємна кількість робить суму від’ємною', async () => {
    const cart = create(Cart);
    await cart.addItem(A, -3);
    expect(cart.getSubtotal()).toBe(-300);
  });

  it('кількість рядком склеюється: 2 і 1 дають 21', async () => {
    const cart = create(Cart);
    await cart.addItem(A, '2');
    await cart.addItem(A, '1');
    expect(cart.getSubtotal()).toBe(2100);
  });

  it('залишок не враховує те, що вже в кошику, а updateQuantity його не перевіряє', async () => {
    const cart = create(Cart, { stock: stockOf(5) });
    await cart.addItem(A, 4);
    expect(await cart.addItem(A, 4)).toBe(true);
    expect(await cart.updateQuantity(1, 1000)).toBe(true);
  });

  it('кількість 0 лишає товар у кошику, і замовлення складається лише з доставки', async () => {
    const cart = create(Cart);
    await cart.addItem(A);
    await cart.updateQuantity(1, 0);
    expect(await cart.checkout(null, kyiv)).toMatchObject({ success: true, total: 60 });
  });

  it('видалення невідомого товару видаляє останній', async () => {
    const cart = create(Cart);
    await cart.addItem(A);
    await cart.addItem(B);
    await cart.removeItem(99);
    expect(cart.items).toMatchObject([{ id: 1 }]);
  });

  it('похибка дробів додає зайвий кілограм: 3 кг коштують як 4', async () => {
    const cart = create(Cart);
    await cart.addItem({ ...A, weight: 0.2 }, 3);
    await cart.addItem({ ...B, weight: 0.8 }, 3);
    expect(cart.getShipping(kyiv)).toBe(84);
  });

  it('товар без ціни робить суму NaN', async () => {
    const cart = create(Cart);
    await cart.addItem({ id: 3, name: 'C' });
    expect(cart.getSubtotal()).toBeNaN();
  });

  it('порожній кошик має доставку, а вага 0 рахується як 0.5 кг', async () => {
    const cart = create(Cart);
    expect(cart.getTotal(null, lviv)).toBe(90);
    await cart.addItem({ ...A, price: 10, weight: 0 }, 10);
    expect(cart.getShipping(kyiv)).toBe(96);
  });

  it('applyPromo без аргументу падає, а покупець без лічильника отримує NaN', async () => {
    const cart = create(Cart);
    await expect(async () => cart.applyPromo()).rejects.toThrow(TypeError);
    const user = {} as { orders?: number };
    await cart.addItem(A);
    await cart.checkout(user);
    expect(user.orders).toBeNaN();
  });
});

describe.each([original])('%s: збої сховища', (_version, Cart) => {
  it.each([
    ['зламаний JSON', '{oops', SyntaxError],
    ['null', 'null', TypeError],
  ])('%s: load падає', async (_name, cart, error) => {
    await expect(async () => create(Cart, { storage: memoryStorage({ cart }) }).load()).rejects.toThrow(error);
  });

  it('браузер заборонив доступ до сховища: кошик не створюється', () => {
    const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { get: () => { throw new Error('SecurityError'); }, configurable: true });
    try {
      expect(() => new Cart(null, stockOf(1))).toThrow('SecurityError');
    } finally {
      if (before) Object.defineProperty(globalThis, 'localStorage', before);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });

  it('об’єкт без items: load проходить, а наступний розрахунок падає', async () => {
    const cart = create(Cart, { storage: memoryStorage({ cart: '{}' }) });
    await cart.load();
    expect(() => cart.getSubtotal()).toThrow(TypeError);
  });

  it('переповнене сховище: addItem падає, але товар уже в кошику', async () => {
    const storage = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
    const cart = create(Cart, { storage });
    await expect(async () => cart.addItem(A)).rejects.toThrow('QuotaExceededError');
    expect(cart.getSubtotal()).toBe(100);
  });

  it('використаний промокод повертається після перезавантаження сторінки', async () => {
    const storage = memoryStorage();
    const session = memoryStorage();
    const cart = create(Cart, { storage, session });
    await cart.addItem(A);
    await cart.applyPromo('SAVE10');
    await cart.checkout();

    const next = create(Cart, { storage, session });
    await next.load();
    await next.addItem(A);
    expect(await next.checkout()).toMatchObject({ total: 90 });
  });
});

describe.each([original])('%s: склад відповідає через Promise', (_version, Cart) => {
  it('перевірка залишку мовчки не працює', async () => {
    const cart = create(Cart, { stock: { getStock: async () => 0 } });
    expect(await cart.addItem(A, 5)).toBe(true);
    expect(await cart.checkout()).toMatchObject({ success: true });
  });
});
