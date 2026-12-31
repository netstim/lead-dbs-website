// Installation is optional. The forum still needs a connection, and never saves private pages for offline use.
import { wireDialog } from '../lib/dialog.js';

function instructions() {
  if (!window.isSecureContext) return 'Open the forum over HTTPS to install it.';
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) {
    return 'In Safari, tap Share, then Add to Home Screen. Turn on Open as Web App if shown, then tap Add.';
  }
  if (/Android/.test(ua)) return 'In Chrome, open the menu and choose Install or Add to Home screen. Confirm the installation.';
  const chrome = 'In Chrome, open the menu, choose Cast, save, and share, then Install page as app.';
  return /Macintosh/.test(ua) ? 'In Safari, choose File, then Add to Dock. ' + chrome : chrome;
}

function installationHelp() {
  const dialog = document.createElement('dialog');
  dialog.className = 'forum-install';
  dialog.setAttribute('aria-labelledby', 'forum-install-title');
  dialog.setAttribute('aria-describedby', 'forum-install-steps');
  dialog.innerHTML = '<h2 id="forum-install-title">Install Lead-DBS Forum</h2><p id="forum-install-steps"></p><button type="button" class="btn btn--primary" data-focus-start>Close</button>';
  dialog.querySelector('p').textContent = instructions();
  dialog.querySelector('button').addEventListener('click', () => dialog.close());
  document.body.append(dialog);
  return wireDialog(dialog, []);
}

const selector = '[data-forum-install]';
if (document.querySelector(selector)) {
  const standalone = matchMedia('(display-mode: standalone)');
  let installed = false, pending, help;
  const update = () => {
    for (const button of document.querySelectorAll(selector)) {
      button.hidden = installed || standalone.matches || navigator.standalone === true;
    }
  };
  update();
  standalone.addEventListener('change', update);
  document.addEventListener('htmx:afterSwap', update);
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    pending = event;
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    pending = null;
    update();
  });
  document.addEventListener('click', async event => {
    const button = event.target.closest(selector);
    if (!button) return;
    if (pending) {
      const request = pending;
      pending = null; // A prompt can be used only once, including when dismissed.
      try {
        await request.prompt();
        return;
      } catch { /* The browser may have withdrawn its offer. */ }
    }
    help ??= installationHelp();
    help(button);
  });
}
