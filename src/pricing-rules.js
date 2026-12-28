'use strict';

// Усі ціни й відсотки магазину в одному місці. Суми у гривнях, вага в кілограмах

const PROMO_CODES = new Map([
  ['SAVE10', 0.1],
  ['SAVE15', 0.15],
  ['BLACKFRIDAY', 0.25],
]);

/** Знижка на позицію, якщо одного товару щонайменше стільки штук */
const BULK = { minQuantity: 10, rate: 0.1 };

/** Знижка покупцеві, який зробив більше замовлень, ніж вказано */
const LOYALTY = { ordersOver: 5, rate: 0.1 };

/** Усі знижки разом не перевищують цієї частки суми */
const MAX_DISCOUNT = 0.25;

const SHIPPING = {
  capital: 'Київ',
  capitalPrice: 60,
  otherPrice: 90,
  includedWeight: 2,
  extraKilogramPrice: 12,
  freeFrom: 2000,
};

const DEFAULT_WEIGHT = 0.5;

module.exports = { PROMO_CODES, BULK, LOYALTY, MAX_DISCOUNT, SHIPPING, DEFAULT_WEIGHT };
