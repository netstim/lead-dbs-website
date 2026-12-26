// The gallery (layouts/gallery/list.html): the pills show one section (a kind of picture) or all; a click on a
// picture opens the lightbox with the picture larger and its words (its .g-item__info), arrows and the
// arrow keys step through the pictures shown; #fig-… or #covers in the address opens or filters at once.
import { closeOnBackdrop } from '../lib/backdrop.js';
import { enlarge } from '../lib/enlarge.js';
import { pace } from '../lib/pace.js';

(() => {
  const walls = document.querySelectorAll('[data-gallery]');
  const box = document.querySelector('.g-box');
  if (!walls.length) return;
  const items = [...document.querySelectorAll('[data-gallery] .g-item')];
  const secs = document.querySelectorAll('.g-sec');
  const pills = document.querySelector('.g-pills');
  const show = (kind) => {
    pills?.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.show === kind)));
    items.forEach((it) => { it.hidden = kind !== 'all' && it.dataset.kind !== kind; });
    secs.forEach((sec) => { sec.hidden = kind !== 'all' && sec.dataset.kind !== kind; });
  };
  if (pills) { pills.hidden = false; pills.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) show(b.dataset.show); }); }
  if (!box || !box.showModal) return;
  const img = box.querySelector('.g-box__img'), info = box.querySelector('.g-box__info');
  let cur = -1, trigger;
  const visible = () => items.filter((it) => !it.hidden);
  const open = (it) => {
    const a = it.querySelector('.g-item__img');
    const thumb = a.querySelector('img');
    // the big picture takes the thumbnail's shape at once, so the box doesn't grow when it arrives
    const w = thumb.naturalWidth || thumb.width, h = thumb.naturalHeight || thumb.height;
    if (w && h) img.style.setProperty('--ratio', w / h); else img.style.removeProperty('--ratio');
    enlarge(img, thumb, a.href);
    img.classList.toggle('is-light', a.classList.contains('g-item__img--light'));   // a figure drawn on white
    info.innerHTML = it.querySelector('.g-item__info').innerHTML;
    const shown = visible();
    cur = shown.indexOf(it);
    if (!box.open) { trigger = a; box.tabIndex = -1; box.showModal(); box.focus({ preventScroll: true }); }
    // the neighbours load now, so a swipe lands on a picture
    for (const d of [1, -1]) new Image().src = shown.at((cur + d) % shown.length).querySelector('.g-item__img').href;
  };
  // Safari doesn't focus a clicked link, so the browser can't return to it by itself
  box.addEventListener('close', () => trigger?.focus({ preventScroll: true }));
  const step = (d) => { const v = visible(); if (v.length) open(v[(cur + d + v.length) % v.length]); };
  items.forEach((it) => it.querySelector('.g-item__img').addEventListener('click', (e) => { e.preventDefault(); open(it); }));
  box.querySelector('.g-box__nav--prev').addEventListener('click', () => step(-1));
  box.querySelector('.g-box__nav--next').addEventListener('click', () => step(1));
  // A finger drags the picture sideways one to one. A flick, or a drag past a third of its width, throws it on
  // at the finger's speed and brings the next one in behind it; anything less springs back. Zoom and vertical
  // scrolling stay the browser's (touch-action, gallery.css).
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const stage = box.querySelector('.g-box__stage');   // takes the finger even while a picture is on its way in
  let drag = null;
  const place = (x) => { img.style.translate = x ? `${x}px` : ''; };
  const glide = (from, to, ms) => img.animate([{ translate: `${from}px` }, { translate: `${to}px` }],
    { duration: still.matches ? 0 : ms, easing: 'cubic-bezier(.23, 1, .32, 1)' }).finished.catch(() => {});
  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || e.pointerType === 'mouse' || !e.isPrimary || drag || window.visualViewport?.scale > 1.01) return;
    let x = parseFloat(getComputedStyle(img).translate) || 0;   // caught mid-flight, it stays where it is
    if (Math.abs(x) > img.offsetWidth * 0.9) x = 0;
    img.getAnimations().forEach((a) => a.cancel());
    place(x);
    drag = { id: e.pointerId, x: e.clientX - x, y: e.clientY, on: x !== 0, pace: pace() };
    drag.pace.move(e);
  });
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerId !== drag?.id) return;
    drag.pace.move(e);
    const dx = e.clientX - drag.x;
    if (!drag.on) {
      if (Math.abs(dx) < 8) return;
      drag.on = true; drag.x += 8 * Math.sign(dx);   // the threshold isn't made up in a jump
      stage.setPointerCapture(e.pointerId);
    }
    place(e.clientX - drag.x);
  });
  const release = async (e) => {
    if (e.pointerId !== drag?.id) return;
    const dx = drag.on ? e.clientX - drag.x : 0, [v] = drag.pace.end(e);
    const width = img.offsetWidth + 24, side = Math.sign(dx);
    const go = e.type === 'pointerup' && dx && (Math.abs(dx) > width / 3 || v * side > 0.11);
    drag = null;
    if (!go) { place(0); if (dx) glide(dx, 0, 220); return; }
    place(side * width);
    const left = await glide(dx, side * width, Math.max(90, Math.min(200, (width - Math.abs(dx)) / Math.max(Math.abs(v), 0.1))));
    if (left === undefined && drag) return;   // caught on its way out: the finger has it again
    step(-side);
    await Promise.race([img.decode().catch(() => {}), new Promise((r) => setTimeout(r, 400))]);
    if (drag) return;
    place(0);
    glide(-side * width, 0, 260);
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  box.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });
  box.addEventListener('click', closeOnBackdrop(box));
  const hash = () => {
    if (location.hash === '#covers') show('cover');
    else if (location.hash === '#renders') show('render');
    const it = location.hash.startsWith('#fig-') && document.getElementById(location.hash.slice(1));
    if (it) open(it);
  };
  hash(); addEventListener('hashchange', hash);
})();
