/*
 * cart.js — Сагс (cart.html)
 * FTStorage.getCart() ижил productId-тай мөрүүдийг аль хэдийн нэгтгэж өгдөг.
 * Тоо ширхэг: 1-ээс багагүй, үлдэгдлээс ихгүй.
 */
(function (global, doc) {
  'use strict';

  var root = doc.querySelector('[data-cart-root]');
  var Store = global.FTStorage;
  var Common = global.FTCommon || {};
  if (!root || !Store) {
    return;
  }

  function q(selector) {
    return root.querySelector(selector);
  }

  var el = {
    empty: q('[data-cart-empty]'),
    content: q('[data-cart-content]'),
    body: q('[data-cart-body]'),
    notice: q('[data-cart-notice]'),
    count: q('[data-cart-count]'),
    subtotal: q('[data-cart-subtotal]'),
    shipping: q('[data-cart-shipping]'),
    total: q('[data-cart-total]'),
    checkout: q('[data-cart-checkout]'),
    clear: q('[data-cart-clear]')
  };

  var flash = '';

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

  function buildLines() {
    return Store.getCart().map(function (item) {
      var p = Store.getProductById(item.productId);
      var stock = p ? Math.max(0, Math.floor(Number(p.stock) || 0)) : 0;
      return {
        id: item.productId,
        qty: item.qty,
        product: p,
        stock: stock,
        unit: p ? Number(p.price) || 0 : 0,
        ok: Boolean(p) && p.active !== false && stock > 0
      };
    });
  }

  function detailUrl(p) {
    var raw = p.detailUrl || 'product-' + p.category + '.html?id=' + encodeURIComponent(p.id);
    return Common.sanitizeUrl ? Common.sanitizeUrl(raw, 'categories.html') : raw;
  }

  function rowHtml(line) {
    var p = line.product;
    if (!p) {
      return (
        '<tr><td colspan="4"><span class="text-danger">Бараа олдсонгүй (' + esc(line.id) + ')</span></td>' +
        '<td class="text-end"><button type="button" class="btn btn-ft-outline btn-sm" data-cart-remove="' + esc(line.id) + '">Устгах</button></td></tr>'
      );
    }

    var img = Common.sanitizeUrl ? Common.sanitizeUrl(p.image, '') : p.image;
    var warning = '';
    if (p.active === false) {
      warning = 'Энэ бараа идэвхгүй болсон.';
    } else if (line.stock <= 0) {
      warning = 'Үлдэгдэл дууссан.';
    }

    var qtyCell = line.ok
      ? '<div class="pd-qty" role="group" aria-label="' + esc(p.name) + ' тоо ширхэг">' +
        '<button type="button" class="pd-qty-btn" data-cart-dec="' + esc(line.id) + '" aria-label="Нэгээр хасах"' + (line.qty <= 1 ? ' disabled' : '') + '>&minus;</button>' +
        '<input type="number" class="pd-qty-input" min="1" max="' + line.stock + '" value="' + line.qty + '" inputmode="numeric" data-cart-qty="' + esc(line.id) + '" aria-label="Тоо ширхэг">' +
        '<button type="button" class="pd-qty-btn" data-cart-inc="' + esc(line.id) + '" aria-label="Нэгээр нэмэх"' + (line.qty >= line.stock ? ' disabled' : '') + '>+</button>' +
        '</div><div class="small text-muted mt-1">Үлдэгдэл: ' + line.stock + ' ш</div>'
      : '<span class="text-danger small">Захиалах боломжгүй</span>';

    return (
      '<tr>' +
      '<td><div class="cart-prod">' +
      '<img src="' + esc(img) + '" alt="' + esc(p.name) + '" width="80" height="48">' +
      '<div><a href="' + esc(detailUrl(p)) + '" class="fw-semibold">' + esc(p.name) + '</a>' +
      '<div class="small text-muted">' + esc(p.brand) + '</div>' +
      (warning ? '<div class="small text-danger">' + esc(warning) + '</div>' : '') +
      '</div></div></td>' +
      '<td class="text-end text-nowrap">' + esc(money(line.unit)) + '</td>' +
      '<td>' + qtyCell + '</td>' +
      '<td class="text-end fw-semibold text-nowrap">' + esc(line.ok ? money(line.unit * line.qty) : '—') + '</td>' +
      '<td class="text-end"><button type="button" class="btn btn-ft-outline btn-sm" data-cart-remove="' + esc(line.id) + '" aria-label="' + esc(p.name) + ' сагснаас устгах">Устгах</button></td>' +
      '</tr>'
    );
  }

  function render() {
    var lines = buildLines();
    var clamped = false;

    lines.forEach(function (line) {
      if (line.ok && line.qty > line.stock) {
        Store.updateCartQty(line.id, line.stock);
        line.qty = line.stock;
        clamped = true;
      }
    });

    if (lines.length === 0) {
      el.empty.hidden = false;
      el.content.hidden = true;
      return;
    }
    el.empty.hidden = true;
    el.content.hidden = false;

    var itemCount = 0;
    var subtotal = 0;
    var hasBlocked = false;
    lines.forEach(function (line) {
      if (line.ok) {
        itemCount += line.qty;
        subtotal += line.unit * line.qty;
      } else {
        hasBlocked = true;
      }
    });

    el.body.innerHTML = lines.map(rowHtml).join('');
    el.count.textContent = String(itemCount);
    el.subtotal.textContent = money(subtotal);
    el.shipping.textContent = money(0);
    el.total.textContent = money(subtotal);

    el.checkout.disabled = hasBlocked || itemCount <= 0;

    var messages = [];
    if (flash) {
      messages.push(flash);
    }
    if (clamped) {
      messages.push('Үлдэгдэл өөрчлөгдсөн тул тоо ширхгийг тохируулсан.');
    }
    if (hasBlocked) {
      messages.push('Үлдэгдэлгүй эсвэл идэвхгүй бараа байна. Тэдгээрийг устгасны дараа үргэлжлүүлнэ үү.');
    }
    flash = '';
    el.notice.textContent = messages.join(' ');
    el.notice.hidden = messages.length === 0;
  }

  function findLine(id) {
    var lines = buildLines();
    for (var i = 0; i < lines.length; i += 1) {
      if (lines[i].id === id) {
        return lines[i];
      }
    }
    return null;
  }

  function setQty(id, wanted) {
    var line = findLine(id);
    if (!line || !line.ok) {
      render();
      return;
    }
    var next = Math.floor(Number(wanted));
    if (!isFinite(next) || next < 1) {
      next = 1;
    }
    if (next > line.stock) {
      next = line.stock;
      flash = 'Үлдэгдэл ' + line.stock + ' ш тул тэр хэмжээнд хязгаарлав.';
    }
    if (next !== line.qty) {
      var res = Store.updateCartQty(id, next);
      if (res && res.ok === false && res.message) {
        flash = res.message;
      }
    }
    render();
  }

  el.body.addEventListener('click', function (event) {
    var dec = event.target.closest('[data-cart-dec]');
    var inc = event.target.closest('[data-cart-inc]');
    var rem = event.target.closest('[data-cart-remove]');
    var line;

    if (dec) {
      line = findLine(dec.getAttribute('data-cart-dec'));
      if (line) {
        setQty(line.id, line.qty - 1);
      }
    } else if (inc) {
      line = findLine(inc.getAttribute('data-cart-inc'));
      if (line) {
        setQty(line.id, line.qty + 1);
      }
    } else if (rem) {
      Store.removeFromCart(rem.getAttribute('data-cart-remove'));
      render();
    }
  });

  el.body.addEventListener('change', function (event) {
    var input = event.target.closest('[data-cart-qty]');
    if (input) {
      setQty(input.getAttribute('data-cart-qty'), input.value);
    }
  });

  el.checkout.addEventListener('click', function () {
    if (!el.checkout.disabled) {
      global.location.href = 'checkout.html';
    }
  });

  el.clear.addEventListener('click', function () {
    if (global.confirm('Сагсан дахь бүх барааг устгах уу?')) {
      Store.clearCart();
      render();
    }
  });

  global.addEventListener('storage', function (event) {
    if (!event.key || event.key === Store.KEYS.CART || event.key === Store.KEYS.PRODUCTS) {
      render();
    }
  });

  function init() {
    Store.ensureSeeded();
    render();
  }

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window, document);
