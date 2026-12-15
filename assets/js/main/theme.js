// ------------------------------------------------------------------ light and dark
// head.html sets html[data-theme] before the first paint: the reader's choice (localStorage "theme"),
// else the system's. The header's button flips it and keeps the choice; without a choice the page
// follows the system when that changes.
(() => {
  const root = document.documentElement;
  const buttons = document.querySelectorAll('[data-theme-toggle]');
  const label = () => {
    const words = root.dataset.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
    buttons.forEach((b) => { b.setAttribute('aria-label', words); b.title = words; });
  };
  // the browser's chrome (theme-color, head.html) takes the ground of the theme in use
  const chrome = () => document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    m.content = document.querySelector('.nav.is-dark') && !document.querySelector('.phone-menu[open]') ? '#000000' : root.dataset.theme === 'dark' ? '#161819' : '#ffffff';
  });
  // the header's colour fade (for dark grounds) is skipped so the bar turns with the page
  const set = (t) => {
    root.classList.add('theme-snap');
    root.dataset.theme = t; label(); chrome();
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-snap')));
  };
  buttons.forEach((b) => {
    b.addEventListener('click', () => {
      const t = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('theme', t); } catch (e) { /* private mode: the choice lasts this page */ }
      set(t);
    });
    b.hidden = false;
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    let saved = null;
    try { saved = localStorage.getItem('theme'); } catch (e) { /* none */ }
    if (!saved) set(e.matches ? 'dark' : 'light');
  });
  const nav = document.querySelector('.nav');
  if (nav) new MutationObserver(chrome).observe(nav, { attributes: true, attributeFilter: ['class'] });
  const phone = document.querySelector('.phone-menu');
  if (phone) new MutationObserver(chrome).observe(phone, { attributes: true, attributeFilter: ['open'] });
  label();
  chrome();
})();
