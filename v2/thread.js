/* Нить ZipString в герое.
   У товара нить закольцована: оба конца сидят в корпусе, ролики разгоняют
   петлю, и она парит, повторяя движение руки с задержкой. Поэтому здесь не
   свободная цепочка, а именно петля: параметрическая форма-капля, каждая
   точка которой берёт положение корпуса из прошлого — чем дальше по петле,
   тем глубже в историю. Отсюда шлейф при движении и живая волна на месте.

   Петля у ZipString ВЕРТИКАЛЬНА: центробежная сила разгоняет нить, гравитация
   держит плоскость — на любом ролике бренда нить стоит столбом, как её ни
   веди. Поэтому ось петли здесь не крутится за рукой, а лишь отклоняется от
   вертикали на рывке и возвращается обратно. */
(function () {
  var host = document.querySelector('.hero');
  if (!host) return;

  var still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var cv = document.createElement('canvas');
  cv.className = 'thread-canvas';
  cv.setAttribute('aria-hidden', 'true');
  host.appendChild(cv);
  var ctx = cv.getContext('2d');

  var tool = document.createElement('img');
  tool.className = 'thread-tool';
  tool.src = 'assets/product-original.webp?v=3';
  tool.alt = '';
  tool.setAttribute('aria-hidden', 'true');
  host.appendChild(tool);

  var N = 90;                    // точек в петле
  var LAG = 14;                  // максимум кадров запаздывания — в середине петли
  var w = 0, h = 0, dpr = 1;
  // геометрия зависит от ширины: на десктопе петля ходит по правой половине,
  // на узком экране текст занимает всю ширину — уводим её к центру и уменьшаем,
  // иначе корпус срезается краем экрана
  var DX = 0.75, AX = 0.09, LK = 0.52;
  var hist = [];                 // история корпуса: {x, y, a}
  var head = { x: 0, y: 0 }, target = { x: 0, y: 0 };
  var UP = -Math.PI / 2;         // ось петли: строго вверх от корпуса
  var TILT = 0.34;               // максимальный отклон от вертикали на рывке, рад
  var aim = UP;                  // направление выхода нити, рад
  var phase = 0, manual = false, t0 = performance.now();

  function resize() {
    var r = host.getBoundingClientRect();
    w = r.width; h = r.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = w * dpr; cv.height = h * dpr;
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var narrow = w < 1000;
    DX = narrow ? 0.60 : 0.75;
    AX = narrow ? 0.06 : 0.09;
    LK = narrow ? 0.44 : 0.52;   // петля длиннее корпуса — она и есть главный герой
    if (!hist.length) { head.x = target.x = w * DX; head.y = target.y = h * 0.60; }
  }

  // без курсора рука ведёт восьмёрку — так снимают трюки на роликах бренда.
  // Ходит только по правой половине: слева заголовок, кнопки и цена, и петля
  // не должна их перечёркивать
  function drift(now) {
    var t = (now - t0) / 1000;
    target.x = w * (DX + AX * Math.sin(t * 0.5));
    // вертикальный ход короче горизонтального: петля стоит над корпусом и на
    // верхней точке дрейфа упиралась бы в шапку
    target.y = h * (0.60 + 0.12 * Math.sin(t * 0.8 + 1.1));
  }

  function step() {
    var px = head.x, py = head.y;
    head.x += (target.x - head.x) * 0.07;
    head.y += (target.y - head.y) * 0.07;

    // петля отклоняется от вертикали в сторону движения — но только наклоняется,
    // а не разворачивается: горизонтальной она не бывает
    var vx = head.x - px, vy = head.y - py;
    var speed = Math.hypot(vx, vy);
    var want = UP + Math.max(-TILT, Math.min(TILT, -vx * 0.055));
    var d = ((want - aim + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    aim += d * 0.06;

    hist.unshift({ x: head.x, y: head.y, a: aim });
    if (hist.length > LAG + 4) hist.pop();
    phase += 0.09 + speed * 0.004;
  }

  // форма петли в осях корпуса: длина по x, раскрытие по y, ноль на концах
  function shape(u, L, W) {
    var s = Math.sin(u / 2);
    return {
      x: L * s * s,
      y: W * Math.sin(u) * (0.62 + 0.38 * s) + W * 0.16 * Math.sin(u * 3 + phase) * s
    };
  }

  var pts = [];
  function build() {
    var L = Math.min(w, h) * LK, W = L * 0.38, drag = L * 0.34;
    pts.length = 0;
    for (var i = 0; i < N; i++) {
      var u = (i / (N - 1)) * Math.PI * 2;
      // запаздывание максимально в середине петли и сходит в ноль к концам —
      // иначе на быстром движении конец нити отстаёт от корпуса и петля рвётся
      var sq = Math.sin(u / 2); sq *= sq;
      var f = hist[Math.min(hist.length - 1, Math.round(LAG * sq))] || hist[0];
      // шлейф ограничен: на рывке нить тянется за корпусом, но не отрывается
      var lx = f.x - head.x, ly = f.y - head.y, ld = Math.hypot(lx, ly);
      if (ld > drag) { var k = drag / ld; lx *= k; ly *= k; }
      var bx = head.x + lx, by = head.y + ly;
      var p = shape(u, L, W);
      var c = Math.cos(f.a), sn = Math.sin(f.a);
      var X = bx + p.x * c - p.y * sn, Y = by + p.x * sn + p.y * c;
      // на рывке растянутая петля не должна вылетать из героя
      pts.push({ x: Math.max(6, Math.min(w - 6, X)), y: Math.max(6, Math.min(h - 6, Y)) });
    }
  }

  // соседние точки берут разные кадры истории: на рывке появляется пила —
  // снимаем её парой проходов усреднения, концы не трогаем
  function smooth() {
    for (var k = 0; k < 2; k++) {
      for (var i = 1; i < N - 1; i++) {
        pts[i].x = (pts[i - 1].x + pts[i].x * 2 + pts[i + 1].x) / 4;
        pts[i].y = (pts[i - 1].y + pts[i].y * 2 + pts[i + 1].y) / 4;
      }
    }
  }

  function path(arr) {
    ctx.beginPath();
    ctx.moveTo(arr[0].x, arr[0].y);
    for (var i = 1; i < arr.length - 1; i++) {
      ctx.quadraticCurveTo(arr[i].x, arr[i].y, (arr[i].x + arr[i + 1].x) / 2, (arr[i].y + arr[i + 1].y) / 2);
    }
    ctx.lineTo(arr[arr.length - 1].x, arr[arr.length - 1].y);
  }
  function stroke(width, color, blur) {
    path(pts);
    ctx.lineWidth = width; ctx.strokeStyle = color;
    ctx.shadowBlur = blur; ctx.shadowColor = color;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.stroke();
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    stroke(12, 'rgba(14,255,176,0.13)', 30);   // ореол
    stroke(4.5, 'rgba(44,205,241,0.55)', 18);  // тело нити
    stroke(1.8, 'rgba(240,255,251,0.98)', 9);  // раскалённое ядро
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur = 0;

    // корпус: головка с роликами приходится ровно на точку, откуда выходит нить
    // 2.772 рад — угол оси корпуса на снимке (от хвоста к роликам): разворачиваем
    // так, чтобы нить выходила из щели между роликами, а не из середины корпуса
    // отражать корпус нельзя — зеркальный логотип читается хуже перевёрнутого,
    // да и настоящее устройство в руке просто поворачивается
    tool.style.transform = 'translate(' + head.x + 'px,' + head.y + 'px) rotate(' +
      (aim + 2.772) + 'rad) translate(-9%, -29%)';
  }

  var live = true;
  function frame(now) {
    if (!live) return;
    if (!manual) drift(now);
    step(); build(); smooth(); draw();
    requestAnimationFrame(frame);
  }

  host.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;   // на тачскрине палец закрывает эффект
    var r = host.getBoundingClientRect();
    target.x = e.clientX - r.left; target.y = e.clientY - r.top;
    manual = true;
    host.classList.add('is-tracking');
  });
  // над кнопкой корпус уходит в тень, чтобы не спорить с обычным курсором
  host.addEventListener('pointerover', function (e) {
    host.classList.toggle('is-over-ui', !!e.target.closest('a, button'));
  });
  host.addEventListener('pointerleave', function () {
    manual = false; t0 = performance.now();
    host.classList.remove('is-tracking');
    host.classList.remove('is-over-ui');
  });
  window.addEventListener('resize', resize);
  new IntersectionObserver(function (e) {
    var vis = e[0].isIntersecting;
    if (vis && !live) { live = true; requestAnimationFrame(frame); }
    live = vis;
  }).observe(host);

  resize();
  for (var i = 0; i < 40; i++) step();       // история, чтобы петля собралась сразу
  if (still.matches) { build(); smooth(); draw(); }    // без движения — один кадр
  else requestAnimationFrame(frame);
})();
