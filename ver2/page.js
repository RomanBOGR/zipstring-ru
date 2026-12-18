(() => {
  'use strict';

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1. Reading progress bar (rAF passive scroll)
  const bar = document.getElementById('readProgress');
  if (bar) {
    let raf = 0;
    const updateBar = () => {
      raf = 0;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const p = Math.min(1, Math.max(0, window.scrollY / max));
      bar.style.transform = `scaleX(${p})`;
    };
    window.addEventListener('scroll', () => {
      if (!raf) raf = requestAnimationFrame(updateBar);
    }, { passive: true });
    updateBar();
  }

  // 2. Mobile drawer with backdrop + Escape close
  const burger = document.getElementById('burgerBtn');
  const drawer = document.getElementById('mobileDrawer');
  const backdrop = document.getElementById('mobileBackdrop');
  const setMenu = (open) => {
    if (!burger || !drawer || !backdrop) return;
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    drawer.classList.toggle('is-open', open);
    backdrop.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
  };
  if (burger && drawer && backdrop) {
    burger.addEventListener('click', () => setMenu(!drawer.classList.contains('is-open')));
    backdrop.addEventListener('click', () => setMenu(false));
    drawer.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') setMenu(false);
    });
  }

  // 3. Reveal animations (low threshold + immediate reveal for above-the-fold)
  const animEls = Array.from(document.querySelectorAll('[data-anim]'));
  if (reduced || !('IntersectionObserver' in window)) {
    animEls.forEach((el) => el.classList.add('is-in'));
  } else {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.05, rootMargin: '0px 0px 40px 0px' });
    animEls.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.95) {
        el.classList.add('is-in');
      } else {
        io.observe(el);
      }
    });
  }

  // 4. Inline video autoplay when in view + play/pause button
  const inlineVideos = Array.from(document.querySelectorAll('video[data-autoplay]'));
  if ('IntersectionObserver' in window && !reduced) {
    const vio = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const v = entry.target;
        if (entry.isIntersecting) {
          if (!v.src && v.dataset.src) v.src = v.dataset.src;
          v.play().catch(() => {});
        } else {
          v.pause();
        }
      });
    }, { threshold: 0.15 });
    inlineVideos.forEach((v) => vio.observe(v));
  }

  document.querySelectorAll('[data-vid-toggle]').forEach((btn) => {
    const target = document.getElementById(btn.dataset.vidToggle);
    if (!target) return;
    btn.addEventListener('click', () => {
      if (target.paused) {
        if (!target.src && target.dataset.src) target.src = target.dataset.src;
        target.play().catch(() => {});
        btn.textContent = '❚❚';
        btn.setAttribute('aria-label', 'Пауза');
      } else {
        target.pause();
        btn.textContent = '▶';
        btn.setAttribute('aria-label', 'Воспроизвести');
      }
    });
  });

  // 5. Color swatches on Original card
  document.querySelectorAll('[data-swatches]').forEach((wrap) => {
    const img = document.getElementById(wrap.dataset.targetImg);
    const label = wrap.querySelector('.swatch-label');
    const btns = Array.from(wrap.querySelectorAll('.swatch-btn'));
    btns.forEach((b) => {
      b.addEventListener('click', () => {
        btns.forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
        if (img && b.dataset.img) {
          img.src = b.dataset.img;
          img.alt = `ZipString Original — ${b.dataset.name}`;
        }
        if (label && b.dataset.name) label.textContent = b.dataset.name;
      });
    });
  });

  // 6. Native <dialog> video lightbox for Tricks
  const dialog = document.getElementById('trickDialog');
  const dialogTitle = document.getElementById('trickDialogTitle');
  const dialogVideo = document.getElementById('trickDialogVideo');
  const dialogClose = document.getElementById('trickDialogClose');

  if (dialog && dialogVideo) {
    const closeDialog = () => {
      dialogVideo.pause();
      dialogVideo.removeAttribute('src');
      dialogVideo.load();
      if (dialog.open) dialog.close();
    };
    document.querySelectorAll('[data-lightbox]').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        if (dialogTitle) dialogTitle.textContent = link.dataset.lightbox || 'Трюк ZipString';
        dialogVideo.src = link.getAttribute('href');
        dialog.showModal();
        dialogVideo.play().catch(() => {});
      });
    });
    if (dialogClose) dialogClose.addEventListener('click', closeDialog);
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) closeDialog();
    });
    dialog.addEventListener('close', () => {
      dialogVideo.pause();
    });
  }
})();
