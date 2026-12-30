// htmx handles navigation and search. Sending a post still goes through a regular form.
const app = document.querySelector('.forum-app');
if (app) {
  const panel = document.getElementById('app-panel');
  const results = document.getElementById('app-results');
  const query = document.getElementById('app-query');
  const status = document.getElementById('app-status');
  const feed = () => document.getElementById('app-feed');
  let timer;
  function notice(message) {
    status.textContent = message;
    status.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => { status.hidden = true; }, 4000);
  }

  // Only ids and activity markers for this tab, isolated by account like drafts.
  const key = 'forum:read-' + app.dataset.viewer;
  let read = {};
  try { read = JSON.parse(sessionStorage.getItem(key)) || {}; } catch { /* private window */ }
  function markActivity() {
    const current = panel.getClientRects().length && feed()?.dataset.topic;
    const newest = Math.max(0, ...Object.keys(read).map(Number));
    // On a phone the list is hidden and may be older than the discussion.
    if (current) read[current] = panel.querySelector('#app-title').dataset.activity;
    for (const row of results.querySelectorAll('[data-question]')) {
      const { question, activity } = row.dataset;
      if (current === question) row.setAttribute('aria-current', 'page');
      else row.removeAttribute('aria-current');
      if (!read[question]) read[question] = newest && Number(question) > newest ? 'new' : activity;
      const unread = current !== question && read[question] !== activity;
      row.toggleAttribute('data-unread', unread);
      const marker = row.querySelector('.app-marker');
      marker.querySelector('.sr-only').textContent = (unread ? 'New activity. ' : '') + marker.dataset.state;
    }
    try { sessionStorage.setItem(key, JSON.stringify(read)); } catch { /* private window */ }
  }
  markActivity();
  matchMedia('(max-width: 51.9375em)').addEventListener('change', markActivity);

  // Avoid replacing a selected passage, a focused link or an open moderation menu.
  const busy = node => node.contains(document.activeElement) || node.querySelector('details[open]') ||
    (!getSelection().isCollapsed && getSelection().containsNode(node, true));
  const previous = new WeakMap();
  let beforeUpdate;
  function refresh() {
    if (document.hidden || !window.htmx || document.querySelector('dialog[open]')) return;
    for (const node of [results, feed()]) {
      if (!node?.getClientRects().length || busy(node) || (node === results && (query.value || query === document.activeElement))) continue;
      window.htmx.trigger(node, 'forumRefresh');
    }
  }
  setInterval(refresh, 20000);
  document.addEventListener('visibilitychange', refresh);
  app.addEventListener('htmx:beforeSwap', event => {
    const { target, xhr, requestConfig } = event.detail;
    if (xhr.status === 409 || (xhr.status === 200 && xhr.getResponseHeader('X-Forum-Viewer') !== app.dataset.viewer)) {
      event.preventDefault();
      location.replace(location.href);
      return;
    }
    if (xhr.status === 404 && target.id === 'app-feed') {
      location.replace(panel.querySelector('.app-back').href);
      return;
    }
    if (xhr.status !== 200) return;
    const background = requestConfig.triggeringEvent?.type === 'forumRefresh';
    if (background && (busy(target) || (target === results && query.value) || previous.get(target) === xhr.responseText)) {
      event.preventDefault();
      return;
    }
    if (target === feed()) {
      const scroll = target.parentElement;
      beforeUpdate = { count: target.querySelectorAll('article').length,
        atEnd: scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop < 24 };
    }
    previous.set(target, xhr.responseText);
    if (!background && target === results) results.scrollTop = 0;
  });
  app.addEventListener('htmx:afterSwap', ({ detail: { target } }) => {
    if (target === panel) {
      app.setAttribute('data-open', '');
      panel.querySelector('.app-scroll')?.focus({ preventScroll: true });
    }
    if (target === feed()) {
      // A question just approved or closed also needs the right reply and follow controls.
      const canReply = target.querySelector('h1').dataset.canReply === '1';
      if (canReply !== Boolean(panel.querySelector('#answer'))) location.replace(location.href);
      if (target.querySelectorAll('article').length > beforeUpdate.count) {
        if (beforeUpdate.atEnd) target.parentElement.scrollTop = target.parentElement.scrollHeight;
        notice('New reply in this discussion');
      }
    }
    markActivity();
  });
  for (const error of ['responseError', 'sendError', 'timeout']) {
    app.addEventListener('htmx:' + error, () => notice('Couldn’t update the discussion. Try again.'));
  }
  document.addEventListener('click', async event => {
    for (const menu of panel.querySelectorAll('details[open]')) if (!menu.contains(event.target)) menu.open = false;
    if (event.target.closest('[data-copy-link]')) {
      const url = panel.querySelector('[data-original]').href;
      try {
        await navigator.clipboard.writeText(url);
        notice('Discussion link copied');
      } catch {
        window.prompt('Copy this discussion link', url);
      }
    }
  });
  app.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      const menu = panel.querySelector('details[open]');
      if (menu) { menu.open = false; menu.querySelector('summary').focus(); }
    }
  });
}
