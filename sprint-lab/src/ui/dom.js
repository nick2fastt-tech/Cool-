// Tiny element builder. Text is always set as text, never as markup.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'style') for (const [p, x] of Object.entries(v)) node.style.setProperty(p, x);
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k in node && typeof v !== 'string') node[k] = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

const PATHS = {
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  pause: '<path d="M6 4.5h4.2v15H6zM13.8 4.5H18v15h-4.2z"/>',
  restart: '<path d="M12 5V1.5L6.5 6.5 12 11.500V8a5.500 5.500 0 1 1-5.500 5.500H3.500A8.500 8.500 0 1 0 12 5z"/>',
  left: '<path d="M15.500 4 7 12l8.500 8 2-2.200L11.300 12l6.200-5.800z"/>',
  right: '<path d="m8.500 4-2 2.200L12.700 12l-6.200 5.800 2 2.200L17 12z"/>',
  up: '<path d="m4 15.500 2.200 2L12 11.300l5.800 6.200 2.200-2L12 7z"/>',
  down: '<path d="m4 8.500 2.200-2L12 12.700l5.800-6.200 2.200 2L12 17z"/>',
  plus: '<path d="M10.500 4.500h3v6h6v3h-6v6h-3v-6h-6v-3h6z"/>',
  minus: '<path d="M4.500 10.500h15v3h-15z"/>',
};
export function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = PATHS[name];
  return s;
}

/** One-of-many control used for modes, styles and options. */
export function choice(label, options, value, onPick, cls = 'seg') {
  const box = el('div', { class: cls, role: 'radiogroup', 'aria-label': label });
  const items = options.map(({ id, name }) =>
    el('button', { type: 'button', role: 'radio', 'data-id': id, onclick: () => { box.pick(id); onPick(id); } }, name));
  box.append(...items);
  box.pick = (id) => items.forEach((b) => {
    const on = b.dataset.id === id;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
  });
  box.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = items[(items.indexOf(document.activeElement) + step + items.length) % items.length];
    next.focus();
    next.click();
  });
  box.pick(value);
  return box;
}
