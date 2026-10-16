/* Слой движения v2.
   Правило одно: без JS страница остаётся полностью видимой — начальные
   состояния живут под классом .js, который ставится в <head>. */
(function () {
  var still = window.matchMedia('(prefers-reduced-motion: reduce)');

  // 1. Появление блоков со ступенькой
  function reveal() {
    var items = [];
    document.querySelectorAll('[data-reveal]').forEach(function (el) { items.push([el, 0]); });
    document.querySelectorAll('[data-reveal-group]').forEach(function (g) {
      [].forEach.call(g.children, function (el, i) { el.setAttribute('data-reveal', ''); items.push([el, i]); });
    });
    if (still.matches) { items.forEach(function (p) { p[0].classList.add('is-in'); }); return; }
    var io = new IntersectionObserver(function (list) {
      list.forEach(function (it) {
        if (!it.isIntersecting) return;
        var idx = +(it.target.dataset.step || 0);
        it.target.style.transitionDelay = (idx * 70) + 'ms';
        it.target.classList.add('is-in');
        io.unobserve(it.target);
      });
    }, { rootMargin: '0px 0px -12% 0px' });
    items.forEach(function (p) { p[0].dataset.step = p[1]; io.observe(p[0]); });
  }

  // 2. Заголовок героя раскрывается по словам из-под маски
  function splitH1() {
    var h1 = document.querySelector('.hero .h1');
    if (!h1) return;
    [].slice.call(h1.childNodes).forEach(function (n) {
      if (n.nodeType !== 3 || !n.textContent.trim()) return;
      var frag = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach(function (part) {
        if (!part.trim()) { frag.appendChild(document.createTextNode(part)); return; }
        var m = document.createElement('span'); m.className = 'word';
        var i = document.createElement('i'); i.textContent = part;
        m.appendChild(i); frag.appendChild(m);
      });
      n.parentNode.replaceChild(frag, n);
    });
    var words = h1.querySelectorAll('.word i');
    words.forEach(function (i, k) { i.style.transitionDelay = (80 + k * 70) + 'ms'; });
    requestAnimationFrame(function () { h1.classList.add('is-in'); });
  }

  // 3. Шапка уплотняется, когда первый экран уехал
  function header() {
    var hdr = document.querySelector('header'), hero = document.querySelector('.hero');
    if (!hdr || !hero) return;
    new IntersectionObserver(function (e) {
      hdr.classList.toggle('is-stuck', !e[0].isIntersecting);
    }, { threshold: 0.05 }).observe(hero);
  }

  // 4. Видео трюка проявляется поверх постера — иначе подмена мигает
  function tricks() {
    document.querySelectorAll('.trick video').forEach(function (v) {
      v.addEventListener('playing', function () { v.classList.add('is-ready'); });
      v.addEventListener('pause', function () { v.classList.remove('is-ready'); });
    });
  }

  // 5. Фон героя: два ролика по очереди, со сквозным переходом
  function heroLoop() {
    var box = document.querySelector('.hero-bg');
    if (!box) return;
    var vids = [].slice.call(box.querySelectorAll('video'));
    if (vids.length < 2) return;
    if (still.matches) { vids.forEach(function (v) { v.pause(); }); return; }
    vids[0].play().catch(function () {});
    var i = 0;
    vids.slice(1).forEach(function (v) {   // остальные сцены грузим после первой
      v.src = v.dataset.src; v.load();
    });
    function swap() {
      var cur = vids[i], next = vids[i = (i + 1) % vids.length];
      next.currentTime = 0;
      next.play().catch(function () {});
      next.classList.add('is-on');
      cur.classList.remove('is-on');
      setTimeout(function () { cur.pause(); }, 900);   // гасим после перехода
    }
    // сцена держится два прохода: 2,5-секундный кусок сам по себе мелькает
    var runs = 0;
    vids.forEach(function (v) {
      v.addEventListener('ended', function () {
        if (++runs % 2) { v.currentTime = 0; v.play().catch(function () {}); return; }
        swap();
      });
    });
  }

  reveal(); header(); tricks(); heroLoop();
  var h1 = document.querySelector('.hero .h1');
  if (!h1) return;                       // на внутренних страницах героя-видео нет
  if (!still.matches) splitH1(); else h1.classList.add('is-in');
})();
