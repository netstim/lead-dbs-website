// What the visitor is working with right now. `by-key` on <html> follows the last input, so what a key opens
// or closes does so without motion (base.css, dialogs).
const root = document.documentElement;
addEventListener('keydown', () => root.classList.add('by-key'), true);
addEventListener('pointerdown', () => root.classList.remove('by-key'), true);
// iOS Safari shows :active only on a page that listens for touches.
addEventListener('touchstart', () => {}, { passive: true });
