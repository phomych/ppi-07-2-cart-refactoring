import { CartService } from '../../src/cart-service';
import { CartStorage } from '../../src/cart-storage';
import { A, memoryStorage, stockOf } from '../helpers';

const line = { ...A, qty: 2 };
const broken = {
  getItem: () => { throw new Error('SecurityError'); },
  setItem: () => { throw new Error('QuotaExceededError'); },
};

let log: jest.SpyInstance;
beforeEach(() => {
  log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => log.mockRestore());

describe('CartStorage', () => {
  it('повертає те, що зберегло', async () => {
    const storage = new CartStorage(memoryStorage(), memoryStorage());
    expect(await storage.loadItems()).toEqual([]);
    expect(await storage.loadPromo()).toBeNull();
    await storage.saveItems([line]);
    await storage.savePromo('SAVE10');
    expect(await storage.loadItems()).toEqual([line]);
    expect(await storage.loadPromo()).toBe('SAVE10');
    await storage.savePromo(null);
    expect(await storage.loadPromo()).toBeNull();
    expect(log).not.toHaveBeenCalled();
  });

  it.each(['null', '{}', '[]', '5', '{"items":null}', '{"items":{}}'])('%s: порожній кошик', async (cart) => {
    expect(await new CartStorage(memoryStorage({ cart })).loadItems()).toEqual([]);
  });

  it('зламаний JSON: порожній кошик і запис у консолі', async () => {
    expect(await new CartStorage(memoryStorage({ cart: '{oops' })).loadItems()).toEqual([]);
    expect(log).toHaveBeenCalledTimes(1);
  });

  it('пропускає зіпсовані позиції, правильні лишає', async () => {
    const items = [
      null, 5, {},
      { ...line, id: undefined }, { ...line, name: 7 },
      { ...line, price: '100' }, { ...line, price: -1 }, { ...line, weight: null },
      { ...line, qty: 0 }, { ...line, qty: 1.5 }, { ...line, qty: '2' },
      line, { ...line, id: 'sku-7', price: 0, weight: 0 },
    ];
    const cart = JSON.stringify({ items });
    expect(await new CartStorage(memoryStorage({ cart })).loadItems()).toEqual(items.slice(-2));
  });
});

describe('кошик без робочого сховища', () => {
  it('додає товари й оформлює замовлення', async () => {
    const cart = new CartService(broken, stockOf(100), broken);
    expect(await cart.load()).toEqual([]);
    expect(await cart.addItem(A)).toBe(true);
    expect(await cart.applyPromo('SAVE10')).toBe(true);
    expect(await cart.checkout()).toMatchObject({ success: true, total: 90 });
    expect(log).toHaveBeenCalled();
  });
});

it('використаний промокод не діє на наступне замовлення', async () => {
  const storage = memoryStorage();
  const session = memoryStorage();
  const cart = new CartService(storage, stockOf(100), session);
  await cart.addItem(A);
  await cart.applyPromo('SAVE10');
  await cart.checkout();

  const next = new CartService(storage, stockOf(100), session);
  await next.load();
  await next.addItem(A);
  expect(await next.checkout()).toMatchObject({ discount: 0, total: 100 });
});

describe('сховища браузера за замовчуванням', () => {
  const globals = globalThis as { localStorage?: unknown; sessionStorage?: unknown };
  const saved = ['localStorage', 'sessionStorage'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
  const define = (key: string, value: unknown) => Object.defineProperty(globals, key, { value, configurable: true });
  afterEach(() => {
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globals, key, descriptor);
      else delete globals[key as 'localStorage'];
    }
  });

  it('кошик пишеться в localStorage, промокод у sessionStorage', async () => {
    const [local, session] = [memoryStorage(), memoryStorage()];
    define('localStorage', local);
    define('sessionStorage', session);
    const cart = new CartService(null, stockOf(100));
    await cart.addItem(A);
    await cart.applyPromo('SAVE10');
    expect(local.getItem('cart')).toContain('"qty":1');
    expect(session.getItem('promo')).toBe('SAVE10');
  });

  it('доступ до сховищ заборонено: кошик працює, але не зберігається', async () => {
    const denied = { get: () => { throw new Error('SecurityError'); }, configurable: true };
    Object.defineProperty(globals, 'localStorage', denied);
    Object.defineProperty(globals, 'sessionStorage', denied);
    const cart = new CartService(null, stockOf(100));
    expect(log).toHaveBeenCalledTimes(2);
    expect(await cart.load()).toEqual([]);
    expect(await cart.addItem(A)).toBe(true);
    expect(await cart.checkout()).toMatchObject({ success: true, total: 100 });
  });

  it('без sessionStorage промокод пишеться поруч із кошиком', async () => {
    const local = memoryStorage();
    define('localStorage', local);
    define('sessionStorage', undefined);
    await new CartService(null, stockOf(100)).applyPromo('SAVE10');
    expect(local.getItem('promo')).toBe('SAVE10');
  });
});
