/*
 * auth-profile.js — Нэвтрэх, бүртгүүлэх, профайл (auth.html, profile.html)
 * Хамаарал: FTStorage (storage.js), FTCommon (common.js)
 *
 * Session түлхүүрүүд (sessionStorage):
 *   activeUserId — orders-help.js яг энэ түлхүүрээр захиалга шүүдэг
 *   activeRole   — 'customer' | 'admin'
 * Нууц үгийг хаана ч хадгалахгүй (зөвхөн шалгаад цэвэрлэнэ).
 */
(function (global, doc) {
  'use strict';

  var Store = global.FTStorage;
  var Common = global.FTCommon || {};
  if (!Store) {
    return;
  }

  var SESSION_USER = 'activeUserId';
  var SESSION_ROLE = 'activeRole';
  var USER_CARTS_KEY = 'ft_user_carts';
  var SAFE_REDIRECTS = ['index.html', 'profile.html', 'cart.html', 'checkout.html', 'orders.html', 'admin/orders.html'];
  var PHONE_RE = /^[0-9+\-\s]{8,15}$/;
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  /* ---------- Туслах ---------- */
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
    if (key === SESSION_ROLE) {
      if (value === 'admin') {
        global.sessionStorage.setItem('ftAdminMode', 'true');
      } else {
        global.sessionStorage.removeItem('ftAdminMode');
      }
    }
  } catch (err) {
    /* session боломжгүй үед нэвтрэх үйлдэл амжихгүй */
  }
}

  function sdel(key) {
  try {
    global.sessionStorage.removeItem(key);
    if (key === SESSION_ROLE) {
      global.sessionStorage.removeItem('ftAdminMode');
      try {
        global.localStorage.removeItem('ft_admin_mode');
        global.localStorage.removeItem('adminTestMode');
      } catch (err2) {}
    }
  } catch (err) {
    /* ignore */
  }
}

  function byId(id) {
    return doc.getElementById(id);
  }

  function fieldError(input, message) {
    if (!input) {
      return;
    }
    input.classList.toggle('is-invalid', Boolean(message));
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
    var err = byId(input.id + 'Err');
    if (err) {
      err.textContent = message || '';
    }
  }

  function showAlert(node, message, type) {
    if (!node) {
      return;
    }
    node.className = 'alert alert-' + (type || 'danger');
    node.textContent = message;
    node.hidden = false;
  }

  function hideAlert(node) {
    if (node) {
      node.hidden = true;
      node.textContent = '';
    }
  }

  /* ---------- Хэрэглэгчийн өгөгдөл ---------- */
  function getUsers() {
    var list = Store.readJSON(Store.KEYS.USERS, []);
    return Array.isArray(list)
      ? list.filter(function (u) {
          return u && typeof u.id === 'string';
        })
      : [];
  }

  function saveUsers(list) {
    return Store.writeJSON(Store.KEYS.USERS, list);
  }

  function findUser(id) {
    var users = getUsers();
    for (var i = 0; i < users.length; i += 1) {
      if (users[i].id === id) {
        return users[i];
      }
    }
    return null;
  }

  function activeUser() {
    var id = sget(SESSION_USER);
    return id ? findUser(id) : null;
  }

  /* ---------- Сагс нэгтгэх / хадгалах ---------- */
  function readUserCarts() {
    var carts = Store.readJSON(USER_CARTS_KEY, {});
    return carts && typeof carts === 'object' && !Array.isArray(carts) ? carts : {};
  }

  function mergeCarts(listA, listB) {
    var map = {};
    var order = [];
    (listA || []).concat(listB || []).forEach(function (item) {
      if (!item || typeof item.productId !== 'string') {
        return;
      }
      var qty = Math.floor(Number(item.qty)) || 0;
      if (qty <= 0) {
        return;
      }
      if (!Object.prototype.hasOwnProperty.call(map, item.productId)) {
        map[item.productId] = 0;
        order.push(item.productId);
      }
      map[item.productId] += qty;
    });

    return order
      .map(function (id) {
        var product = Store.getProductById(id, { activeOnly: true });
        if (!product) {
          return null;
        }
        var stock = Math.max(0, Math.floor(Number(product.stock) || 0));
        var qty = Math.min(map[id], stock);
        return qty > 0 ? { productId: id, qty: qty } : null;
      })
      .filter(Boolean);
  }

  function endSession() {
    var user = activeUser();
    if (user) {
      var carts = readUserCarts();
      carts[user.id] = Store.getCart();
      Store.writeJSON(USER_CARTS_KEY, carts);
    }
    Store.clearCart();
    sdel(SESSION_USER);
    sdel(SESSION_ROLE);
  }

  function startSession(user) {
    if (activeUser()) {
      endSession();
    }
    var carts = readUserCarts();
    var merged = mergeCarts(Store.getCart(), carts[user.id]);
    Store.saveCart(merged);
    delete carts[user.id];
    Store.writeJSON(USER_CARTS_KEY, carts);

    sset(SESSION_USER, user.id);
    sset(SESSION_ROLE, user.role === 'admin' ? 'admin' : 'customer');
  }

  function getRedirect(role) {
    var wanted = new URLSearchParams(global.location.search).get('redirect');
    if (wanted && SAFE_REDIRECTS.indexOf(wanted) !== -1) {
      return wanted;
    }
    return role === 'admin' ? 'admin/orders.html' : 'profile.html';
  }

  /* ---------- Header дахь "Нэвтрэх" товч ---------- */
  function initHeader() {
    var user = activeUser();
    if (!user) {
      return;
    }
    var links = doc.querySelectorAll('.ft-header-actions a[href="auth.html"]');
    for (var i = 0; i < links.length; i += 1) {
      links[i].textContent = user.name;
      links[i].setAttribute('href', 'profile.html');
    }
  }

  /* ---------- auth.html ---------- */
  function initAuth() {
    var loginForm = byId('loginForm');
    var registerForm = byId('registerForm');
    if (!loginForm || !registerForm) {
      return;
    }

    var select = byId('loginUser');
    var loginError = q('[data-au-login-error]');
    var registerError = q('[data-au-register-error]');
    var statusBox = q('[data-au-status]');

    function q(selector) {
      return doc.querySelector(selector);
    }

    function currentMode() {
      var checked = loginForm.querySelector('input[name="loginMode"]:checked');
      return checked ? checked.value : 'customer';
    }

    function fillUsers() {
      var mode = currentMode();
      var users = getUsers().filter(function (u) {
        return mode === 'admin' ? u.role === 'admin' : u.role !== 'admin';
      });
      if (users.length === 0) {
        select.innerHTML = '<option value="">Профайл олдсонгүй</option>';
        return;
      }
      select.innerHTML = users
        .map(function (u) {
          return '<option value="' + esc(u.id) + '">' + esc(u.name) + ' (' + esc(u.email) + ')</option>';
        })
        .join('');
    }

    function renderStatus() {
      var user = activeUser();
      if (!user) {
        statusBox.hidden = true;
        return;
      }
      statusBox.className = 'alert alert-info d-flex flex-wrap align-items-center gap-2';
      statusBox.innerHTML =
        '<span class="me-auto">Та <strong>' + esc(user.name) + '</strong> нэрээр нэвтэрсэн байна.</span>' +
        '<a href="profile.html" class="btn btn-ft-outline btn-sm">Профайл</a>' +
        '<button type="button" class="btn btn-ft-primary btn-sm" data-au-logout>Гарах</button>';
      statusBox.hidden = false;
    }

    function finishLogin(user) {
      startSession(user);
      global.location.href = getRedirect(user.role === 'admin' ? 'admin' : 'customer');
    }

    loginForm.addEventListener('change', function (event) {
      if (event.target && event.target.name === 'loginMode') {
        fillUsers();
      }
    });

    loginForm.addEventListener('submit', function (event) {
      event.preventDefault();
      hideAlert(loginError);
      var user = select.value ? findUser(select.value) : null;
      if (!user) {
        fieldError(select, 'Профайлаа сонгоно уу.');
        return;
      }
      fieldError(select, '');
      finishLogin(user);
    });

    registerForm.addEventListener('submit', function (event) {
      event.preventDefault();
      hideAlert(registerError);

      var nameInput = byId('regName');
      var emailInput = byId('regEmail');
      var passInput = byId('regPassword');
      var pass2Input = byId('regPassword2');

      var name = nameInput.value.trim();
      var email = emailInput.value.trim().toLowerCase();
      var pass = passInput.value;
      var pass2 = pass2Input.value;
      var valid = true;

      function check(input, message) {
        fieldError(input, message);
        if (message) {
          valid = false;
        }
      }

      check(nameInput, name.length < 2 ? 'Нэрээ 2-оос доошгүй тэмдэгтээр бичнэ үү.' : '');

      var emailMsg = '';
      if (!EMAIL_RE.test(email)) {
        emailMsg = 'Имэйл хаягаа зөв форматаар бичнэ үү.';
      } else if (
        getUsers().some(function (u) {
          return String(u.email || '').toLowerCase() === email;
        })
      ) {
        emailMsg = 'Энэ имэйл бүртгэлтэй байна. Нэвтрэх хэсгээс сонгоно уу.';
      }
      check(emailInput, emailMsg);

      var passMsg = '';
      if (pass.length < 8 || !/[A-Za-z]/.test(pass) || !/[0-9]/.test(pass)) {
        passMsg = 'Нууц үг 8-аас доошгүй тэмдэгттэй, үсэг ба тоо агуулсан байна.';
      }
      check(passInput, passMsg);
      check(pass2Input, pass !== pass2 ? 'Нууц үг таарахгүй байна.' : '');

      if (!valid) {
        return;
      }

      var user = {
        id: 'usr-' + Date.now().toString(36),
        name: name,
        email: email,
        phone: '',
        address: '',
        role: 'customer'
      };
      var users = getUsers();
      users.push(user);
      var saved = saveUsers(users);
      if (!saved.ok) {
        showAlert(registerError, 'Бүртгэлийг хадгалж чадсангүй. Дахин оролдоно уу.', 'danger');
        return;
      }

      // Нууц үгийг хадгалахгүй, талбарыг цэвэрлэнэ.
      passInput.value = '';
      pass2Input.value = '';
      finishLogin(user);
    });

    fillUsers();
    renderStatus();
  }

  /* ---------- profile.html ---------- */
  function initProfile() {
    var root = doc.querySelector('[data-pf-root]');
    if (!root) {
      return;
    }

    function q(selector) {
      return root.querySelector(selector);
    }

    var guest = q('[data-pf-guest]');
    var content = q('[data-pf-content]');
    var user = activeUser();

    if (!user) {
      guest.hidden = false;
      content.hidden = true;
      return;
    }
    guest.hidden = true;
    content.hidden = false;

    var nameInput = byId('pfName');
    var emailInput = byId('pfEmail');
    var phoneInput = byId('pfPhone');
    var addressInput = byId('pfAddress');
    var savedMsg = q('[data-pf-saved]');

    function renderSummary() {
      var orders = Store.getOrders().filter(function (o) {
        return String(o.userId) === String(user.id);
      });
      q('[data-pf-avatar]').textContent = (user.name || '?').replace(/[^A-Za-zА-Яа-яӨөҮү]/g, '').charAt(0).toUpperCase() || '?';
      q('[data-pf-name]').textContent = user.name;
      q('[data-pf-email-text]').textContent = user.email;
      q('[data-pf-role]').textContent = user.role === 'admin' ? 'Админ горим' : 'Хэрэглэгч';
      q('[data-pf-order-count]').textContent = String(orders.length);
    }

    nameInput.value = user.name || '';
    emailInput.value = user.email || '';
    phoneInput.value = user.phone || '';
    addressInput.value = user.address || '';
    renderSummary();

    byId('profileForm').addEventListener('submit', function (event) {
      event.preventDefault();
      hideAlert(savedMsg);

      var name = nameInput.value.trim();
      var phone = phoneInput.value.trim();
      var address = addressInput.value.trim();
      var valid = true;

      function check(input, message) {
        fieldError(input, message);
        if (message) {
          valid = false;
        }
      }

      check(nameInput, name.length < 2 ? 'Овог нэрээ бичнэ үү.' : '');
      check(phoneInput, !PHONE_RE.test(phone) ? 'Утасны дугаараа зөв бичнэ үү (8-15 орон).' : '');
      check(addressInput, address.length < 5 ? 'Хаягаа дэлгэрэнгүй бичнэ үү.' : '');
      if (!valid) {
        return;
      }

      var users = getUsers().map(function (u) {
        if (u.id === user.id) {
          u.name = name;
          u.phone = phone;
          u.address = address;
        }
        return u;
      });
      var saved = saveUsers(users);
      if (!saved.ok) {
        showAlert(savedMsg, 'Хадгалж чадсангүй. Дахин оролдоно уу.', 'danger');
        return;
      }
      user = findUser(user.id) || user;
      renderSummary();
      initHeader();
      showAlert(savedMsg, 'Мэдээлэл амжилттай хадгалагдлаа.', 'success');
    });

    byId('passwordForm').addEventListener('submit', function (event) {
      event.preventDefault();
      var current = byId('pwCurrent');
      var next = byId('pwNew');
      var confirm = byId('pwConfirm');
      var result = q('[data-pf-password-result]');
      var valid = true;

      function check(input, message) {
        fieldError(input, message);
        if (message) {
          valid = false;
        }
      }

      check(current, current.value === '' ? 'Одоогийн нууц үгээ бичнэ үү.' : '');
      check(
        next,
        next.value.length < 8 || !/[A-Za-z]/.test(next.value) || !/[0-9]/.test(next.value)
          ? 'Шинэ нууц үг 8-аас доошгүй тэмдэгттэй, үсэг ба тоо агуулсан байна.'
          : ''
      );
      check(confirm, confirm.value !== next.value ? 'Нууц үг таарахгүй байна.' : '');
      if (!valid) {
        return;
      }

      current.value = '';
      next.value = '';
      confirm.value = '';
      showAlert(
        result,
        'Жишээ мэдэгдэл: нууц үг солих хүсэлт хүлээн авлаа. Туршилтын систем тул нууц үг хадгалагдахгүй.',
        'success'
      );
    });
  }

  /* ---------- Гарах (auth, profile хоёуланд) ---------- */
  doc.addEventListener('click', function (event) {
    var btn = event.target.closest('[data-au-logout]');
    if (!btn) {
      return;
    }
    endSession();
    global.location.href = 'index.html';
  });

  function init() {
    Store.ensureSeeded();
    initHeader();
    initAuth();
    initProfile();
  }

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window, document);
