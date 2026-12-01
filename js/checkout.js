/*
 * checkout.js — Захиалга баталгаажуулах (checkout.html)
 * Захиалгын бүтэц нь seed-data.js болон orders-help.js (orders.html) уншдагтай ижил:
 *   orderId, userId, createdAt, items[{productId,name,price,qty}], total,
 *   address, phone, paymentMethod, paymentStatus, orderStatus
 * Нэмэлт: shippingFee, note, checkoutToken
 */
(function (global, doc) {
  'use strict';

  var root = doc.querySelector('[data-co-root]');
  var Store = global.FTStorage;
  var Common = global.FTCommon || {};
  if (!root || !Store) {
    return;
  }

  var TOKEN_KEY = 'ft_checkout_token';
  var PHONE_RE = /^[0-9+\-\s]{8,15}$/;
  var SHIPPING_FEE = 0;

  function q(selector) {
    return root.querySelector(selector);
  }

  var el = {
    guest: q('[data-co-guest]'),
    empty: q('[data-co-empty]'),
    content: q('[data-co-content]'),
    success: q('[data-co-success]'),
    successId: q('[data-co-order-id]'),
    form: q('#checkoutForm'),
    address: q('#coAddress'),
    phone: q('#coPhone'),
    note: q('#coNote'),
    items: q('[data-co-items]'),
    subtotal: q('[data-co-subtotal]'),
    shipping: q('[data-co-shipping]'),
    total: q('[data-co-total]'),
    error: q('[data-co-error]'),
    submit: q('[data-co-submit]')
  };

  var submitting = false;
  var shownTotal = 0;
  var token = null;

  function esc(value) {
    if (Common.escapeHtml) {
      return Common.escapeHtml(value);
    }
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function money(amount) {
    return Store.formatPrice(amount);
  }

  function sget(key) {
    try {
      return global.sessionStorage.getItem(key);
    } catch (err) {
      return null;
    }
  }

  function sset(key, value) {
    try {
      global.sessionStorage.setItem(key, value);
    } catch (err) {
      /* ignore */
    }
  }

  function sdel(key) {
    try {
      global.sessionStorage.removeItem(key);
    } catch (err) {
      /* ignore */
    }
  }

  function getActiveUser() {
    var id = sget('activeUserId');
    if (!id) {
      return null;
    }
    var users = Store.readJSON(Store.KEYS.USERS, []);
    if (!Array.isArray(users)) {
      return null;
    }
    for (var i = 0; i < users.length; i += 1) {
      if (users[i] && users[i].id === id) {
        return users[i];
      }
    }
    return null;
  }

  function makeToken() {
    var saved = sget(TOKEN_KEY);
    if (saved) {
      return saved;
    }
    var fresh = 'co-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
    sset(TOKEN_KEY, fresh);
    return fresh;
  }

  function fieldError(input, message) {
    input.classList.toggle('is-invalid', Boolean(message));
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
    var err = doc.getElementById(input.id + 'Err');
    if (err) {
      err.textContent = message || '';
    }
  }

  function showError(messageHtml) {
    el.error.innerHTML = messageHtml;
    el.error.hidden = false;
  }

  function hideError() {
    el.error.hidden = true;
    el.error.innerHTML = '';
  }

  /* ---------- Сагсны шалгалт (үнэ, идэвхтэй төлөв, үлдэгдэл) ---------- */
  function buildLines() {
    var lines = [];
    var problems = [];
    var total = 0;

    Store.getCart().forEach(function (item) {
      var p = Store.getProductById(item.productId);
      if (!p) {
        problems.push('Бараа олдсонгүй (' + item.productId + ').');
        return;
      }
      var stock = Math.max(0, Math.floor(Number(p.stock) || 0));
      if (p.active === false) {
        problems.push('«' + p.name + '» одоогоор идэвхгүй байна.');
        return;
      }
      if (stock < item.qty) {
        problems.push('«' + p.name + '» барааны үлдэгдэл хүрэлцэхгүй байна (үлдэгдэл: ' + stock + ' ш).');
        return;
      }
      var price = Number(p.price) || 0;
      lines.push({ productId: p.id, name: p.name, price: price, qty: item.qty, product: p });
      total += price * item.qty;
    });

    return { lines: lines, problems: problems, total: total };
  }

  function nextOrderId(orders) {
    var prefix = 'FT-' + new Date().getFullYear() + '-';
    var max = 1000;
    var used = {};
    orders.forEach(function (o) {
      var id = String(o.orderId || '');
      used[id] = true;
      if (id.indexOf(prefix) === 0) {
        var n = parseInt(id.slice(prefix.length), 10);
        if (isFinite(n) && n > max) {
          max = n;
        }
      }
    });
    var next = max + 1;
    while (used[prefix + next]) {
      next += 1;
    }
    return prefix + next;
  }

  /* ---------- Дэлгэцийн төлөв ---------- */
  function renderSummary() {
    var data = buildLines();
    shownTotal = data.total;

    el.items.innerHTML = data.lines
      .map(function (line) {
        return (
          '<li class="co-item"><span class="co-item-name">' + esc(line.name) + ' &times; ' + line.qty + '</span>' +
          '<span class="fw-semibold text-nowrap">' + esc(money(line.price * line.qty)) + '</span></li>'
        );
      })
      .join('');
    el.subtotal.textContent = money(data.total);
    el.shipping.textContent = money(SHIPPING_FEE);
    el.total.textContent = money(data.total + SHIPPING_FEE);

    if (data.problems.length > 0) {
      showError(
        '<strong>Сагсаа шалгана уу:</strong><ul class="mb-2">' +
          data.problems.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') +
          '</ul><a href="cart.html" class="alert-link">Сагс руу буцах</a>'
      );
    }
    el.submit.disabled = data.problems.length > 0 || data.lines.length === 0;
    return data;
  }

  function showPanel(name) {
    el.guest.hidden = name !== 'guest';
    el.empty.hidden = name !== 'empty';
    el.content.hidden = name !== 'content';
    el.success.hidden = name !== 'success';
  }

  /* ---------- Захиалга үүсгэх ---------- */
  function placeOrder(formValues) {
    var user = getActiveUser();
    if (!user) {
      return { ok: false, message: 'Нэвтрээгүй байна. Эхлээд нэвтэрнэ үү.' };
    }

    var fresh = buildLines();
    if (fresh.problems.length > 0 || fresh.lines.length === 0) {
      renderSummary();
      return { ok: false, message: 'Сагсны мэдээлэл өөрчлөгдсөн байна. Сагсаа шалгана уу.' };
    }
    if (fresh.total !== shownTotal) {
      renderSummary();
      return { ok: false, message: 'Барааны үнэ шинэчлэгдсэн байна. Нийт дүнгээ шалгаад дахин баталгаажуулна уу.' };
    }

    var orders = Store.getOrders();

    // Давхар дарагдсан эсэх: ижил checkoutToken-той захиалга аль хэдийн байвал шинээр үүсгэхгүй.
    for (var i = 0; i < orders.length; i += 1) {
      if (orders[i].checkoutToken === token) {
        return { ok: true, orderId: orders[i].orderId, duplicate: true };
      }
    }

    var order = {
      orderId: nextOrderId(orders),
      userId: user.id,
      createdAt: new Date().toISOString(),
      items: fresh.lines.map(function (l) {
        return { productId: l.productId, name: l.name, price: l.price, qty: l.qty };
      }),
      total: fresh.total + SHIPPING_FEE,
      shippingFee: SHIPPING_FEE,
      address: formValues.address,
      phone: formValues.phone,
      note: formValues.note,
      paymentMethod: formValues.payment,
      paymentStatus: 'Хүлээгдэж буй',
      orderStatus: 'Шинэ',
      checkoutToken: token
    };

    // Үлдэгдлийг хасна (идэвхгүй бараа алдагдахгүйн тулд бүх барааг авна).
    var qtyById = {};
    fresh.lines.forEach(function (l) {
      qtyById[l.productId] = l.qty;
    });
    var products = Store.getProducts({ includeInactive: true }).map(function (p) {
      if (Object.prototype.hasOwnProperty.call(qtyById, p.id)) {
        var copy = {};
        Object.keys(p).forEach(function (k) {
          copy[k] = p[k];
        });
        copy.stock = Math.max(0, (Math.floor(Number(p.stock) || 0)) - qtyById[p.id]);
        return copy;
      }
      return p;
    });

    var savedOrders = Store.saveOrders(orders.concat([order]));
    if (!savedOrders.ok) {
      return { ok: false, message: 'Захиалгыг хадгалж чадсангүй. Дахин оролдоно уу.' };
    }
    var savedProducts = Store.saveProducts(products);
    if (!savedProducts.ok) {
      Store.saveOrders(orders); // буцаана
      return { ok: false, message: 'Барааны үлдэгдлийг шинэчилж чадсангүй. Дахин оролдоно уу.' };
    }
    Store.clearCart();

    return { ok: true, orderId: order.orderId };
  }

  function onSubmit(event) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    hideError();

    var address = el.address.value.trim();
    var phone = el.phone.value.trim();
    var valid = true;

    if (address.length < 5) {
      fieldError(el.address, 'Хүргэлтийн хаягаа дэлгэрэнгүй бичнэ үү.');
      valid = false;
    } else {
      fieldError(el.address, '');
    }
    if (!PHONE_RE.test(phone)) {
      fieldError(el.phone, 'Утасны дугаараа зөв бичнэ үү (8-15 орон).');
      valid = false;
    } else {
      fieldError(el.phone, '');
    }
    if (!valid) {
      return;
    }

    var checked = el.form.querySelector('input[name="payment"]:checked');
    submitting = true;
    el.submit.disabled = true;
    el.submit.textContent = 'Боловсруулж байна...';

    var result = placeOrder({
      address: address,
      phone: phone,
      note: el.note.value.trim(),
      payment: checked ? checked.value : 'QPay'
    });

    if (!result.ok) {
      showError(esc(result.message));
      submitting = false;
      el.submit.textContent = 'Захиалга баталгаажуулах';
      el.submit.disabled = false;
      return;
    }

    sdel(TOKEN_KEY);
    el.successId.textContent = result.orderId;
    showPanel('success');
    if (Common.syncCartCounter) {
      Common.syncCartCounter();
    }
    global.setTimeout(function () {
      global.location.href = 'orders.html';
    }, 1500);
  }

  /* ---------- Эхлүүлэх ---------- */
  function init() {
    Store.ensureSeeded();

    var user = getActiveUser();
    if (!user) {
      showPanel('guest');
      return;
    }
    if (Store.getCart().length === 0) {
      showPanel('empty');
      return;
    }

    token = makeToken();
    el.address.value = user.address || '';
    el.phone.value = user.phone || '';
    showPanel('content');
    renderSummary();
    el.form.addEventListener('submit', onSubmit);
  }

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window, document);
