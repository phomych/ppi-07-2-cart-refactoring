import { CartError } from './types';

/** Ціна або вага: скінченне число від 0 */
export const isAmount = (value: unknown) => Number.isFinite(value) && (value as number) >= 0;

/**
 * Приймає ціле число або рядок із цифрами (значення поля форми).
 * @throws {CartError} якщо це не ціле число або воно менше за min
 */
export function parseQuantity(value: number | string, min: number): number {
  const quantity = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < min) {
    throw new CartError(`Кількість має бути цілим числом від ${min}, отримано: ${String(value)}`);
  }
  return quantity;
}
