// Match the subset of Markdown rendered by server/forum/Text.php.
function formatReply(field, format) {
  const { value, selectionStart: start, selectionEnd: end, maxLength } = field;
  const text = value.slice(start, end);
  let replacement, caret, length = 0;
  if (format === 'link') {
    const url = 'https://';
    const label = text.replace(/\n/g, ' ') || 'link text';
    replacement = '[' + label + '](' + url + ')';
    caret = start + label.length + 3;
    length = url.length;
  } else if (format === 'code' && text.includes('\n')) {
    const before = start && value[start - 1] !== '\n' ? '\n' : '';
    const after = end < value.length && value[end] !== '\n' ? '\n' : '';
    replacement = before + '```\n' + text + (text.endsWith('\n') ? '' : '\n') + '```' + after;
  } else {
    const mark = { bold: '**', italic: '*', code: '`' }[format];
    if (!mark) return;
    // Emphasis is parsed line by line, with spaces outside the markers.
    replacement = text ? text.replace(/\S(?:.*\S)?/g, line => mark + line + mark) : mark + mark;
    if (!text) caret = start + mark.length;
  }
  field.focus();
  if (maxLength >= 0 && value.length - text.length + replacement.length > maxLength) return;
  field.setRangeText(replacement, start, end, 'end');
  if (caret !== undefined) field.setSelectionRange(caret, caret + length);
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

// Delegate to the persistent workspace as switching discussions replaces the form.
const workspace = document.querySelector('.forum-app');
workspace?.addEventListener('click', event => {
  const button = event.target.closest('#answer button[data-format]');
  if (button) formatReply(button.form.querySelector('#body'), button.dataset.format);
});
workspace?.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey ||
      !(event.metaKey || event.ctrlKey) || !event.target.matches('#answer textarea#body')) return;
  const key = event.key.toLowerCase();
  const format = { b: 'bold', i: 'italic', k: 'link' }[key];
  if (!format && key !== 'enter') return;
  event.preventDefault();
  if (event.repeat) return;
  if (format) formatReply(event.target, format);
  else {
    const form = event.target.form;
    form.requestSubmit(form.querySelector('button[type="submit"]'));
  }
});
