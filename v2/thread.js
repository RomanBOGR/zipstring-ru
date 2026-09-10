/* Живая нить ZipString.
   Товар работает так: закольцованная нить выходит из корпуса двумя концами,
   ролики разгоняют её до 65 км/ч, и петля парит, повторяя движения руки
   с заметной задержкой. Здесь то же самое: верле-цепочка, оба конца которой
   закреплены на «устройстве» (курсор либо автопилот), инерция даёт тот самый
   провис и вихревой след. */
(function () {
  var host = document.querySelector('.hero');
  if (!host) return;

  var still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var cv = document.createElement('canvas');
  cv.className = 'thread-canvas';
  cv.setAttribute('aria-hidden', 'true');
  host.appendChild(cv);
  var ctx = cv.getContext('2d');

  var N = 78;                 // точек в петле
  var pts = [], w = 0, h = 0, dpr = 1;
  var head = { x: 0, y: 0 };  // «устройство» — откуда выходит нить
  var target = { x: 0, y: 0 };
  var manual = false;         // курсор перехватил управление
  var t0 = performance.now();

  function resize() {
    var r = host.getBoundingClientRect();
    w = r.width; h = r.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = w * dpr; cv.height = h * dpr;
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!pts.length) seed();
  }

  function seed() {
    head.x = target.x = w * 0.68;
    head.y = target.y = h * 0.5;
    pts = [];
    for (var i = 0; i < N; i++) pts.push({ x: head.x, y: head.y, px: head.x, py: head.y });
  }

  // автопилот: рука рисует восьмёрку — так снимают трюки на промо-роликах
  function drift(now) {
    var t = (now - t0) / 1000;
    target.x = w * (0.60 + 0.26 * Math.sin(t * 0.45));
    target.y = h * (0.50 + 0.26 * Math.sin(t * 0.72 + 1.2));
  }

  var span = 0, rMax = 0;     // длина сегмента и предельный радиус петли
  function step() {
    rMax = Math.min(w, h) * 0.52;
    span = rMax * 2.8 / N;

    head.x += (target.x - head.x) * 0.14;
    head.y += (target.y - head.y) * 0.14;

    for (var i = 0; i < N; i++) {
      var p = pts[i];
      var vx = (p.x - p.px) * 0.965, vy = (p.y - p.py) * 0.965;
      p.px = p.x; p.py = p.y;
      // нить не падает, а кружит: ролики закручивают петлю вокруг корпуса.
      // Тангенциальная сила даёт вращение, слабая радиальная — раскрывает петлю,
      // а на дальнем радиусе она меняет знак, иначе нить улетает за экран.
      var dx = p.x - head.x, dy = p.y - head.y;
      var d = Math.hypot(dx, dy) || 1;
      p.x += vx + (-dy / d) * 0.30 + (dx / d) * 0.10;
      p.y += vy + (dx / d) * 0.30 + (dy / d) * 0.10 + 0.04;
    }

    // оба конца сидят в корпусе, чуть разнесённые — как два выхода нити
    for (var k = 0; k < 10; k++) {
      pts[0].x = head.x - 7; pts[0].y = head.y;
      pts[N - 1].x = head.x + 7; pts[N - 1].y = head.y;
      for (var j = 0; j < N - 1; j++) {
        var a = pts[j], b = pts[j + 1];
        var ddx = b.x - a.x, ddy = b.y - a.y;
        var dist = Math.hypot(ddx, ddy) || 1;
        var f = (dist - span) / dist * 0.5;
        var mx = ddx * f, my = ddy * f;
        if (j !== 0) { a.x += mx; a.y += my; }
        if (j + 1 !== N - 1) { b.x -= mx; b.y -= my; }
      }
    }

    // петля не улетает за пределы героя: держим её в радиусе от корпуса и в кадре
    for (var m = 1; m < N - 1; m++) {
      var q = pts[m];
      var qx = q.x - head.x, qy = q.y - head.y, qd = Math.hypot(qx, qy) || 1;
      if (qd > rMax) { q.x = head.x + qx / qd * rMax; q.y = head.y + qy / qd * rMax; }
      if (q.x < 8) q.x = 8; else if (q.x > w - 8) q.x = w - 8;
      if (q.y < 8) q.y = 8; else if (q.y > h - 8) q.y = h - 8;
    }
  }

  function stroke(width, color, blur) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < N - 1; i++) {
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
    }
    ctx.lineWidth = width; ctx.strokeStyle = color;
    ctx.shadowBlur = blur; ctx.shadowColor = color;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.stroke();
  }

  // след: на видео нить размазана скоростью, один контур выглядит статичной проволокой
  var ghosts = [], tick = 0;
  function snapshot() {
    var f = new Float32Array(N * 2);
    for (var i = 0; i < N; i++) { f[i * 2] = pts[i].x; f[i * 2 + 1] = pts[i].y; }
    ghosts.unshift(f);
    if (ghosts.length > 3) ghosts.pop();
  }
  function strokeGhost(f, alpha) {
    ctx.beginPath();
    ctx.moveTo(f[0], f[1]);
    for (var i = 1; i < N - 1; i++) {
      ctx.quadraticCurveTo(f[i * 2], f[i * 2 + 1], (f[i * 2] + f[i * 2 + 2]) / 2, (f[i * 2 + 1] + f[i * 2 + 3]) / 2);
    }
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(44,205,241,' + alpha + ')';
    ctx.shadowBlur = 12; ctx.shadowColor = 'rgba(44,205,241,0.6)';
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.stroke();
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    for (var g = ghosts.length - 1; g >= 0; g--) strokeGhost(ghosts[g], 0.10 * (3 - g));
    stroke(9, 'rgba(14,255,176,0.16)', 26);   // ореол
    stroke(4, 'rgba(44,205,241,0.55)', 16);   // тело нити
    stroke(1.8, 'rgba(240,255,251,0.98)', 8); // раскалённое ядро
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur = 0;
  }

  var live = true;   // за экраном героя считать нечего
  function frame(now) {
    if (!live) return;
    if (!manual) drift(now);
    step();
    if (++tick % 3 === 0) snapshot();
    draw();
    requestAnimationFrame(frame);
  }
  new IntersectionObserver(function (e) {
    var vis = e[0].isIntersecting;
    if (vis && !live) { live = true; t0 = performance.now(); requestAnimationFrame(frame); }
    live = vis;
  }).observe(host);

  host.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;   // на тачскрине палец закрывает эффект
    var r = host.getBoundingClientRect();
    target.x = e.clientX - r.left; target.y = e.clientY - r.top;
    manual = true;
  });
  host.addEventListener('pointerleave', function () { manual = false; t0 = performance.now(); });
  window.addEventListener('resize', resize);

  resize();
  if (still.matches) {
    // без движения — один устоявшийся кадр, петля просто есть
    for (var i = 0; i < 240; i++) step();
    draw();
  } else {
    requestAnimationFrame(frame);
  }
})();
