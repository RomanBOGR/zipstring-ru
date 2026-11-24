/* Общие скрипты страниц версии по брендбуку: меню, липкая кнопка покупки,
   ролики трюков, выбор цвета, подсветка раздела. Один файл на все страницы —
   раньше это жило инлайном в главной и на внутренние не попадало. */
(function () {
  'use strict';
  // Меню на телефоне: раньше навигация просто пряталась и была недоступна
  (function () {
    var burger = document.querySelector('.burger'), nav = document.getElementById('nav');
    if (!burger || !nav) return;
    function setOpen(on) {
      nav.classList.toggle('is-open', on);
      burger.setAttribute('aria-expanded', on ? 'true' : 'false');
    }
    burger.addEventListener('click', function () { setOpen(nav.className.indexOf('is-open') < 0); });
    nav.addEventListener('click', function (e) { if (e.target.tagName === 'A') setOpen(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });
  })();

  // Кнопка покупки догоняет на телефоне, когда первый экран уехал
  (function () {
    var bar = document.querySelector('.buy-bar'), hero = document.querySelector('.hero');
    if (!bar || !hero) return;
    new IntersectionObserver(function (e) {
      bar.classList.toggle('is-on', !e[0].isIntersecting);
    }, { threshold: 0.15 }).observe(hero);
  })();

  // Ролики трюков: на мыши — запуск по наведению (иначе четыре видео крутятся
  // сами и карточка не отвечает на действие), на тач-экране просто играют.
  (function () {
    var hoverable = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    function mount(v) {
      if (v.src) return;
      v.src = v.dataset.src;
      // при наведении показываем середину движения; по клику — весь ролик
      v.addEventListener('loadedmetadata', function () { if (v.duration) v.currentTime = v.duration * 0.35; });
      v.addEventListener('timeupdate', function () {
        if (!v.duration) return;
        if (v.currentTime > v.duration * 0.8 || v.currentTime < v.duration * 0.3) v.currentTime = v.duration * 0.35;
      });
    }
    var cards = document.querySelectorAll('.trick');
    if (hoverable) {
      cards.forEach(function (c) {
        var v = c.querySelector('video');
        function on() { mount(v); v.play().catch(function () {}); c.classList.add('is-live'); }
        function off() { v.pause(); c.classList.remove('is-live'); }
        c.addEventListener('pointerenter', on);
        c.addEventListener('focusin', on);
        c.addEventListener('pointerleave', off);
        c.addEventListener('focusout', off);
      });
      return;
    }
    var io = new IntersectionObserver(function (items) {
      items.forEach(function (it) {
        if (!it.isIntersecting) { it.target.pause(); return; }
        mount(it.target); it.target.play().catch(function () {});
      });
    }, { threshold: 0.15 });
    cards.forEach(function (c) { io.observe(c.querySelector('video')); });
  })();

  // Уровни сложности действуют только в полной библиотеке.
  (function () {
    var filters = document.querySelector('.trick-filters');
    if (!filters) return;
    var cards = document.querySelectorAll('.tricks-grid .trick[data-level]');
    filters.addEventListener('click', function (e) {
      var button = e.target.closest('button[data-level]');
      if (!button || !filters.contains(button)) return;
      filters.querySelectorAll('button').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b === button));
      });
      cards.forEach(function (card) {
        card.hidden = button.dataset.level !== 'all' && card.dataset.level !== button.dataset.level;
      });
    });
  })();

  // Кружки цвета переключают карточку товара
  (function () {
    document.querySelectorAll('[data-swatches]').forEach(function (box) {
      var scope = box.closest('.card') || box.closest('.product-in') || document;
      var img = scope.querySelector('.card-media img, .product-media img');
      if (!img) return;
      var name = box.querySelector('.swatch-name');
      box.addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b) return;
        box.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        img.src = b.dataset.img;
        var photo = scope.querySelector('.product-photo');
        if (photo && b.dataset.photo) {
          photo.src = b.dataset.photo;
          photo.alt = 'ZipString Original — ' + b.dataset.name + ' в руке';
        }
        name.textContent = b.dataset.name;
      });
    });
  })();

  // Меню подсвечивает раздел, в котором вы сейчас
  (function () {
    var links = [].slice.call(document.querySelectorAll('#nav a'));
    var map = {};
    links.forEach(function (a) {
      var href = a.getAttribute('href') || '';
      if (href.charAt(0) !== '#') return;     // ссылки на другие страницы селекторами не являются
      var el = document.querySelector(href);
      if (el) map[el.id] = a;
    });
    var obs = new IntersectionObserver(function (items) {
      items.forEach(function (it) {
        if (!it.isIntersecting) return;
        links.forEach(function (a) { a.removeAttribute('aria-current'); });
        map[it.target.id].setAttribute('aria-current', 'true');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(map).forEach(function (id) { obs.observe(document.getElementById(id)); });
  })();

  /* Карточка товара кликается целиком. Кнопка «Подробнее» остаётся на месте —
     она и задаёт адрес, так что клавиатура и скринридер работают как раньше. */
  (function () {
    document.querySelectorAll('.card').forEach(function (card) {
      var link = card.querySelector('a.btn[href]');
      if (!link) return;
      card.addEventListener('click', function (e) {
        if (e.target.closest('a, button, input, select, textarea, label')) return;
        if (String(window.getSelection() || '')) return;   // человек выделял текст
        link.click();
      });
    });
  })();

  /* Ролик трюка открывается во весь экран по клику: со звуком, с органами
     управления, Esc и клик по фону закрывают. Без скрипта ссылка просто
     ведёт на сам файл, поэтому трюк остаётся доступным в любом случае. */
  (function () {
    var box = null, vid = null, back = null;
    function close() {
      if (!box || !box.open) return;
      vid.pause();
      box.classList.remove('is-on');
      box.close();
      document.body.style.overflow = '';
      vid.removeAttribute('src'); vid.load();
      if (back && back.focus) back.focus();
    }
    function build() {
      box = document.createElement('dialog');
      box.className = 'lb';
      box.setAttribute('aria-labelledby', 'trick-dialog-name');
      box.innerHTML = '<div class="lb-in"><video controls playsinline loop></video>' +
                      '<p class="lb-name" id="trick-dialog-name"></p></div>' +
                      '<button class="lb-x" type="button" aria-label="Закрыть">\u00d7</button>';
      document.body.appendChild(box);
      vid = box.querySelector('video');
      box.addEventListener('click', function (e) {
        if (e.target === box || e.target.closest('.lb-x')) close();
      });
      box.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
      document.addEventListener('keydown', function (e) {
        if (!box.open || e.key !== 'Tab') return;
        e.preventDefault();
        var x = box.querySelector('.lb-x');
        (document.activeElement === x ? vid : x).focus();
      });
    }
    document.querySelectorAll('.trick[data-lightbox]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        if (!box) build();
        back = a;
        vid.src = a.getAttribute('href');
        box.querySelector('.lb-name').textContent = a.getAttribute('data-lightbox');
        box.showModal();
        box.classList.add('is-on');
        document.body.style.overflow = 'hidden';
        vid.play().catch(function () {});
        box.querySelector('.lb-x').focus();
      });
    });
  })();
})();
