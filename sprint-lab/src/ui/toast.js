import { el } from './dom.js';

let timer = 0;
/** Short message; destructive actions pass an undo callback. */
export function toast(message, undo) {
  const box = document.getElementById('toast');
  clearTimeout(timer);
  box.replaceChildren(el('span', {}, message));
  if (undo) box.append(el('button', { type: 'button', onclick: () => { box.hidden = true; undo(); } }, 'Undo'));
  box.hidden = false;
  timer = setTimeout(() => { box.hidden = true; }, undo ? 6000 : 2400);
}
toast.hide = () => { clearTimeout(timer); document.getElementById('toast').hidden = true; };
