const narrow = matchMedia('(max-width: 860px), (max-height: 490px)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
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
  // Паузим видео в неактивной ветке, чтобы не крутились в фоне
  document.querySelectorAll('video[data-src]').forEach(video => {
    const inMobile = Boolean(video.closest('.mobile-copy'));
    if (inMobile !== isMobile && !video.paused) video.pause();
  });
};
narrow.addEventListener('change', updateMode);
updateMode();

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
