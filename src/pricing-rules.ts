// Усі ціни й відсотки магазину в одному місці. Суми у гривнях, вага в кілограмах

export const PROMO_CODES: ReadonlyMap<string, number> = new Map([
  ['SAVE10', 0.1],
  ['SAVE15', 0.15],
  ['BLACKFRIDAY', 0.25],
]);

/** Знижка на позицію, якщо одного товару щонайменше стільки штук */
export const BULK = { minQuantity: 10, rate: 0.1 };

/** Знижка покупцеві, який зробив більше замовлень, ніж вказано */
export const LOYALTY = { ordersOver: 5, rate: 0.1 };

/** Усі знижки разом не перевищують цієї частки суми */
export const MAX_DISCOUNT = 0.25;

export const SHIPPING = {
  capital: 'Київ',
  capitalPrice: 60,
  otherPrice: 90,
  includedWeight: 2,
  extraKilogramPrice: 12,
  freeFrom: 2000,
};

export const DEFAULT_WEIGHT = 0.5;
