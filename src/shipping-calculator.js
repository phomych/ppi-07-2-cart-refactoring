'use strict';

const { SHIPPING } = require('./pricing-rules');

class ShippingCalculator {
  calculate(items, address, subtotal) {
    if (!address || subtotal >= SHIPPING.freeFrom) {
      return 0;
    }
    const weight = items.reduce((sum, item) => sum + item.weight * item.qty, 0);
    const base = address.city === SHIPPING.capital ? SHIPPING.capitalPrice : SHIPPING.otherPrice;
    const extra = Math.max(0, Math.ceil(weight - SHIPPING.includedWeight));
    return base + extra * SHIPPING.extraKilogramPrice;
  }
}

module.exports = { ShippingCalculator };
