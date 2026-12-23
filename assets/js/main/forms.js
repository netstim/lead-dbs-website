// A live form (layouts/_partials/form.html, data-form-live) is sent in the background to server/forms/send.php,
// so the visitor stays on the page: the button says it is sending, then the status line says what happened. On
// success the form is emptied; on failure what was typed stays, and the form's offline line (the email way)
// follows the message. The browser's own checks of required fields and email addresses run first. Without
// script the form is posted normally and send.php answers with a page of its own.
// The newsletter form has data-form-send (data/newsletter.yaml): its service answers with a piece of HTML,
// the confirmation text written in that service, of which only the text is shown.
const NEWSLETTER_BACK = {
  confirmed: 'Your subscription is confirmed. Thank you.',
  confirmation: 'Almost done: open the confirmation email we sent you and click its link. It may be in your spam folder.',
};
const NEWSLETTER_FAILED = 'Sign-up didn’t work. Check your email address and try again.';
const plainText = (html) => new DOMParser().parseFromString(html, 'text/html').body.textContent.replace(/\s+/g, ' ').trim();

// a sentence is an answer; a redirect or a whole page (a login page, an error page) is not
const newsletterAnswer = async (response) => {
  const text = response.ok && !response.redirected ? plainText(await response.text()) : '';
  return text && text.length <= 400 ? { ok: true, message: text } : { ok: false, message: NEWSLETTER_FAILED };
};

// back from the confirmation email (or from a sign-up without script): say so, and take the subscriber's key
// out of the address
const back = document.querySelector('[data-newsletter-back]');
const backText = back && NEWSLETTER_BACK[new URLSearchParams(location.search).get('nm')];
if (backText) {
  back.textContent = backText;
  back.hidden = false;
  history.replaceState(null, '', location.pathname + location.hash);
}

document.querySelectorAll('form[data-form-live]').forEach((form) => {
  const status = form.querySelector('.form-status');
  const button = form.querySelector('button[type="submit"]');
  const fallback = form.querySelector('.form-fallback');
  const label = button.textContent;
  let busy = false;
  const say = (text, state) => {
    status.textContent = text;
    status.dataset.state = state;
    if (state === 'error' && fallback) status.append(' ', fallback.content.cloneNode(true));
  };
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    button.disabled = true;
    button.style.minWidth = `${button.offsetWidth}px`; // "Sending…" is shorter: the button keeps its width
    button.textContent = 'Sending…';
    say('', 'busy');
    try {
      // a server that never answers must not leave the button on "Sending…": give up after 30 seconds
      const response = await fetch(form.dataset.formSend || form.action, {
        method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' }, credentials: 'same-origin',
        signal: AbortSignal.timeout(30000),
      });
      const data = form.dataset.formSend
        ? await newsletterAnswer(response)
        : await response.json().catch(() => ({}));
      if (response.ok && data.ok) {
        form.reset();
        say(data.message || 'Message sent.', 'sent');
      } else {
        say(data.message || 'Check the required fields and email address, then send again.', 'error');
        // send.php names the field it refused (data.field); take the visitor straight to it
        const field = data.field && form.elements.namedItem(data.field);
        if (field && typeof field.focus === 'function') field.focus();
      }
    } catch {
      // no answer, or no answer in time: the message may or may not have arrived
      say(form.dataset.formSend
        ? 'We couldn’t confirm your sign-up. Check your inbox, then try again.'
        : 'We couldn’t confirm whether your message was sent. You can contact us by email.', 'error');
    } finally {
      busy = false;
      button.disabled = false;
      button.textContent = label;
    }
  });
});
