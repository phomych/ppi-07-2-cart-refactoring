// cart-service.js
'use strict';

const { DiscountCalculator } = require('./discount-calculator');
const { DEFAULT_WEIGHT, PROMO_CODES } = require('./pricing-rules');
const { ShippingCalculator } = require('./shipping-calculator');

function CartService(storage, inventory, session) {
  this.storage = storage || localStorage;
  this.session = session ||
    (typeof sessionStorage !== 'undefined' ? sessionStorage : this.storage);
  this.inventory = inventory;
  this.items = [];
  this.promo = null;
  this.discounts = new DiscountCalculator();
  this.shipping = new ShippingCalculator();
}

CartService.prototype._indexOf = function (productId) {
  for (var i = 0; i < this.items.length; i++) {
    if (this.items[i].id === productId) {
      return i;
    }
  }
  return -1;
};

CartService.prototype.addItem = function (product, qty) {
  qty = qty || 1;
  if (this.inventory.getStock(product.id) < qty) {
    return false;
  }
  var index = this._indexOf(product.id);
  if (index > -1) {
    this.items[index].qty += qty;
  } else {
    this.items.push({
      id: product.id,
      name: product.name,
      price: product.price,
      weight: product.weight || DEFAULT_WEIGHT,
      qty: qty
    });
  }
  this.save();
  return true;
};

CartService.prototype.removeItem = function (productId) {
  this.items.splice(this._indexOf(productId), 1);
  this.save();
};

CartService.prototype.updateQuantity = function (productId, qty) {
  var index = this._indexOf(productId);
  if (index === -1) {
    return false;
  }
  this.items[index].qty = qty;
  this.save();
  return true;
};

CartService.prototype.applyPromo = function (code) {
  if (!PROMO_CODES.has(code.toUpperCase())) {
    return false;
  }
  this.promo = code;
  this.session.setItem('promo', code);
  return true;
};

CartService.prototype.getSubtotal = function () {
  var sum = 0;
  for (var i = 0; i < this.items.length; i++) {
    sum += this.items[i].price * this.items[i].qty;
  }
  return sum;
};

CartService.prototype.getDiscount = function (user) {
  return this.discounts.shownDiscount(this.items, this.promo, user);
};

CartService.prototype.getShipping = function (address) {
  return this.shipping.calculate(this.items, address, this.getSubtotal());
};

CartService.prototype.getTotal = function (user, address) {
  var total = this.discounts.shownPrice(this.items, this.promo, user) + this.getShipping(address);
  return Math.round(total * 100) / 100;
};

CartService.prototype.checkout = function (user, address) {
  if (this.items.length === 0) {
    return { success: false, error: 'EMPTY_CART' };
  }

  for (var i = 0; i < this.items.length; i++) {
    var item = this.items[i];
    if (this.inventory.getStock(item.id) < item.qty) {
      return { success: false, error: 'OUT_OF_STOCK', productId: item.id };
    }
  }

  var subtotal = this.getSubtotal();
  var discounted = this.discounts.chargedPrice(this.items, this.promo, user);
  var shipping = this.getShipping(address);
  var order = {
    success: true,
    id: Date.now(),
    items: this.items,
    subtotal: subtotal,
    discount: subtotal - discounted,
    shipping: shipping,
    total: Number((discounted + shipping).toFixed(2))
  };
  this.storage.setItem('lastOrder', JSON.stringify(order));

  if (user) {
    user.orders += 1;
  }
  this.items = [];
  this.promo = null;
  this.save();
  return order;
};

CartService.prototype.load = function () {
  var raw = this.storage.getItem('cart');
  if (raw) {
    this.items = JSON.parse(raw).items;
  }
  this.promo = this.session.getItem('promo');
  return this.items;
};

CartService.prototype.save = function () {
  this.storage.setItem('cart', JSON.stringify({ items: this.items }));
};

module.exports = CartService;
