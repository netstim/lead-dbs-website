// ------------------------------------------------------------------ dark and light
// The site is dark. In the manual, where people read for long, the header's button turns it light and back and keeps the choice
// (localStorage "theme"); head.html sets html[data-theme] from it before the first paint, on the manual's pages alone. It changes at once: a fade with a view transition would
// swallow the clicks made meanwhile.
(() => {
  const root = document.documentElement;
  const buttons = document.querySelectorAll('[data-theme-toggle]');
  // the buttons' names, and the browser's own bars in the ground of the page (theme-color)
  const show = () => {
    const words = root.dataset.theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode';
    buttons.forEach((b) => { b.setAttribute('aria-label', words); b.title = words; });
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.body).backgroundColor;
  };
  buttons.forEach((b) => {
    b.addEventListener('click', () => {
      root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
      try { localStorage.setItem('theme', root.dataset.theme); } catch (e) { /* private mode: the choice lasts this page */ }
      show();
    });
    b.hidden = false;
  });
  show();
})();
