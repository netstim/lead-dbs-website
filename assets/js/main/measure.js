// Counts visits, only when params.analytics in hugo.toml names a service (data/analytics.yaml, docs/website-analytics.md) and only on
// the live site. No cookie, no storage, no script of the service: this sends a page's address, the site a visitor came from, and
// three things people do there: a download, a search without results, a way to ask. Whoever asks not to be tracked (Do Not Track,
// Global Privacy Control) is not counted. If the service does not answer, nothing on the page notices.
const set = document.documentElement.dataset;

if (set.measure && set.measureHost === location.host && navigator.doNotTrack !== '1' && !navigator.globalPrivacyControl) {
  const page = location.origin + location.pathname;   // never what stands behind it: a search or a link may carry words of the visitor
  const from = document.referrer && new URL(document.referrer).host !== location.host ? new URL(document.referrer).origin + '/' : '';
  const send = (name, about) => {
    const body = set.measureApi === 'umami'
      ? { type: 'event', payload: { website: set.measureSite, hostname: location.hostname, url: location.pathname, referrer: from, title: document.title, language: navigator.language, screen: `${screen.width}x${screen.height}`, ...(name && { name, data: about }) } }
      : { domain: set.measureSite, name: name || 'pageview', url: page, referrer: from || null, ...(about && { props: about }) };
    // Plausible reads plain text too, which a browser sends without asking first
    fetch(set.measure, { method: 'POST', keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'Content-Type': set.measureApi === 'umami' ? 'application/json' : 'text/plain' }, body: JSON.stringify(body) }).catch(() => {});
  };
  send();

  addEventListener('click', (event) => {
    const link = event.target.closest?.('a[href]');
    if (!link) return;
    if (link.matches('[data-dl-zip]') || link.querySelector('.dl-icon')) send('Download', { what: (link.getAttribute('aria-label') || link.textContent).trim().replace(/\s+/g, ' ').slice(0, 80) });
    else if (link.closest('[data-ask]')) send('Ask', { where: link.host });
  }, true);

  // search.js says so once somebody has stopped typing; at most 40 characters, nothing that looks like an address or a long number
  let last = '';
  document.addEventListener('search:none', ({ detail }) => {
    const words = detail.trim().toLowerCase().slice(0, 40);
    if (words.length < 3 || words === last || /@|\d{5}/.test(words)) return;
    last = words;
    send('Search without result', { words });
  });
}
