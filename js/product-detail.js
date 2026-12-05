/*
 * product-detail.js — Барааны дэлгэрэнгүй хуудас (5 хуудас хуваалцана)
 * Хамаарал: FT_SEED_DATA, FTStorage (storage.js), FTCommon (common.js)
 * Анхаарах: "Сагсанд нэмэх" товчийг data-add-to-cart ашиглаагүй.
 * common.js тэр атрибутыг 1 ширхгээр bind хийдэг тул тоо ширхэгтэй
 * тохиолдолд давхар нэмэгдэхээс сэргийлж data-pd-add ашиглав.
 */
(function (global, doc) {
  'use strict';

  var root = doc.querySelector('[data-pd-root]');
  if (!root || !global.FTStorage) {
    return;
  }

  var Store = global.FTStorage;
  var Common = global.FTCommon || {};
  var PAGE_CATEGORY = root.getAttribute('data-category') || '';
  var DEFAULT_ID = root.getAttribute('data-default-id') || '';
  var KNOWN_CATEGORIES = ['desktop', 'laptop', 'parts', 'peripherals', 'network'];

  var product = null;
  var available = 0;
  var addTimer = null;

  var el = {
    content: q('[data-pd-content]'),
    empty: q('[data-pd-empty]'),
    img: q('[data-pd-img]'),
    brand: q('[data-pd-brand]'),
    stars: q('[data-pd-stars]'),
    ratingText: q('[data-pd-rating-text]'),
    price: q('[data-pd-price]'),
    old: q('[data-pd-old]'),
    discount: q('[data-pd-discount]'),
    desc: q('[data-pd-desc]'),
    stock: q('[data-pd-stock]'),
    qty: q('[data-pd-qty]'),
    minus: q('[data-pd-minus]'),
    plus: q('[data-pd-plus]'),
    note: q('[data-pd-note]'),
    add: q('[data-pd-add]'),
    compare: q('[data-pd-compare]'),
    specsTitle: q('[data-pd-specs-title]'),
    specs: q('[data-pd-specs]'),
    related: q('[data-pd-related]')
  };

  function q(selector) {
    return root.querySelector(selector);
  }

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

  function setText(selector, text) {
    var node = q(selector);
    if (node) {
      node.textContent = text;
    }
  }

  function stockOf(p) {
    return Math.max(0, Math.floor(Number(p.stock) || 0));
  }

  function cartQtyOf(productId) {
    var cart = Store.getCart();
    for (var i = 0; i < cart.length; i += 1) {
      if (cart[i].productId === productId) {
        return cart[i].qty;
      }
    }
    return 0;
  }

  /* ---------- Жишээ үнэлгээ (барааны id-аас тогтмол гарна) ---------- */
  function sampleRating(p) {
    var hash = 0;
    var text = String(p.id);
    for (var i = 0; i < text.length; i += 1) {
      hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
    }
    var rating = p.rating ? Number(p.rating) : 4.5 + (hash % 5) / 10;
    return { rating: rating, reviews: 12 + (hash % 88) };
  }

  function starString(rating) {
    var full = Math.max(0, Math.min(5, Math.round(rating)));
    var out = '';
    for (var i = 0; i < 5; i += 1) {
      out += i < full ? '\u2605' : '\u2606';
    }
    return out;
  }

  /* ---------- Хүснэгт ---------- */
  function buildSpecRows(p) {
    var seed = global.FT_SEED_DATA || {};
    var schema = (seed.specSchemas || {})[p.type] || [];
    var specs = p.specs || {};
    var rows = [];

    schema.forEach(function (field) {
      var value = Common.formatSpecValue
        ? Common.formatSpecValue(field, specs[field.key])
        : (specs[field.key] === undefined || specs[field.key] === null ? null : String(specs[field.key]) + (field.unit ? ' ' + field.unit : ''));
      if (value) {
        rows.push({ label: field.label, value: value });
      }
    });

    if (schema.length === 0) {
      Object.keys(specs).forEach(function (key) {
        rows.push({ label: key, value: String(specs[key]) });
      });
    }
    return rows;
  }

  function renderSpecs(p) {
    var typeLabel = Common.getTypeLabel ? Common.getTypeLabel(p.type) : p.type;
    var head = [
      { label: 'Брэнд', value: p.brand || '—' },
      { label: 'Төрөл', value: typeLabel || p.subCategory || '—' }
    ];
    var rows = head.concat(buildSpecRows(p));

    if (el.specsTitle) {
      el.specsTitle.textContent = 'Техникийн үзүүлэлт: ' + typeLabel;
    }
    el.specs.innerHTML = rows
      .map(function (r) {
        return '<tr><th scope="row">' + esc(r.label) + '</th><td>' + esc(r.value) + '</td></tr>';
      })
      .join('');
  }

  /* ---------- Үндсэн мэдээлэл ---------- */
  function renderInfo(p) {
    var rate = sampleRating(p);
    var discount = Store.getDiscountPercent(p);
    var imgUrl = Common.sanitizeUrl ? Common.sanitizeUrl(p.image, '') : p.image;

    doc.title = p.name + ' \u2014 FUTURE/TECH';
    var meta = doc.querySelector('meta[name="description"]');
    if (meta && p.shortDesc) {
      meta.setAttribute('content', p.shortDesc);
    }

    setText('[data-pd-name]', p.name);
    setText('[data-pd-crumb]', p.name);
    el.brand.textContent = p.brand + ' \u00b7 ' + (p.subCategory || '');
    el.desc.textContent = p.shortDesc || '';
    el.price.textContent = Store.formatPrice(p.price);

    if (imgUrl) {
      el.img.src = imgUrl;
    }
    el.img.alt = p.name;

    if (discount > 0) {
      el.old.textContent = Store.formatPrice(p.oldPrice);
      el.old.classList.remove('d-none');
      el.discount.textContent = '-' + discount + '%';
      el.discount.classList.remove('d-none');
    } else {
      el.old.classList.add('d-none');
      el.discount.classList.add('d-none');
    }

    el.stars.textContent = starString(rate.rating);
    el.ratingText.textContent = rate.rating.toFixed(1) + ' / 5 (' + rate.reviews + ' жишээ үнэлгээ)';
    el.ratingText.setAttribute('aria-label', 'Үнэлгээ ' + rate.rating.toFixed(1) + ' / 5');

    el.compare.href =
      'compare.html?tab=compare&cat=' + encodeURIComponent(p.category) + '&p1=' + encodeURIComponent(p.id);
  }

  /* ---------- Үлдэгдэл ба тоо ширхэг ---------- */
  function clampQty() {
    var value = Math.floor(Number(el.qty.value));
    if (!isFinite(value) || value < 1) {
      value = 1;
    }
    if (available > 0 && value > available) {
      value = available;
    }
    el.qty.value = String(value);
    return value;
  }

  function updateStock() {
    if (!product) {
      return;
    }
    var active = product.active !== false;
    var stock = stockOf(product);
    var inCart = cartQtyOf(product.id);
    var soldOut = !active || stock <= 0;

    available = soldOut ? 0 : Math.max(0, stock - inCart);

    if (soldOut) {
      el.stock.textContent = !active ? 'Захиалга хаалттай' : 'Үлдэгдэл дууссан';
      el.stock.className = 'ft-badge-stock out-stock';
    } else if (stock <= 4) {
      el.stock.textContent = 'Зөвхөн ' + stock + ' ш үлдлээ';
      el.stock.className = 'ft-badge-stock low-stock';
    } else {
      el.stock.textContent = 'Бэлэн: ' + stock + ' ш';
      el.stock.className = 'ft-badge-stock in-stock';
    }

    el.qty.max = String(Math.max(1, available));
    el.qty.disabled = available <= 0;
    el.minus.disabled = available <= 0;
    el.plus.disabled = available <= 0;
    clampQty();

    if (!el.add.classList.contains('is-added')) {
      el.add.disabled = available <= 0;
      el.add.textContent = soldOut ? 'Үлдэгдэлгүй' : available <= 0 ? 'Дээд хязгаарт хүрсэн' : 'Сагсанд нэмэх';
    }

    if (!active) {
      el.note.textContent = 'Энэ бараа одоогоор захиалгад хаалттай байна.';
    } else if (stock <= 0) {
      el.note.textContent = 'Үлдэгдэл дууссан тул сагсанд нэмэх боломжгүй.';
    } else if (available <= 0) {
      el.note.textContent = 'Сагсанд ' + inCart + ' ш байна. Үлдэгдлийн дээд хэмжээнд хүрсэн.';
    } else if (inCart > 0) {
      el.note.textContent = 'Сагсанд ' + inCart + ' ш байна. Нэмж авах боломжтой: ' + available + ' ш.';
    } else {
      el.note.textContent = '';
    }
  }

  function onAdd() {
    if (!product || available <= 0) {
      return;
    }
    var qty = clampQty();
    var res = Store.addToCart(product.id, qty);

    if (Common.showToast) {
      Common.showToast(res.message, !res.ok || Boolean(res.capped));
    }
    if (Common.syncCartCounter) {
      Common.syncCartCounter();
    }

    if (res.ok) {
      if (addTimer) {
        global.clearTimeout(addTimer);
      }
      el.add.classList.add('is-added');
      el.add.textContent = '\u2713 Сагсанд нэмэгдлээ';
      addTimer = global.setTimeout(function () {
        el.add.classList.remove('is-added');
        addTimer = null;
        updateStock();
      }, 1400);
    }
    updateStock();
  }

  /* ---------- Төстэй бараа ---------- */
  function renderRelated(p) {
    var list = Store.getProductsByCategory(p.category).filter(function (item) {
      return item.id !== p.id;
    });
    list.sort(function (a, b) {
      return (b.type === p.type ? 1 : 0) - (a.type === p.type ? 1 : 0);
    });
    list = list.slice(0, 4);

    if (list.length === 0 || !Common.renderProductCard) {
      el.related.closest('section').hidden = true;
      return;
    }
    el.related.innerHTML = list
      .map(function (item) {
        return '<div class="col-12 col-sm-6 col-lg-3">' + Common.renderProductCard(item) + '</div>';
      })
      .join('');
    if (Common.syncCartCounter) {
      Common.syncCartCounter();
    }
  }

  function showNotFound() {
    el.content.hidden = true;
    el.empty.hidden = false;
    doc.title = 'Бараа олдсонгүй \u2014 FUTURE/TECH';
    setText('[data-pd-name]', 'Бараа олдсонгүй');
    setText('[data-pd-crumb]', 'Бараа олдсонгүй');
  }

  /* ---------- Эхлүүлэх ---------- */
  function init() {
    var params = new URLSearchParams(global.location.search);
    var requestedId = params.get('id');
    var wantedId = requestedId || DEFAULT_ID;

    product = Store.getProductById(wantedId);
    if (!product) {
      showNotFound();
      return;
    }

    // Бараа өөр ангиллынх бол өөрийнх нь хуудас руу шилжүүлнэ.
    if (product.category !== PAGE_CATEGORY && KNOWN_CATEGORIES.indexOf(product.category) !== -1) {
      global.location.replace('product-' + product.category + '.html?id=' + encodeURIComponent(product.id));
      return;
    }

    renderInfo(product);
    renderSpecs(product);
    updateStock();
    renderRelated(product);

    el.minus.addEventListener('click', function () {
      el.qty.value = String(Math.max(1, (Math.floor(Number(el.qty.value)) || 1) - 1));
      clampQty();
    });
    el.plus.addEventListener('click', function () {
      el.qty.value = String((Math.floor(Number(el.qty.value)) || 1) + 1);
      clampQty();
    });
    el.qty.addEventListener('change', clampQty);
    el.qty.addEventListener('blur', clampQty);
    el.add.addEventListener('click', onAdd);

    global.addEventListener('ft:cart-updated', updateStock);
    global.addEventListener('storage', function (event) {
      if (!event.key || event.key === Store.KEYS.CART || event.key === Store.KEYS.PRODUCTS) {
        product = Store.getProductById(product.id) || product;
        updateStock();
      }
    });
  }

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window, document);
