import { showPlayState } from '../lib/play-state.js';

// ------------------------------------------------------------------ the home page's hero: its entrance
(() => {
  const hero = document.querySelector('.home-hero');
  const h1 = hero?.querySelector('h1');
  const root = document.documentElement;
  if (!hero) return;
  const shown = (still = false) => {
    hero.classList.toggle('is-still', still);
    hero.classList.remove('is-entering');
    hero.classList.add('is-entered');
  };
  if (!h1 || !root.classList.contains('hero-wait') || matchMedia('(prefers-reduced-motion: reduce)').matches
    || hero.getBoundingClientRect().bottom < 0) { shown(true); return; }
  if (root.classList.contains('hero-late')) { setTimeout(shown, 400); return; }

  const ease = 'cubic-bezier(.22, 1, .36, 1)';
  const anims = [];
  let words = null, over = false;
  const finish = () => {
    if (over) return;
    over = true;
    anims.forEach((a) => a.cancel());
    if (words) { h1.replaceChildren(...words.original); h1.removeAttribute('aria-label'); }
    shown();
  };
  const splitWords = () => {
    const original = [...h1.childNodes];
    const copy = h1.cloneNode(true);
    const boxes = [];
    const walk = (node) => [...node.childNodes].forEach((n) => {
      if (n.nodeType === Node.ELEMENT_NODE) { walk(n); return; }
      if (n.nodeType !== Node.TEXT_NODE) return;
      const parts = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (!part.trim()) { parts.append(part); return; }
        const box = document.createElement('span');
        const word = document.createElement('span');
        box.className = 'hero__word';
        box.setAttribute('aria-hidden', 'true');
        word.textContent = part;
        box.append(word);
        boxes.push(box);
        parts.append(box);
      });
      n.replaceWith(parts);
    });
    walk(copy);
    h1.setAttribute('aria-label', h1.textContent.replace(/\s+/g, ' ').trim());
    h1.replaceChildren(...copy.childNodes);
    const lines = [];
    let top = null;
    boxes.forEach((box) => {
      const y = box.getBoundingClientRect().top;
      if (top === null || Math.abs(y - top) > 3) { lines.push([]); top = y; }
      lines[lines.length - 1].push(box.firstChild);
    });
    return { original, lines };
  };
  const fontsIn = Promise.race([document.fonts ? document.fonts.ready : Promise.resolve(), new Promise((r) => setTimeout(r, 250))]);
  fontsIn.then(() => {
    if (over) return;
    if (root.classList.contains('hero-late')) { over = true; setTimeout(shown, 400); return; }
    words = splitWords();
    hero.classList.add('is-entering');
    const { lines } = words;
    const step = Math.min(50, 100 / Math.max(1, lines.length - 1));
    lines.forEach((line, i) => line.forEach((w) => anims.push(w.animate(
      [{ transform: 'translateY(calc(100% + .2em))' }, { transform: 'none' }],
      { duration: 380, delay: i * step, easing: ease, fill: 'both' }))));
    Promise.all(anims.map((a) => a.finished)).then(finish, finish);
  }).catch(finish);
  setTimeout(finish, 1200);
})();

// ------------------------------------------------------------------ the home page's render clip
(() => {
  const video = document.querySelector('[data-hero-video]');
  const btn = document.querySelector('[data-hero-pause]');
  if (!video || !btn) return;
  const show = (playing) => {
    btn.hidden = false;
    showPlayState(btn, playing, 'the video');
  };
  let attached = false;
  const attach = () => {
    if (attached) return;
    attached = true;
    video.querySelectorAll('source[data-src]').forEach((s) => { s.src = s.dataset.src; });
    video.preload = 'auto';
    video.load();
  };
  let wanted = true, visible = false, watching = false;
  const play = () => { attach(); return video.play().then(() => show(true)).catch(() => { wanted = false; show(false); }); };
  const watch = () => {
    if (watching) return;
    watching = true;
    if (!('IntersectionObserver' in window)) { if (wanted) play(); return; }
    new IntersectionObserver((es) => {
      visible = es.some((e) => e.isIntersecting);
      if (visible && wanted && video.paused) play();
      else if (!visible && !video.paused) video.pause();
    }, { threshold: 0.15 }).observe(video.closest('.home-hero') || video);
  };
  btn.addEventListener('click', () => {
    wanted = !wanted;
    if (wanted) { play(); watch(); } else { video.pause(); show(false); }
  });
  const c = navigator.connection;
  const slow = c && (c.saveData || /(^|-)(2g|3g)$/.test(c.effectiveType || ''));
  const phone = window.matchMedia('(max-width: 639px)').matches;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || slow || phone) { wanted = false; show(false); return; }
  show(true);
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 200));
  const start = () => idle(() => { if (wanted) attach(); watch(); }, { timeout: 2000 });
  if (document.readyState === 'complete') start();
  else addEventListener('load', start, { once: true });
})();

// ------------------------------------------------------------------ the home page's horizontal gallery ribbon
// Keep native scrolling on touch screens. A second writer to scrollLeft fights
// Safari's momentum and can jump to the duplicate track during elastic overscroll.
(() => {
  const strip = document.querySelector('[data-made-strip]');
  const track = strip?.querySelector('.made-strip__track');
  const desktop = matchMedia('(min-width: 640px) and (hover: hover) and (pointer: fine)');
  if (!strip || !track || track.children.length < 2 || !desktop.matches) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const controls = document.querySelector('[data-made-controls]');
  const pauseBtn = document.querySelector('[data-made-strip-pause]');
  const prevBtn = document.querySelector('[data-made-prev]');
  const nextBtn = document.querySelector('[data-made-next]');
  if (controls) controls.hidden = false;

  // duplicate the figures once (hidden from screen readers/tab) so the ribbon loops seamlessly
  const originals = [...track.children];
  const clones = originals.map((li) => {
    const c = li.cloneNode(true);
    c.setAttribute('aria-hidden', 'true');
    // The loop wraps before most duplicates enter the viewport. Let each one
    // reuse the cached image as soon as the original has finished loading.
    const original = li.querySelector('img');
    const ready = () => { c.querySelector('img').loading = 'eager'; };
    if (original.complete) ready();
    else original.addEventListener('load', ready, { once: true });
    c.querySelectorAll('a').forEach((a) => { a.tabIndex = -1; });
    return c;
  });
  track.append(...clones);

  let loopWidth = 0;
  const measure = () => {
    settle();
    loopWidth = clones[0].offsetLeft - originals[0].offsetLeft;
    sync();
  };
  const wrap = () => {
    if (!desktop.matches || !loopWidth) return;
    if (strip.scrollLeft >= loopWidth) strip.scrollLeft -= loopWidth;
    else if (strip.scrollLeft < 0) strip.scrollLeft += loopWidth;
  };

  let drifting = !still.matches, held = false, near = false, dragging = false, stepping = false;
  let stepTimer = 0, coasting = 0;
  // While it drifts, a transform on the track carries the position: it runs off the main thread and in steps
  // finer than a pixel. While a reader has it, scrollLeft does. settle() hands the one over to the other.
  const SPEED = 0.032; // px per ms
  let drift = null;
  const settle = () => {
    if (!drift) return;
    const moved = (drift.currentTime * SPEED) % loopWidth;
    drift.cancel(); drift = null;
    strip.scrollLeft += moved;
    wrap();
  };
  const sync = () => {
    const run = loopWidth > 0 && near && !document.hidden && drifting && !held && !dragging && !stepping;
    if (!run) { settle(); return; }
    if (drift) return;
    cancelAnimationFrame(coasting);
    drift = track.animate([{ transform: 'none' }, { transform: `translateX(${-loopWidth}px)` }], { duration: loopWidth / SPEED, iterations: Infinity });
    drift.currentTime = strip.scrollLeft / SPEED;
    strip.scrollLeft = 0;
  };
  const setDrifting = (on) => {
    drifting = on;
    if (pauseBtn) showPlayState(pauseBtn, on, 'the gallery');
  };
  if (pauseBtn) {
    pauseBtn.hidden = still.matches;
    showPlayState(pauseBtn, drifting, 'the gallery');
    pauseBtn.addEventListener('click', () => { setDrifting(!drifting); sync(); });
  }

  desktop.addEventListener('change', () => {
    if (!desktop.matches) setDrifting(false);
    if (controls) controls.hidden = !desktop.matches;
    settle();
    clones.forEach(li => { li.hidden = !desktop.matches; });
    measure();
  });
  measure();
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(track);
  else addEventListener('resize', measure);

  const hold = () => { held = strip.matches(':hover, :focus-within'); sync(); };
  ['pointerenter', 'pointerleave', 'focusin', 'focusout'].forEach((ev) => strip.addEventListener(ev, () => requestAnimationFrame(hold)));
  strip.addEventListener('scroll', wrap, { passive: true });
  strip.addEventListener('wheel', () => {
    cancelAnimationFrame(coasting);
    clearTimeout(stepTimer);
    stepping = true;
    stepTimer = setTimeout(() => { stepping = false; sync(); }, 900);
  }, { passive: true });

  const stepBy = (dir) => {
    cancelAnimationFrame(coasting);
    clearTimeout(stepTimer);
    stepping = true;
    settle();
    const w = loopWidth;
    const delta = Math.round(Math.min(540, strip.clientWidth * 0.55)) * dir;
    if (dir < 0 && w && strip.scrollLeft + delta < 0) strip.scrollLeft += w;
    strip.scrollBy({ left: delta, behavior: still.matches ? 'auto' : 'smooth' });
    stepTimer = setTimeout(() => { stepping = false; wrap(); sync(); }, 650);
  };
  prevBtn?.addEventListener('click', () => stepBy(-1));
  nextBtn?.addEventListener('click', () => stepBy(1));

  // a mouse drags it one to one; let go in motion, it runs on at that speed and slows down
  const coast = (v) => {
    let last = performance.now(), x = strip.scrollLeft;
    const run = (now) => {
      const dt = Math.min(32, now - last);
      last = now;
      x -= v * dt;
      v *= 0.997 ** dt;
      if (loopWidth) x = ((x % loopWidth) + loopWidth) % loopWidth;
      strip.scrollLeft = x;
      if (Math.abs(v) > 0.02) coasting = requestAnimationFrame(run);
    };
    coasting = requestAnimationFrame(run);
  };
  let start = null, dragged = false, path = [];
  strip.addEventListener('pointerdown', (e) => {
    dragged = false;
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    cancelAnimationFrame(coasting);
    settle();
    path = [];
    start = { x: e.clientX, left: strip.scrollLeft, id: e.pointerId };
  });
  strip.addEventListener('pointermove', (e) => {
    if (!start || e.pointerId !== start.id) return;
    if (!e.buttons) { start = null; dragging = false; strip.classList.remove('is-dragging'); sync(); return; }
    const dx = e.clientX - start.x;
    path = [...path.filter(([t]) => e.timeStamp - t < 80), [e.timeStamp, e.clientX]];
    if (!dragged) {
      if (Math.abs(dx) < 6) return;
      dragged = true; dragging = true; setDrifting(false);
      strip.classList.add('is-dragging');
      strip.setPointerCapture(e.pointerId);
    }
    const w = loopWidth;
    let target = start.left - dx;
    if (w) {
      if (target < 0) { target += w; start.left += w; }
      else if (target >= w) { target -= w; start.left -= w; }
    }
    strip.scrollLeft = target;
  });
  const endDrag = (e) => {
    if (!start || e.pointerId !== start.id) return;
    start = null;
    if (!dragging) return;
    dragging = false;
    strip.classList.remove('is-dragging');
    const [first, last] = [path[0], path.at(-1)];
    if (!still.matches && path.length > 1 && e.timeStamp - last[0] < 60) coast((last[1] - first[1]) / Math.max(1, last[0] - first[0]));
    sync();
  };
  strip.addEventListener('pointerup', endDrag);
  strip.addEventListener('pointercancel', endDrag);
  strip.addEventListener('lostpointercapture', endDrag);
  strip.addEventListener('click', (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; } }, true);
  strip.addEventListener('dragstart', (e) => e.preventDefault());

  still.addEventListener('change', () => {
    if (still.matches) setDrifting(false);
    if (pauseBtn) pauseBtn.hidden = still.matches;
    sync();
  });
  document.addEventListener('visibilitychange', sync);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((es) => { near = es.some((e) => e.isIntersecting); sync(); }, { rootMargin: '200px 0px' }).observe(strip);
  } else { near = true; sync(); }
})();

// Readers choose when to advance. No timer changes a quotation while it is being read.
(() => {
  const root = document.querySelector('[data-voice-rotator]');
  const controls = root?.querySelector('[data-voice-controls]');
  if (!controls) return;
  const stage = root.querySelector('.voice__stage');
  const buttons = [...controls.querySelectorAll('button')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const stride = () => (stage.scrollWidth - stage.clientWidth) / (buttons.length - 1);
  // Follow the actual position, including interrupted taps, trackpads and touch.
  let current = 0;
  const sync = () => {
    const index = Math.round(stage.scrollLeft / stride());
    if (!buttons[index] || index === current) return;
    buttons[current].removeAttribute('aria-current');
    buttons[index].setAttribute('aria-current', 'true');
    current = index;
  };
  stage.addEventListener('scroll', sync, { passive: true });
  controls.addEventListener('click', event => {
    const index = buttons.indexOf(event.target.closest('button'));
    if (index < 0) return;
    stage.scrollTo({ left: index * stride(), behavior: event.detail && !reduced.matches ? 'smooth' : 'instant' });
  });
  controls.hidden = false;
  sync();
})();

// ------------------------------------------------------------------ the home page's globe: its script
(() => {
  const sec = document.getElementById('worldwide');
  const src = sec?.dataset.globeSrc;
  if (!src || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    io.disconnect();
    const s = document.createElement('script');
    s.src = src;
    s.integrity = sec.dataset.globeIntegrity;
    s.onerror = () => sec.classList.add('is-unavailable');
    document.head.append(s);
  }, { rootMargin: '800px 0px' });
  io.observe(sec);
})();
