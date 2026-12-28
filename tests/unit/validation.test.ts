import { parseQuantity } from '../../src/validation';
import { CartError } from '../../src/types';

describe('parseQuantity', () => {
  it.each([[1, 1], ['7', 7], ['010', 10], [1000, 1000]])('%p приймає як %p', (value, expected) => {
    expect(parseQuantity(value, 1)).toBe(expected);
  });

  it.each([0, -1, 1.5, NaN, Infinity, 1e20, '', ' ', '-2', '1.5', '2abc', null, undefined, {}, true, [3]])(
    'відхиляє %p',
    (value) => {
      expect(() => parseQuantity(value as number, 1)).toThrow(CartError);
    },
  );

  it('приймає 0, якщо це дозволено', () => {
    expect(parseQuantity(0, 0)).toBe(0);
    expect(() => parseQuantity(-1, 0)).toThrow(CartError);
  });
});
