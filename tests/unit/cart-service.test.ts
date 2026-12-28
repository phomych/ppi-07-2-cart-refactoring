import { CartService } from '../../src/cart-service';
import { CartError } from '../../src/types';
import type { Customer, Product } from '../../src/types';
import { A, B, kyiv, lviv, memoryStorage, stockOf } from '../helpers';

const create = (stock = 100) => new CartService(memoryStorage(), stockOf(stock), memoryStorage());

describe('кількість', () => {
  it.each([0, -3, 1.5, NaN, 'abc', null])('addItem відхиляє %p, кошик не змінюється', async (qty) => {
    const cart = create();
    await expect(async () => cart.addItem(A, qty as number)).rejects.toThrow(CartError);
    expect(cart.items).toEqual([]);
  });

  it('рядки з поля форми рахуються як числа', async () => {
    const cart = create();
    await cart.addItem(A, '2');
    await cart.addItem(A, '1');
    expect(cart.items).toMatchObject([{ qty: 3 }]);
    await cart.updateQuantity(1, '5');
    expect(cart.getSubtotal()).toBe(500);
  });

  it('залишок порівнюється з усім, що вже в кошику', async () => {
    const cart = create(5);
    expect(await cart.addItem(A, 4)).toBe(true);
    expect(await cart.addItem(A, 2)).toBe(false);
    expect(await cart.addItem(A, 1)).toBe(true);
    expect(await cart.updateQuantity(1, 6)).toBe(false);
    expect(cart.items).toMatchObject([{ qty: 5 }]);
    expect(await cart.updateQuantity(1, 2)).toBe(true);
  });

  it('updateQuantity(0) прибирає товар із кошика', async () => {
    const cart = create();
    await cart.addItem(A);
    expect(await cart.updateQuantity(1, 0)).toBe(true);
    expect(cart.items).toEqual([]);
    expect(await cart.checkout(null, kyiv)).toEqual({ success: false, error: 'EMPTY_CART' });
  });

  it('updateQuantity відхиляє від’ємне число', async () => {
    const cart = create();
    await cart.addItem(A, 2);
    await expect(async () => cart.updateQuantity(1, -1)).rejects.toThrow(CartError);
    expect(cart.getSubtotal()).toBe(200);
  });
});

describe('інші граничні значення', () => {
  it('видалення невідомого товару нічого не змінює', async () => {
    const cart = create();
    await cart.addItem(A);
    await cart.addItem(B);
    expect(await cart.removeItem(99)).toBe(false);
    expect(await cart.removeItem(1)).toBe(true);
    expect(cart.items).toMatchObject([{ id: 2 }]);
  });

  it('порожній кошик не має доставки, вага 0 лишається нулем', async () => {
    const cart = create();
    expect(cart.getTotal(null, lviv)).toBe(0);
    await cart.addItem({ ...A, price: 10, weight: 0 }, 10);
    expect(cart.getShipping(kyiv)).toBe(60);
  });

  it('дробова вага рахується без похибки', async () => {
    const cart = create();
    await cart.addItem({ ...A, weight: 0.2 }, 3);
    await cart.addItem({ ...B, weight: 0.8 }, 3);
    expect(cart.getShipping(kyiv)).toBe(72);
  });

  it.each([{ price: undefined }, { price: NaN }, { price: -1 }, { price: '100' }, { weight: -1 }, { weight: NaN }])(
    'товар із %p не потрапляє в кошик',
    async (wrong) => {
      const cart = create();
      await expect(cart.addItem({ ...A, ...wrong } as Product)).rejects.toThrow(CartError);
      expect(cart.items).toEqual([]);
    },
  );

  it('безкоштовний товар дозволено, вага null рахується як 0.5 кг', async () => {
    const cart = create();
    expect(await cart.addItem({ ...A, price: 0, weight: null as unknown as undefined })).toBe(true);
    expect(cart.items).toMatchObject([{ price: 0, weight: 0.5 }]);
  });

  it('після оформлення той самий кошик не має знижки', async () => {
    const cart = create();
    await cart.addItem(A);
    await cart.applyPromo('SAVE10');
    await cart.checkout();
    await cart.addItem(A);
    expect(cart.getTotal()).toBe(100);
  });

  it.each([undefined, null, 10, {}])('applyPromo(%p) повертає false', async (code) => {
    const cart = create();
    expect(await cart.applyPromo(code as unknown as string)).toBe(false);
    expect(cart.promo).toBeNull();
  });

  it('покупець без лічильника отримує 1 замовлення', async () => {
    const cart = create();
    const user = {} as Customer;
    await cart.addItem(A);
    await cart.checkout(user);
    expect(user.orders).toBe(1);
  });

  it('суми округлюються до копійок', async () => {
    const cart = create();
    await cart.addItem({ ...A, price: 0.1 }, 3);
    expect(cart.getSubtotal()).toBe(0.3);
    expect(cart.getTotal()).toBe(0.3);
  });
});
