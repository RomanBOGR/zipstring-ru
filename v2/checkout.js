/* Оформление заказа.
   Бэкенда у сайта нет, поэтому страница не притворяется магазином: она
   собирает заказ, считает сумму и отдаёт человеку готовый текст письма —
   видно, что именно уходит. Состояние живёт в localStorage, чтобы вкладку
   можно было закрыть и вернуться. */
(function () {
  var root = document.getElementById('checkout');
  if (!root) return;

  var GOODS = [
    { id: 'original-red',  name: 'ZipString Original', color: 'Rockit Red',      price: 1795, img: '/v2/assets/product-original.webp?v=3' },
    { id: 'original-blue', name: 'ZipString Original', color: 'Bodacious Blue',  price: 1795, img: '/v2/assets/product-original-blue.webp?v=3' },
    { id: 'aracna',        name: 'ZipString Aracna',   color: 'Aesthetic Aqua',  price: 2495, img: '/v2/assets/product-aracna.webp?v=3' }
  ];
  var SHIP = [
    { id: 'pvz',     name: 'СДЭК до пункта выдачи', note: '2–5 дней',              cost: 290 },
    { id: 'courier', name: 'Курьер до двери',       note: '1–3 дня по городу',     cost: 490 },
    { id: 'post',    name: 'Почта России',          note: '5–14 дней, в любой посёлок', cost: 350 },
    { id: 'self',    name: 'Самовывоз, Санкт-Петербург', note: 'ул. Нахимова, 5',  cost: 0 }
  ];

  var KEY = 'zs-order-v1';
  var state = load();
  var step = 1;

  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || '{}');
      if (raw && raw.qty) return raw;
    } catch (e) {}
    return { qty: {}, ship: 'pvz', city: '', addr: '', name: '', phone: '', mail: '', note: '', agree: false };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  // модель можно принести ссылкой с карточки товара
  var want = (location.search.match(/model=([\w-]+)/) || [])[1];
  if (want && !Object.keys(state.qty).length) {
    if (want === 'original') state.qty['original-red'] = 1;
    if (want === 'aracna') state.qty.aracna = 1;
  }

  // toLocaleString ставит УЗКИЙ неразрывный пробел (U+202F), которого нет в
  // сабсете Furore, — цифры наползали друг на друга. Разряды делим обычным.
  var money = function (n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₽';
  };
  var el = function (id) { return document.getElementById(id); };

  function renderItems() {
    el('coItems').innerHTML = GOODS.map(function (g) {
      var q = state.qty[g.id] || 0;
      return '<div class="co-item' + (q ? ' is-picked' : '') + '" data-id="' + g.id + '">' +
        '<img src="' + g.img + '" alt="" width="120" height="90">' +
        '<div class="co-item-txt"><b>' + g.name + '</b><i>' + g.color + '</i><span>' + money(g.price) + '</span></div>' +
        '<div class="co-qty">' +
          '<button type="button" data-act="minus" aria-label="Убрать одну штуку">–</button>' +
          '<output>' + q + '</output>' +
          '<button type="button" data-act="plus" aria-label="Добавить штуку">+</button>' +
        '</div></div>';
    }).join('');
  }

  function renderShip() {
    el('coShip').innerHTML = SHIP.map(function (s) {
      return '<label class="co-ship-row' + (state.ship === s.id ? ' is-on' : '') + '">' +
        '<input type="radio" name="ship" value="' + s.id + '"' + (state.ship === s.id ? ' checked' : '') + '>' +
        '<span class="co-ship-name">' + s.name + '<i>' + s.note + '</i></span>' +
        '<b>' + (s.cost ? money(s.cost) : 'бесплатно') + '</b></label>';
    }).join('');
    el('coAddrWrap').hidden = state.ship === 'self';
  }

  function lines() {
    return GOODS.filter(function (g) { return state.qty[g.id]; })
      .map(function (g) { return { g: g, q: state.qty[g.id], sum: g.price * state.qty[g.id] }; });
  }
  function shipCost() {
    var s = SHIP.filter(function (x) { return x.id === state.ship; })[0];
    return s ? s.cost : 0;
  }
  function goods() { return lines().reduce(function (a, l) { return a + l.sum; }, 0); }

  function renderSum() {
    var ls = lines();
    el('coLines').innerHTML = ls.length
      ? ls.map(function (l) {
          return '<li><span>' + l.g.name + ' · ' + l.g.color +
                 ' <i class="co-x">× ' + l.q + '</i></span><b>' + money(l.sum) + '</b></li>';
        }).join('')
      : '<li class="co-empty">Пока пусто — выберите модель</li>';
    el('coShipCost').textContent = ls.length ? (shipCost() ? money(shipCost()) : 'бесплатно') : '—';
    el('coTotal').textContent = money(ls.length ? goods() + shipCost() : 0);
  }

  function show(n) {
    step = n;
    [].forEach.call(root.querySelectorAll('.co-pane'), function (p) {
      p.classList.toggle('is-on', +p.dataset.pane === n);
    });
    [].forEach.call(root.querySelectorAll('.co-steps li'), function (s) {
      s.classList.toggle('is-on', +s.dataset.step === n);
      s.classList.toggle('is-done', +s.dataset.step < n);
    });
    el('coBack').hidden = n === 1;
    el('coNext').textContent = n === 3 ? 'Собрать заказ' : 'Дальше';
    el('coError').hidden = true;
  }

  function fail(msg, focus) {
    var e = el('coError');
    e.textContent = msg; e.hidden = false;
    if (focus) focus.focus();
    return false;
  }

  function valid() {
    if (step === 1) {
      if (!lines().length) return fail('Выберите хотя бы одну модель.');
      return true;
    }
    if (step === 2) {
      if (!state.city.trim()) return fail('Укажите город.', el('coCity'));
      if (state.ship !== 'self' && !state.addr.trim()) return fail('Укажите адрес или пункт выдачи.', el('coAddr'));
      return true;
    }
    if (!state.name.trim()) return fail('Как к вам обращаться?', el('coName'));
    if (state.phone.replace(/\D/g, '').length < 10) return fail('Телефон нужен полностью, с кодом.', el('coPhone'));
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(state.mail)) return fail('Проверьте адрес почты.', el('coMail'));
    if (!state.agree) return fail('Без согласия на обработку данных заказ оформить нельзя.', el('coAgree'));
    return true;
  }

  function recap(num) {
    var ls = lines();
    var s = SHIP.filter(function (x) { return x.id === state.ship; })[0];
    return 'Заказ ' + num + '\n' +
      ls.map(function (l) { return '• ' + l.g.name + ' · ' + l.g.color + ' × ' + l.q + ' — ' + money(l.sum); }).join('\n') +
      '\nДоставка: ' + s.name + (s.cost ? ' — ' + money(s.cost) : ' — бесплатно') +
      '\nГород: ' + state.city + (state.ship === 'self' ? '' : '\nАдрес: ' + state.addr) +
      '\nИтого: ' + money(goods() + shipCost()) +
      '\n\nПолучатель: ' + state.name + '\nТелефон: ' + state.phone + '\nПочта: ' + state.mail +
      (state.note.trim() ? '\nКомментарий: ' + state.note : '');
  }

  function done() {
    var num = 'ZS-' + new Date().toISOString().slice(2, 10).replace(/-/g, '') + '-' +
              String(Math.floor(Math.random() * 900) + 100);
    var text = recap(num);
    el('coNum').textContent = num;
    el('coRecap').textContent = text;
    el('coSend').href = 'mailto:service@babyoptgroup.ru?subject=' + encodeURIComponent('Заказ ' + num + ' с сайта') +
                        '&body=' + encodeURIComponent(text);
    root.querySelector('.co-grid').hidden = true;
    el('coDone').hidden = false;
    el('coDone').scrollIntoView({ behavior: 'smooth', block: 'start' });
    try { localStorage.removeItem(KEY); } catch (e) {}
  }

  // ─── события ──────────────────────────────────────────────────────────────
  el('coItems').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    var id = b.closest('.co-item').dataset.id;
    var q = state.qty[id] || 0;
    q = b.dataset.act === 'plus' ? Math.min(q + 1, 9) : q - 1;
    if (q > 0) state.qty[id] = q; else delete state.qty[id];
    save(); renderItems(); renderSum();
  });

  el('coShip').addEventListener('change', function (e) {
    state.ship = e.target.value; save(); renderShip(); renderSum();
  });

  [['coCity', 'city'], ['coAddr', 'addr'], ['coName', 'name'], ['coPhone', 'phone'],
   ['coMail', 'mail'], ['coNote', 'note']].forEach(function (p) {
    var node = el(p[0]);
    node.value = state[p[1]] || '';
    node.addEventListener('input', function () { state[p[1]] = node.value; save(); });
  });
  el('coAgree').checked = !!state.agree;
  el('coAgree').addEventListener('change', function () { state.agree = el('coAgree').checked; save(); });

  el('coNext').addEventListener('click', function () {
    if (!valid()) return;
    if (step === 3) done(); else show(step + 1);
  });
  el('coBack').addEventListener('click', function () { if (step > 1) show(step - 1); });

  renderItems(); renderShip(); renderSum(); show(1);
})();
