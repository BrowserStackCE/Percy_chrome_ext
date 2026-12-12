/**
 * Serializes the live document with form properties mirrored into markup.
 * Keep this function self-contained: Chrome serializes it into the page
 * context, and Playwright passes it to page.evaluate.
 */
export function serializeSnapshotDom() {
  const liveDocument = document;
  const clone = liveDocument.documentElement.cloneNode(true);

  const liveInputs = liveDocument.documentElement.querySelectorAll('input');
  clone.querySelectorAll('input').forEach((el, index) => {
    const live = liveInputs[index];
    if (!live) return;
    const type = (live.getAttribute('type') || 'text').toLowerCase();
    const autocomplete = (live.getAttribute('autocomplete') || '').toLowerCase();
    if (type === 'checkbox' || type === 'radio') {
      if (live.checked) el.setAttribute('checked', '');
      else el.removeAttribute('checked');
    } else if (!['button', 'submit', 'reset', 'file', 'image', 'hidden'].includes(type)) {
      el.setAttribute('value', live.value);
    }
    if (type === 'password' || autocomplete.includes('password') || autocomplete.includes('cc-')) {
      el.removeAttribute('value');
    }
  });

  const liveTextareas = liveDocument.documentElement.querySelectorAll('textarea');
  clone.querySelectorAll('textarea').forEach((el, index) => {
    if (liveTextareas[index]) el.textContent = liveTextareas[index].value;
  });

  const liveOptions = liveDocument.documentElement.querySelectorAll('option');
  clone.querySelectorAll('option').forEach((el, index) => {
    if (!liveOptions[index]) return;
    if (liveOptions[index].selected) el.setAttribute('selected', '');
    else el.removeAttribute('selected');
  });

  const doctype = liveDocument.doctype
    ? new XMLSerializer().serializeToString(liveDocument.doctype)
    : '';
  return `${doctype}${clone.outerHTML}`;
}
