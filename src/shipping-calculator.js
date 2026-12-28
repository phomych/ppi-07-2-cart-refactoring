'use strict';

class ShippingCalculator {
  calculate(items, address, subtotal) {
    if (!address || subtotal >= 2000) {
      return 0;
    }
    const weight = items.reduce((sum, item) => sum + item.weight * item.qty, 0);
    const base = address.city === 'Київ' ? 60 : 90;
    return weight > 2 ? base + Math.ceil(weight - 2) * 12 : base;
  }
}

module.exports = { ShippingCalculator };
