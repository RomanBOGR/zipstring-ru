const narrow = matchMedia('(max-width: 860px), (max-height: 490px)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const copy = document.querySelectorAll('.canvas [data-copy]');
const updateCopy = () => copy.forEach(node => { node.inert = narrow.matches; });
document.querySelector('.reading-toggle')?.remove();
narrow.addEventListener('change', updateCopy);
updateCopy();

const clips = new Map();
const visibility = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) clips.get(target)(isIntersecting);
}, { threshold: 0.35 });

for (const video of document.querySelectorAll('video[data-src]')) {
  const button = video.nextElementSibling;
  const label = video.getAttribute('aria-label');
  let visible = false;
  let pausedByUser = false;
  const play = async () => {
    if (!video.hasAttribute('src')) video.src = video.dataset.src;
    try { await video.play(); }
    catch { video.classList.remove('is-playing'); }
  };
  const update = () => {
    const playing = !video.paused && !video.ended;
    button.textContent = playing ? 'Ⅱ' : '▶';
    button.setAttribute('aria-label', `${playing ? 'Пауза' : 'Воспроизвести'}: ${label}`);
  };
  video.addEventListener('playing', () => { video.classList.add('is-playing'); update(); });
  video.addEventListener('pause', update);
  video.addEventListener('ended', () => { pausedByUser = true; update(); });
  button.addEventListener('click', async () => {
    if (video.closest('#video')) {
      pausedByUser = false;
      if (video.paused) await play();
      if (video.readyState >= 2 && !video.error) {
        video.controls = true;
        button.hidden = true;
        video.focus();
      }
      return;
    }
    pausedByUser = !video.paused && !video.ended;
    if (pausedByUser) video.pause();
    else void play();
  });
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) video.pause();
    else if (visible && !pausedByUser) void play();
  });
  const slot = video.parentElement;
  clips.set(slot, isIntersecting => {
    visible = isIntersecting;
    if (!visible) video.pause();
    else if (!reducedMotion.matches && !pausedByUser) void play();
  });
  button.hidden = false;
  visibility.observe(slot);
}

function fitDeck(artboard) {
  const canvas = artboard.querySelector('.canvas');
  const width = artboard.clientWidth;
  if (canvas && width > 0) canvas.style.setProperty('--deck-scale', String(width / 1920));
}
const deckObserver = new ResizeObserver(entries => {
  for (const entry of entries) fitDeck(entry.target);
});
for (const artboard of document.querySelectorAll('.artboard')) {
  fitDeck(artboard);
  deckObserver.observe(artboard);
}
