# Сесія роботи з ШІ

Промпти й відповіді скопійовано без змін. Обидві сесії виконано в Claude Sonnet 5.6. Тести, кроки рефакторингу й перевірку порад зробив агент Claude Code (Opus 5.6).

## Legacy-модуль за описом

### Промпт

~~~~text
[РОЛЬ] Ти автор навчальних матеріалів із рефакторингу.

[КОНТЕКСТ] Для практичної роботи потрібен правдоподібний legacy-модуль, який студент потім покриє characterization-тестами й перероблятиме крок за кроком. Викладач дав лише опис модуля:

Модуль CartService виконує:
- додавання та видалення товарів;
- розрахунок знижок (промокоди, кількісні знижки, лояльність);
- перевірку наявності на складі;
- розрахунок доставки (за вагою та адресою);
- збереження в localStorage / sessionStorage.

Відомі проблеми, які мають бути в коді:
1. God Object: CartService робить усе.
2. Magic numbers: знижки захардкоджені, 0.1, 0.15, 0.25.
3. Логіка розрахунку знижок продубльована у 3 місцях.
4. Немає обробки граничних випадків (від'ємна кількість, нуль).
5. Parse/serialize JSON без try-catch.
6. Синхронні операції там, де має бути Promise.

[ЗАВДАННЯ] Напиши один файл cart-service.js з таким модулем, 130-200 рядків.

[ВИМОГИ]
- Стиль 2015 року: CommonJS, var, прототипи або об'єкт із методами. Без TypeScript.
- Код має працювати для звичайних випадків. Не роби його навмисно абсурдним: такі модулі справді зустрічаються.
- Залежності глобальні або передаються в конструктор: storage (об'єкт із getItem і setItem) та inventory з синхронним getStock(productId).
- Методи: addItem, removeItem, updateQuantity, applyPromo, getSubtotal, getDiscount, getShipping, getTotal, checkout, load, save. Кілька з них рахують знижку самостійно, і копії трохи різняться між собою, як це буває після багатьох правок.
- Ціни у гривнях як дробові числа.
- Без коментарів, які підказують проблеми.

[ФОРМАТ ВІДПОВІДІ] Файл cart-service.js в одному блоці коду з назвою в заголовку. Далі список місць, де поведінка неочевидна або помилкова, з конкретними прикладами викликів: він знадобиться для characterization-тестів.
~~~~

### Відповідь ШІ (без змін)

~~~~markdown
```js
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
```

## Карта поведінки для characterization-тестів

Очікувані значення я вивів із читання коду, код не запускав. Перший прогін тестів їх перевірить.

### Підготовка

Кожен приклад починається з нового кошика. Третій аргумент передавайте завжди: у нових версіях Node є глобальний `sessionStorage`, і тести можуть ділити стан між собою.

```js
function mem() {
  var data = {};
  return {
    getItem: function (k) { return k in data ? data[k] : null; },
    setItem: function (k, v) { data[k] = String(v); }
  };
}
var stock = { getStock: function () { return 100; } };
var cart = new CartService(mem(), stock, mem());

var A = { id: 1, name: 'A', price: 100, weight: 0.5 };
var B = { id: 2, name: 'B', price: 50, weight: 1 };
var kyiv = { city: 'Київ' };
```

### Розбіжності між копіями знижки

| Сценарій | `getDiscount` | `getTotal` | `checkout().total` |
|---|---|---|---|
| `addItem(A, 10)` | 100 | **1000** | 900 |
| `addItem(A, 11)` | 110 | 990 | 990 |
| `A`, `BLACKFRIDAY`, `{orders: 10}` | 25 | **65** | 75 |
| `A`, `{orders: 5}` | 0 | **90** | 100 |
| `A`, `SAVE10`, `{orders: 6}` | 20 | 80 | **81** (знижки перемножуються) |
| `A`, `applyPromo('save10')` повертає `true` | **0** | **100** | 90 |

`user` передається першим аргументом у всі три методи. `checkout` змінює кошик і `user`, тому викликайте його останнім.

### Додавання, зміна, видалення

| Виклики | Результат |
|---|---|
| `addItem(A, 0)` | `true`, додано 1 штуку |
| `addItem(A, -3)` | `true`, `getSubtotal() === -300` |
| `addItem(A, '2'); addItem(A, '1')` | `qty === '21'`, `getSubtotal() === 2100` |
| залишок 5: `addItem(A, 4); addItem(A, 4)` | обидва `true`, у кошику 8; `checkout()` дає `OUT_OF_STOCK` |
| `addItem(A, 1); addItem({id: 1, price: 200}, 1)` | `getSubtotal() === 200`, нова ціна ігнорується |
| `addItem(A); updateQuantity(1, 1000)` | `true`, залишок не перевіряється |
| `addItem(A); updateQuantity(1, 0); checkout(null, kyiv)` | успіх, `total === 60` (тільки доставка) |
| `addItem(A); addItem(B); removeItem(99)` | **видаляється B** |
| `addItem(A); addItem(B); removeItem('1')` | **видаляється B**, а не A |

### Доставка й округлення

| Виклики | Результат |
|---|---|
| порожній кошик, `getShipping({city: 'Львів'})` | 90 |
| `getShipping({city: 'київ'})` або `getShipping({})` | 90 |
| `getShipping()` | 0 |
| `addItem(A, 4)` / `addItem(A, 5)`, `getShipping(kyiv)` | 60 / 72 |
| `addItem({id: 4, price: 10, weight: 0}, 10); getShipping(kyiv)` | 96, бо вага 0 замінюється на 0.5 |
| `addItem({id: 6, price: 2000}); applyPromo('BLACKFRIDAY'); getTotal(null, kyiv)` | 1500: доставка безкоштовна, бо поріг рахується до знижки |
| `addItem({id: 5, price: 0.1}, 3)` | `getSubtotal() === 0.30000000000000004`, `getTotal() === 0.3` |

### Промокоди, стан, сховище

- `applyPromo('SAVE15'); applyPromo('XXX')`: другий виклик повертає `false`, попередній код лишається.
- `applyPromo()` кидає `TypeError`.
- `applyPromo('SAVE10'); addItem(A); checkout(); load()`: промокод **повертається**, бо в `session` його не очищено.
- `var u = {orders: 5}`: перший `checkout(u)` не дає знижки за лояльність, а наступний уже дає, бо метод змінює `u.orders`.
- `checkout({})` записує в `orders` значення `NaN`.
- `storage.setItem('cart', '{oops'); load()` кидає `SyntaxError`.
- `storage.setItem('cart', 'null'); load()` кидає `TypeError`.
- `storage.setItem('cart', '{}'); load()` повертає `undefined`, а наступний `getSubtotal()` падає.
- Якщо `setItem` кидає помилку (переповнене сховище), `addItem` падає, але товар уже лишився в `items`.

### Асинхронний склад

Нехай `getStock` повертає `Promise.resolve(0)`. Тоді `addItem(A, 5)` дає `true`, і `checkout()` теж проходить: порівняння `Promise < number` завжди `false`. Це хороший приклад для етапу переходу на Promise.

### Порада для тестів

`checkout` бере `id` з `Date.now()`, тому підмініть його або не порівнюйте це поле.
~~~~

## Огляд і план рефакторингу

### Промпт

~~~~text
[РОЛЬ] Ти досвідчений розробник TypeScript, який спеціалізується на рефакторингу legacy-коду.

[КОНТЕКСТ] Модуль кошика інтернет-магазину працює в браузері. Поведінку вже зафіксовано characterization-тестами. Рефакторинг буде поетапний: один крок = один коміт, після кожного кроку всі тести проходять. Очікувані кроки: виділити DiscountCalculator і ShippingCalculator, замінити magic numbers константами, додати перевірку вхідних даних, обгорнути роботу зі сховищем у try-catch, додати типи TypeScript, перевести перевірку складу на Promise.

[КОД]
```js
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
```

[ЗАВДАННЯ]
1. Порівняй три місця, де рахується знижка. Чим вони відрізняються і який варіант узяти за основу?
2. Запропонуй порядок кроків і поясни, чому саме такий.
3. Для кожного кроку назви, що може зламатися і якою має бути нова поведінка у граничних випадках.
4. Назви помилки в коді, яких немає в переліку кроків.

[ФОРМАТ] Стислий план українською, до 700 слів. Коду не потрібно, лише короткі фрагменти там, де без них незрозуміло.
~~~~

### Відповідь ШІ (без змін)

~~~~markdown
## 1. Три розрахунки знижки

| Правило | `getDiscount` | `getTotal` | `checkout` |
|---|---|---|---|
| Оптова | `qty >= 10` | `qty > 10` | `qty >= 10` |
| Лояльність | `orders > 5` | `orders >= 5` | `orders > 5` |
| Поєднання | сума | сума | послідовно |
| Ліміт 25% | є | **немає** | є |
| Промокод `save10` | ігнорує | ігнорує | приймає |

Приклад: 10 × 100 грн із `SAVE10` без користувача дає знижку **200, 100 і 190**.

За основу варто взяти `checkout`, бо саме ця сума потрапляє в замовлення. Але «сума чи послідовно» є бізнес-рішенням, тому погодьте його з власником продукту.

## 2. Порядок кроків

1. **Константи**: механічна зміна, спрощує наступні.
2. **ShippingCalculator**: одна реалізація, низький ризик.
3. **DiscountCalculator**: перенести всі три варіанти *без змін*.
4. **Уніфікація знижки**: окремий коміт, бо змінює поведінку.
5. **Типи**: структура вже стабільна, типи страхують далі.
6. **Перевірка входу**.
7. **try-catch**.
8. **Promise**: останнім, бо ламає публічний контракт.

Виправлення з п. 4 теж комітьте окремо, оновлюючи відповідні тести.

## 3. Ризики та межі

**Константи.** Можна злити різні за змістом значення (`0.1` опт і лояльність; `0.25` ліміт і BLACKFRIDAY) або «вирівняти» `>` та `>=`. Поведінка не змінюється.

**Доставка.** Зберегти: без адреси 0; від 2000 (до знижки) безкоштовно; рівно 2 кг без доплати. Порожній кошик з адресою коштує 60/90. Похибка float трохи понад 2 кг додає зайві 12 грн; виправляти окремо.

**Винесення знижки.** Ризик: загубити відмінності або порядок округлення. Перевірити `qty` 10/11, `orders` 5/6.

**Уніфікація.** `getDiscount` і `getTotal` почнуть повертати інші суми. Ціль: код у верхньому регістрі, поріг і послідовність як у `checkout`, одне округлення, `total = subtotal − discount + shipping`.

**Типи.** Може зламатися збірка чи CommonJS-імпорт (`export =`). `user` та `address` необов'язкові. Типи не перевіряють дані під час виконання.

**Перевірка входу.** Зараз `"2"` склеюється в `"12"`, а `0` стає `1`.
- `qty`: ціле ≥1, без аргументу 1, інакше `false`;
- `updateQuantity(id, 0)`: видалити або відхилити (вирішити);
- ціна й вага: скінченні, ≥0, вага `0` лишається `0`;
- нерядковий промокод: `false`;
- невідомий залишок: товару немає.

**try-catch.**
- Зіпсований JSON, `null` чи відсутній `items`: порожній кошик.
- `save` не вдався: кошик лишається в пам'яті, помилку повідомити.
- `lastOrder` не записався: `STORAGE_ERROR`, кошик і `orders` не чіпати.
- Не вдалося лише очистити кошик після запису замовлення: успіх із попередженням.
- Сам доступ до `localStorage` у конструкторі теж може кинути виняток.

**Promise.** Без `await` умова `Promise < qty` завжди `false`, тож перевірка мовчки пропускає все. Подвійний клік може створити два замовлення, а кошик може змінитися під час очікування. Потрібні блокування повторного `checkout` і заборона змін або знімок кошика. Відхилений запит дає `STOCK_CHECK_FAILED`, кошик зберігається.

## 4. Помилки поза переліком

- **`removeItem` з невідомим id видаляє останній товар** (`splice(-1, 1)`).
- **Промокод переживає замовлення**: `checkout` не видаляє його з `session`, і `load()` відновлює.
- `addItem` не враховує кількість, уже додану в кошик.
- `updateQuantity` не перевіряє склад.
- `checkout` без адреси дає безкоштовну доставку.
- `user.orders` змінюється лише в пам'яті цього модуля.
- `Date.now()` не гарантує унікальний id.
- Ціни зі сховища користувач може підмінити, тому сервер має перераховувати суму.

Почав би з перших двох. Тестів я не бачив, тож перевірте, чи не фіксують вони ці помилки як очікувану поведінку.
~~~~

## Критичний аналіз

**Сесія 1.** Модуль використано без змін як `original/cart-service.js`. Усі шість проблем із завдання в ньому є. Крім них, characterization-тести показали помилки, про які завдання не згадує: `removeItem` з невідомим id видаляє останній товар, а використаний промокод повертається після перезавантаження.

**Сесія 2.** План отримано після кроку 8 і звірено з готовим кодом.

| Твердження ШІ | Перевірка | Результат |
|---|---|---|
| Для 10 × 100 грн із `SAVE10` три місця дають знижку 200, 100 і 190 | Виконано на оригіналі | Так |
| Похибка дробів додає зайві 12 грн за доставку | Перебрано комбінації ваги | Так: 3 × 0.2 кг і 3 × 0.8 кг. Виправлено в кроці 9 |
| Саме звернення до `localStorage` може кинути помилку | Виконано на оригіналі | Так. Виправлено в кроці 10 |
| `Promise < qty` завжди хибне | Є окремий тест | Так, виправлено в кроці 8 |
| Неправильна кількість має повертати `false` | Порівняно з іншими значеннями `false` | Відхилено, використано `CartError` |
| Без запису `lastOrder` оформлення треба зупинити | Перевірено, що замовлення повертає сам метод | Відхилено |

ШІ не попередив, що після округлення сума може відрізнятися від оригіналу на копійку. Це показало порівняння на 3000 випадкових кошиків.
