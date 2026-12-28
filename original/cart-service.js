// cart-service.js
'use strict';

function CartService(storage, inventory, session) {
  this.storage = storage || localStorage;
  this.session = session ||
    (typeof sessionStorage !== 'undefined' ? sessionStorage : this.storage);
  this.inventory = inventory;
  this.items = [];
  this.promo = null;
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
      weight: product.weight || 0.5,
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
  var upper = code.toUpperCase();
  if (upper !== 'SAVE10' && upper !== 'SAVE15' && upper !== 'BLACKFRIDAY') {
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
  var subtotal = this.getSubtotal();
  var discount = 0;
  for (var i = 0; i < this.items.length; i++) {
    var item = this.items[i];
    if (item.qty >= 10) {
      discount += item.price * item.qty * 0.1;
    }
  }
  if (this.promo === 'SAVE10') {
    discount += subtotal * 0.1;
  } else if (this.promo === 'SAVE15') {
    discount += subtotal * 0.15;
  } else if (this.promo === 'BLACKFRIDAY') {
    discount += subtotal * 0.25;
  }
  if (user && user.orders > 5) {
    discount += subtotal * 0.1;
  }
  if (discount > subtotal * 0.25) {
    discount = subtotal * 0.25;
  }
  return Math.round(discount * 100) / 100;
};

CartService.prototype.getShipping = function (address) {
  if (!address) {
    return 0;
  }
  var weight = 0;
  for (var i = 0; i < this.items.length; i++) {
    weight += this.items[i].weight * this.items[i].qty;
  }
  var cost = address.city === 'Київ' ? 60 : 90;
  if (weight > 2) {
    cost += Math.ceil(weight - 2) * 12;
  }
  if (this.getSubtotal() >= 2000) {
    cost = 0;
  }
  return cost;
};

CartService.prototype.getTotal = function (user, address) {
  var subtotal = this.getSubtotal();
  var rate = 0;
  if (this.promo == 'SAVE10') rate = 0.1;
  if (this.promo == 'SAVE15') rate = 0.15;
  if (this.promo == 'BLACKFRIDAY') rate = 0.25;
  if (user && user.orders >= 5) rate += 0.1;

  var total = subtotal - subtotal * rate;
  for (var i = 0; i < this.items.length; i++) {
    if (this.items[i].qty > 10) {
      total -= this.items[i].price * this.items[i].qty * 0.1;
    }
  }
  total += this.getShipping(address);
  return Math.round(total * 100) / 100;
};

CartService.prototype.checkout = function (user, address) {
  if (this.items.length === 0) {
    return { success: false, error: 'EMPTY_CART' };
  }

  var subtotal = 0;
  var discounted = 0;
  for (var i = 0; i < this.items.length; i++) {
    var item = this.items[i];
    if (this.inventory.getStock(item.id) < item.qty) {
      return { success: false, error: 'OUT_OF_STOCK', productId: item.id };
    }
    var line = item.price * item.qty;
    subtotal += line;
    if (item.qty >= 10) {
      line -= line * 0.1;
    }
    discounted += line;
  }

  var code = this.promo ? this.promo.toUpperCase() : '';
  if (code === 'SAVE10') {
    discounted -= discounted * 0.1;
  } else if (code === 'SAVE15') {
    discounted -= discounted * 0.15;
  } else if (code === 'BLACKFRIDAY') {
    discounted -= discounted * 0.25;
  }
  if (user && user.orders > 5) {
    discounted -= discounted * 0.1;
  }
  if (discounted < subtotal * 0.75) {
    discounted = subtotal * 0.75;
  }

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
