'use strict';

const subtotalOf = (items) => items.reduce((sum, item) => sum + item.price * item.qty, 0);

// Три копії з CartService перенесено як є. Вони дають різні результати, це виправляється окремим кроком
class DiscountCalculator {
  /** З getDiscount: знижки додаються, разом не більше 25 % */
  shownDiscount(items, promo, user) {
    const subtotal = subtotalOf(items);
    let discount = 0;
    for (const item of items) {
      if (item.qty >= 10) {
        discount += item.price * item.qty * 0.1;
      }
    }
    if (promo === 'SAVE10') {
      discount += subtotal * 0.1;
    } else if (promo === 'SAVE15') {
      discount += subtotal * 0.15;
    } else if (promo === 'BLACKFRIDAY') {
      discount += subtotal * 0.25;
    }
    if (user && user.orders > 5) {
      discount += subtotal * 0.1;
    }
    return Math.round(Math.min(discount, subtotal * 0.25) * 100) / 100;
  }

  /** З getTotal: знижки додаються без обмеження */
  shownPrice(items, promo, user) {
    const subtotal = subtotalOf(items);
    let rate = 0;
    if (promo === 'SAVE10') rate = 0.1;
    if (promo === 'SAVE15') rate = 0.15;
    if (promo === 'BLACKFRIDAY') rate = 0.25;
    if (user && user.orders >= 5) rate += 0.1;

    let price = subtotal - subtotal * rate;
    for (const item of items) {
      if (item.qty > 10) {
        price -= item.price * item.qty * 0.1;
      }
    }
    return price;
  }

  /** З checkout: знижки множаться, разом не більше 25 % */
  chargedPrice(items, promo, user) {
    let price = 0;
    for (const item of items) {
      const line = item.price * item.qty;
      price += item.qty >= 10 ? line - line * 0.1 : line;
    }
    const code = promo ? promo.toUpperCase() : '';
    if (code === 'SAVE10') {
      price -= price * 0.1;
    } else if (code === 'SAVE15') {
      price -= price * 0.15;
    } else if (code === 'BLACKFRIDAY') {
      price -= price * 0.25;
    }
    if (user && user.orders > 5) {
      price -= price * 0.1;
    }
    return Math.max(price, subtotalOf(items) * 0.75);
  }
}

module.exports = { DiscountCalculator };
