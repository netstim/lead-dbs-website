// News (layouts/news/list.html): with a fine pointer, the picture of the post under the pointer floats beside
// it, as on netstim.org. Only its transform and opacity change; touch, keyboard and reduced motion never see it.
const preview = document.querySelector('[data-news-preview]');
const fine = matchMedia('(hover: hover) and (pointer: fine)');
const still = matchMedia('(prefers-reduced-motion: reduce)');
if (preview) {
  let frame = 0, last = 0, x = 0, y = 0, toX = 0, toY = 0;
  // where it belongs: beside the pointer, inside the window, growing out of the side nearest the pointer
  const aim = (event) => {
    const w = preview.offsetWidth || 240, h = preview.offsetHeight || 180;
    const flip = event.clientX + 28 + w > innerWidth - 12;
    toX = flip ? event.clientX - 28 - w : event.clientX + 28;
    toY = Math.min(Math.max(12, event.clientY - h / 2), innerHeight - h - 12);
    preview.style.transformOrigin = flip ? '100% 50%' : '0 50%';
  };
  const follow = (now) => {
    const ease = 1 - Math.exp(-Math.min(48, now - last) / 60);
    last = now;
    x += (toX - x) * ease; y += (toY - y) * ease;
    preview.style.transform = `translate(${x}px, ${y}px)`;
    frame = Math.hypot(toX - x, toY - y) > 0.3 ? requestAnimationFrame(follow) : 0;
  };
  const go = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(follow); } };
  for (const row of document.querySelectorAll('.news-row[data-preview]')) {
    row.addEventListener('pointerenter', event => {
      if (!fine.matches || still.matches) return;
      if (preview.getAttribute('src') !== row.dataset.preview) preview.src = row.dataset.preview;
      const arriving = preview.hidden || getComputedStyle(preview).opacity === '0';
      preview.hidden = false;
      aim(event);
      if (arriving) { x = toX; y = toY; }
      go();
      requestAnimationFrame(() => preview.classList.add('is-on'));
    });
    row.addEventListener('pointerleave', () => preview.classList.remove('is-on'));
  }
  document.addEventListener('pointermove', event => {
    if (preview.classList.contains('is-on')) { aim(event); go(); }
  });
}
