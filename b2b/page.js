const narrow = matchMedia('(max-width: 860px), (max-height: 490px)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const panels = [...document.querySelectorAll('.panel')];
const artboards = document.querySelectorAll('.artboard');
const mobiles = document.querySelectorAll('.mobile-copy');

const updateMode = () => {
  const isMobile = narrow.matches;
  artboards.forEach(el => {
    el.inert = isMobile;
    el.setAttribute('aria-hidden', String(isMobile));
  });
  mobiles.forEach(el => {
    el.inert = !isMobile;
    el.setAttribute('aria-hidden', String(!isMobile));
  });
  document.querySelectorAll('video[data-src]').forEach(video => {
    const inMobile = Boolean(video.closest('.mobile-copy'));
    if (inMobile !== isMobile && !video.paused) video.pause();
  });
};
narrow.addEventListener('change', updateMode);
updateMode();

/* ─── ВИДЕО ПО ВИДИМОСТИ ─────────────────────────────────────────────────────── */
const clips = new Map();
const visibility = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    const handler = clips.get(target);
    if (handler) handler(isIntersecting);
  }
}, { threshold: 0.3 });

for (const video of document.querySelectorAll('video[data-src]')) {
  const slot = video.parentElement;
  const button = slot.querySelector('.clip-toggle');
  const label = video.getAttribute('aria-label') || 'Видео';
  const isDemo = Boolean(video.closest('#video'));
  const inMobile = Boolean(video.closest('.mobile-copy'));
  let visible = false;
  let pausedByUser = false;

  const isActiveBranch = () => inMobile === narrow.matches;

  const play = async () => {
    if (!isActiveBranch()) return;
    if (!video.hasAttribute('src')) video.src = video.dataset.src;
    try {
      await video.play();
    } catch {
      video.classList.remove('is-playing');
    }
  };

  const update = () => {
    if (!button) return;
    const playing = !video.paused && !video.ended;
    button.textContent = playing ? 'Ⅱ' : '▶';
    button.classList.toggle('is-paused', !playing);
    button.setAttribute('aria-label', `${playing ? 'Пауза' : 'Воспроизвести'}: ${label}`);
  };

  video.addEventListener('playing', () => {
    video.classList.add('is-playing');
    update();
  });
  video.addEventListener('pause', update);
  video.addEventListener('ended', () => {
    pausedByUser = true;
    update();
  });

  if (button) {
    button.addEventListener('click', async () => {
      if (isDemo) {
        pausedByUser = false;
        video.muted = false;
        if (video.paused) await play();
        video.controls = true;
        button.hidden = true;
        video.focus();
        return;
      }
      pausedByUser = !video.paused && !video.ended;
      if (pausedByUser) video.pause();
      else void play();
    });
    button.hidden = false;
    update();
  }

  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) video.pause();
    else if (visible && !pausedByUser && isActiveBranch()) void play();
  });

  clips.set(slot, isIntersecting => {
    visible = isIntersecting;
    if (!visible || !isActiveBranch()) video.pause();
    else if (!reducedMotion.matches && !pausedByUser) void play();
  });

  visibility.observe(slot);
}

/* ─── МАСШТАБ 1920×1080 НА ВСЮ ШИРИНУ ────────────────────────────────────────── */
function fitDeck(artboard) {
  const canvas = artboard.querySelector('.canvas');
  const width = artboard.clientWidth;
  if (canvas && width > 0) {
    canvas.style.setProperty('--deck-scale', String(width / 1920));
  }
}
const deckObserver = new ResizeObserver(entries => {
  for (const entry of entries) fitDeck(entry.target);
});
for (const artboard of artboards) {
  fitDeck(artboard);
  deckObserver.observe(artboard);
}

/* ─── АНИМАЦИИ ПОЯВЛЕНИЯ СЛАЙДОВ (IntersectionObserver) ─────────────────────── */
const revealAll = () => {
  panels.forEach(p => p.classList.add('is-revealed', 'is-inview'));
  document.querySelectorAll('[data-anim]').forEach(el => el.classList.add('is-in'));
};

if (reducedMotion.matches) {
  revealAll();
} else {
  // Первый слайд раскрывается сразу после первого кадра
  requestAnimationFrame(() => {
    if (panels[0]) panels[0].classList.add('is-revealed', 'is-inview');
  });

  const panelObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      entry.target.classList.toggle('is-inview', entry.isIntersecting);
      if (entry.isIntersecting) {
        entry.target.classList.add('is-revealed');
      }
    }
  }, { threshold: 0.16, rootMargin: '0px 0px -6% 0px' });

  panels.forEach(p => panelObserver.observe(p));

  // На мобильном (высокие секции) раскрываем отдельные карточки по мере прокрутки
  const mobObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('is-in');
      mobObserver.unobserve(entry.target);
    }
  }, { threshold: 0.12, rootMargin: '0px 0px -4% 0px' });

  document.querySelectorAll('.mobile-copy [data-anim]').forEach(el => mobObserver.observe(el));
}

reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) revealAll();
});

/* ─── ПРОГРЕСС-БАР ЧТЕНИЯ (rAF) ─────────────────────────────────────────────── */
const progressBar = document.getElementById('deckProgress');
if (progressBar) {
  let scheduled = false;
  const drawProgress = () => {
    const doc = document.documentElement;
    const max = doc.scrollHeight - doc.clientHeight;
    const ratio = max > 0 ? Math.min(1, Math.max(0, doc.scrollTop / max)) : 0;
    progressBar.style.transform = `scaleX(${ratio})`;
    scheduled = false;
  };
  addEventListener('scroll', () => {
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(drawProgress);
    }
  }, { passive: true });
  addEventListener('resize', drawProgress, { passive: true });
  drawProgress();
}

/* ─── НАВИГАЦИЯ ПО СЛАЙДАМ С КЛАВИАТУРЫ (PgDown / PgUp / Shift+Стрелки) ─────── */
document.addEventListener('keydown', e => {
  if (narrow.matches) return;
  if (e.target && /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(e.target.tagName)) return;
  let dir = 0;
  if (e.key === 'PageDown' || (e.shiftKey && e.key === 'ArrowDown')) dir = 1;
  if (e.key === 'PageUp' || (e.shiftKey && e.key === 'ArrowUp')) dir = -1;
  if (!dir) return;
  e.preventDefault();
  const y = window.scrollY + window.innerHeight * 0.35;
  let cur = 0;
  for (let i = 0; i < panels.length; i++) {
    if (panels[i].offsetTop <= y) cur = i;
  }
  const next = Math.max(0, Math.min(panels.length - 1, cur + dir));
  panels[next].scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'start' });
});
