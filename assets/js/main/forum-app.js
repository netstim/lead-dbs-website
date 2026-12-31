import { wireDialog } from '../lib/dialog.js';

const app = document.querySelector('.forum-app');
const panel = document.getElementById('app-panel');
const results = document.getElementById('app-results');
const query = document.getElementById('app-query');
const feed = () => document.getElementById('app-feed');

if (app) {
  const sidebar = document.getElementById('app-sidebar');
  const menu = app.querySelector('[href="#app-sidebar"]');
  const search = app.querySelector('[data-search-discussions]');
  const mobile = matchMedia('(max-width: 39em)');
  function toggleNav(open) {
    app.toggleAttribute('data-menu', open);
    menu?.setAttribute('aria-expanded', String(open));
    for (const section of app.querySelectorAll('section')) section.inert = open;
    if (open) search.focus();
    else menu?.focus({ preventScroll: true });
  }
  mobile.addEventListener('change', () => { if (app.hasAttribute('data-menu')) toggleNav(false); });
  function focusSearch() {
    if (!query || app.hasAttribute('data-open')) {
      location.assign(search.href);
      return;
    }
    if (app.hasAttribute('data-menu')) toggleNav(false);
    query.form.hidden = false;
    query.focus();
    query.select();
  }

  let preview, showPreview;
  app.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a');
    if (!link) return;
    if (link === menu || link.hash === '#app-home') {
      event.preventDefault();
      toggleNav(link === menu);
    } else if (link === search && query && !app.hasAttribute('data-open')) {
      event.preventDefault();
      focusSearch();
    } else if (link.closest('.app-pictures')) {
      event.preventDefault();
      if (!preview) {
        preview = document.createElement('dialog');
        preview.className = 'app-lightbox';
        preview.setAttribute('aria-label', 'Lead-DBS example');
        preview.innerHTML = '<img alt=""><button type="button" class="icon-button" aria-label="Close image">×</button>';
        preview.querySelector('button').addEventListener('click', () => preview.close());
        document.body.append(preview);
        showPreview = wireDialog(preview, []);
      }
      const image = preview.querySelector('img');
      image.src = link.href;
      image.alt = link.querySelector('img').alt;
      showPreview(link);
    }
  });

  // Search discussions in the app, even when the website also supports slash.
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.altKey ||
        document.querySelector('dialog[open]')) return;
    if (event.key === 'Escape' && app.hasAttribute('data-menu')) {
      toggleNav(false);
    } else if (event.key === '/' && !event.target.closest('input, textarea, select, [contenteditable]')) {
      event.preventDefault();
      event.stopPropagation();
      focusSearch();
    }
  }, true);
}

if (panel) {
  const status = document.getElementById('app-status');
  let timer;
  function notice(message) {
    status.textContent = message;
    status.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => { status.hidden = true; }, 4000);
  }

  // Guests have no server-side read history. Signed-in markers arrive with every list.
  document.addEventListener('forum:read', ({ detail }) => {
    results?.querySelector('[data-question="' + detail.topic + '"]')?.removeAttribute('data-unread');
    app.querySelector('a[data-view="following"]').toggleAttribute('data-unread', detail.following);
  });
  const key = 'forum:read-' + app.dataset.viewer;
  let read = {};
  try { read = JSON.parse(sessionStorage.getItem(key)) || {}; } catch { /* private window */ }
  function markActivity() {
    if (app.dataset.viewer !== '0') return;
    const current = app.hasAttribute('data-open') && feed()?.dataset.topic;
    const newest = Math.max(0, ...Object.keys(read).map(Number));
    if (current) read[current] = panel.querySelector('#app-title').dataset.activity;
    let following = false;
    for (const row of results?.querySelectorAll('[data-activity]') || []) {
      const { question, activity } = row.dataset;
      if (!read[question]) read[question] = newest && Number(question) > newest ? 'new' : activity;
      const unread = current !== question && read[question] !== activity;
      row.toggleAttribute('data-unread', unread);
      if (unread && row.hasAttribute('data-following')) following = true;
    }
    app.querySelector('a[data-view="following"]').toggleAttribute('data-unread', following);
    try { sessionStorage.setItem(key, JSON.stringify(read)); } catch { /* private window */ }
  }
  markActivity();

  // The list is still mounted behind the discussion. Mark its history
  // entry just before htmx pushes the topic. No query or page HTML goes in history.
  let listTop = null;
  document.addEventListener('htmx:beforeHistoryUpdate', ({ detail }) => {
    if (detail.target !== panel) return;
    listTop = results.scrollTop;
    history.replaceState({ forumList: true }, '');
  });
  addEventListener('popstate', event => {
    if (!event.state?.forumList) return;
    if (listTop === null) { location.reload(); return; }
    app.removeAttribute('data-open');
    results.scrollTop = listTop;
    listTop = null;
    const row = results.querySelector('[data-question="' + feed()?.dataset.topic + '"]');
    (row?.querySelector('.app-link') || query)?.focus({ preventScroll: true });
    panel.replaceChildren();
    markActivity();
  });

  // htmx reads the request paths at initialization. Use the current filter for
  // subsequent POST searches and for the GET poll after a search is cleared.
  let refreshPath = results?.getAttribute('hx-get');
  app.addEventListener('htmx:configRequest', ({ detail }) => {
    if (detail.elt === query?.form) detail.path = query.form.action;
    if (detail.elt === results) detail.path = refreshPath;
  });
  app.addEventListener('click', event => {
    if (!window.htmx || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const tab = event.target.closest('.forum-tabs a, .app-clear');
    if (tab) app.querySelector('.app-filter').open = false;
    if (tab && query.value) {
      event.preventDefault();
      query.form.action = tab.href;
      query.form.requestSubmit();
    }
    if (listTop !== null && event.target.closest('.app-back')) {
      event.preventDefault();
      history.back();
    }
    // Jumping to a solution must not add another step between the topic and list.
    const post = event.target.closest('a[href^="#p"]');
    if (listTop !== null && post && document.getElementById(post.hash.slice(1))) {
      event.preventDefault();
      history.replaceState(history.state, '', post.hash);
      document.getElementById(post.hash.slice(1)).scrollIntoView();
    }
  });

  // Avoid replacing a selected passage, a focused link or an open moderation menu.
  const busy = node => node.contains(document.activeElement) || node.querySelector('details[open]') ||
    (!getSelection().isCollapsed && getSelection().containsNode(node, true));
  const previous = new WeakMap();
  let beforeUpdate;
  function refresh() {
    if (document.hidden || !window.htmx || document.querySelector('dialog[open]')) return;
    for (const node of [results, feed()]) {
      if (!node?.getClientRects().length || busy(node) || (node === results && (query?.value || query === document.activeElement))) continue;
      window.htmx.trigger(node, 'forumRefresh');
    }
  }
  setInterval(refresh, 20000);
  document.addEventListener('visibilitychange', refresh);
  app.addEventListener('htmx:beforeSwap', event => {
    const { target, xhr, requestConfig } = event.detail;
    if (xhr.status === 403 || xhr.status === 409 || (xhr.status === 200 && xhr.getResponseHeader('X-Forum-Viewer') !== app.dataset.viewer)) {
      event.preventDefault();
      location.replace(location.href);
      return;
    }
    if (xhr.status === 404 && target.id === 'app-feed') {
      location.replace(panel.querySelector('.app-back').href);
      return;
    }
    if (xhr.status !== 200) return;
    // A report elsewhere can change the queue count without changing this discussion.
    const waiting = app.querySelector('.app-waiting');
    const total = xhr.getResponseHeader('X-Forum-Waiting');
    if (waiting && total !== null) waiting.textContent = total;
    const following = xhr.getResponseHeader('X-Forum-Following');
    if (following !== null) app.querySelector('a[data-view="following"]').toggleAttribute('data-unread', following === '1');
    const updates = app.querySelector('.app-updates');
    const count = xhr.getResponseHeader('X-Forum-Updates');
    if (updates && count !== null) updates.textContent = count === '0' ? '' : count;
    const background = requestConfig.triggeringEvent?.type === 'forumRefresh';
    if (background && (busy(target) || (target === results && query?.value) || previous.get(target) === xhr.responseText)) {
      event.preventDefault();
      return;
    }
    if (target === feed()) {
      const scroll = target.parentElement;
      beforeUpdate = { count: target.querySelectorAll('article').length,
        atEnd: scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop < 24 };
    }
    previous.set(target, xhr.responseText);
    if (!background && target === results && query) {
      results.scrollTop = 0;
      const filter = new URL(requestConfig.path, location.href);
      for (const tab of app.querySelectorAll('.forum-tabs a')) {
        if (tab.href === filter.href) tab.setAttribute('aria-current', 'page');
        else tab.removeAttribute('aria-current');
      }
      query.form.querySelector('a').href = filter.href;
      if (location.search !== filter.search) history.replaceState(history.state, '', location.pathname + filter.search + location.hash);
      filter.searchParams.set('refresh', '1');
      refreshPath = filter.href;
    }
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
    for (const menu of app.querySelectorAll('details[open]')) if (!menu.contains(event.target)) menu.open = false;
    if (event.target.closest('[data-copy-link]')) {
      event.target.closest('details').open = false;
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
      const menu = app.querySelector('details[open]');
      if (menu) { menu.open = false; menu.querySelector('summary').focus(); }
      else if (event.target === query && !query.value) { query.form.hidden = true; app.querySelector('[data-search-discussions]').focus(); }
      else if (listTop !== null && !event.target.closest('textarea,input,select')) history.back();
    }
  });
}
