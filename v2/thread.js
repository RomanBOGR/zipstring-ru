/* Нить ZipString в герое.
   У товара нить закольцована: оба конца сидят в корпусе, ролики разгоняют
   петлю, и она парит, повторяя движение руки с задержкой. Поэтому здесь не
   свободная цепочка, а именно петля: параметрическая форма-капля, каждая
   точка которой берёт положение корпуса из прошлого — чем дальше по петле,
   тем глубже в историю. Отсюда шлейф при движении и живая волна на месте. */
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
  var LAG = 0.7;                 // кадров задержки на точку — длина шлейфа
  var w = 0, h = 0, dpr = 1;
  var hist = [];                 // история корпуса: {x, y, a}
  var head = { x: 0, y: 0 }, target = { x: 0, y: 0 };
  var aim = -0.6;                // направление выхода нити, рад
  var phase = 0, manual = false, t0 = performance.now();

  function resize() {
    var r = host.getBoundingClientRect();
    w = r.width; h = r.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = w * dpr; cv.height = h * dpr;
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!hist.length) { head.x = target.x = w * 0.66; head.y = target.y = h * 0.46; }
  }

  // без курсора рука ведёт восьмёрку — так снимают трюки на роликах бренда
  function drift(now) {
    var t = (now - t0) / 1000;
    target.x = w * (0.62 + 0.20 * Math.sin(t * 0.5));
    target.y = h * (0.46 + 0.22 * Math.sin(t * 0.8 + 1.1));
  }

  function step() {
    var px = head.x, py = head.y;
    head.x += (target.x - head.x) * 0.10;
    head.y += (target.y - head.y) * 0.10;

    // нить уходит вбок от движения: рука ведёт, петля отстаёт и заворачивает
    var vx = head.x - px, vy = head.y - py;
    var speed = Math.hypot(vx, vy);
    var want = speed > 0.6 ? Math.atan2(vy, vx) - 1.9 : aim + 0.006;
    var d = ((want - aim + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    aim += d * 0.06;

    hist.unshift({ x: head.x, y: head.y, a: aim });
    if (hist.length > N * LAG + 4) hist.pop();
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
    var L = Math.min(w, h) * 0.46, W = L * 0.44;
    pts.length = 0;
    for (var i = 0; i < N; i++) {
      var u = (i / (N - 1)) * Math.PI * 2;
      var f = hist[Math.min(hist.length - 1, Math.round(i * LAG))] || hist[0];
      var p = shape(u, L, W);
      var c = Math.cos(f.a), sn = Math.sin(f.a);
      pts.push({ x: f.x + p.x * c - p.y * sn, y: f.y + p.x * sn + p.y * c });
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
    // 2.645 рад — угол от центра снимка к головке с роликами: разворачиваем
    // корпус так, чтобы нить выходила из роликов, а не из хвоста
    tool.style.transform = 'translate(' + head.x + 'px,' + head.y + 'px) rotate(' +
      (aim + 2.645) + 'rad) translate(-11.5%, -20%)';
  }

  var live = true;
  function frame(now) {
    if (!live) return;
    if (!manual) drift(now);
    step(); build(); draw();
    requestAnimationFrame(frame);
  }

  host.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;   // на тачскрине палец закрывает эффект
    var r = host.getBoundingClientRect();
    target.x = e.clientX - r.left; target.y = e.clientY - r.top;
    manual = true;
    host.classList.add('is-tracking');
  });
  host.addEventListener('pointerleave', function () {
    manual = false; t0 = performance.now();
    host.classList.remove('is-tracking');
  });
  window.addEventListener('resize', resize);
  new IntersectionObserver(function (e) {
    var vis = e[0].isIntersecting;
    if (vis && !live) { live = true; requestAnimationFrame(frame); }
    live = vis;
  }).observe(host);

  resize();
  for (var i = 0; i < 40; i++) step();       // история, чтобы петля собралась сразу
  if (still.matches) { build(); draw(); }    // без движения — один кадр
  else requestAnimationFrame(frame);
})();
