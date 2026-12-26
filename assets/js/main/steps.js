// The picture on Methods that builds up with the steps under it (method-scenes.html): scan, electrode, field, fibers, one picture for each
// step from the same camera, the later ones lying over the earlier. The first time it comes into view it builds up once, in under five
// seconds; then it stays whole. The pointer or the keyboard on a step shows the picture as far as that step. Without script, or when
// the visitor asks for less movement, the whole picture stands there from the start.
(() => {
  const stage = document.querySelector('.method__stage[data-steps]');
  if (!stage) return;
  const section = stage.closest('.method'), pictures = [...stage.querySelectorAll('img')], steps = [...section.querySelectorAll('.scene')];
  let timer = 0;
  const show = (step) => {   // step: 1 to the last; 0: the whole picture, no step picked out
    pictures.forEach((img, i) => img.classList.toggle('is-ahead', step > 0 && i >= step));
    steps.forEach((el, i) => el.classList.toggle('is-on', i === step - 1));
    if (step) section.dataset.step = step; else delete section.dataset.step;
  };
  const stop = () => { clearTimeout(timer); timer = 0; };
  steps.forEach((el, i) => {
    el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { stop(); show(i + 1); } });
    el.addEventListener('focusin', () => { if (el.querySelector(':focus-visible')) { stop(); show(i + 1); } });
    el.addEventListener('focusout', () => { if (!timer) show(0); });
  });
  section.querySelector('.scenes').addEventListener('pointerleave', () => { if (!timer) show(0); });
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const run = (step) => { show(step); timer = setTimeout(() => { if (step < pictures.length) run(step + 1); else { stop(); show(0); } }, 1150); };
  const seen = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    seen.disconnect();
    show(1);
    Promise.all(pictures.map((img) => { img.loading = 'eager'; return img.decode().catch(() => {}); })).then(() => { if (section.dataset.step === '1') run(1); });
  }, { threshold: .4 });
  seen.observe(stage);
})();
