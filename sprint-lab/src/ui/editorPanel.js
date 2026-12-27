// Right panel: running style, the four movement categories, and appearance.
import { ANIMATION_TYPES, CATEGORIES, describe } from '../animation/settings.js';
import { HAIR_COLORS, KIT_COLORS, KITS, OPTIONS, SKIN_TONES } from '../data/appearance.js';
import { choice, el } from './dom.js';
import { toast } from './toast.js';

const TABS = [['type', 'Style'], ['arms', 'Arms'], ['knees', 'Knees'], ['head', 'Head'], ['hips', 'Hips'], ['look', 'Look']];

export class EditorPanel {
  constructor(host, store) {
    this.host = host;
    this.store = store;
    this.sync = [];
    this.tabs = el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'What to customise' });
    this.body = el('div', { class: 'body' });
    this.pages = {};
    for (const [id, name] of TABS) {
      const tab = el('button', { type: 'button', role: 'tab', id: `tab-${id}`, 'aria-controls': `page-${id}`, onclick: () => this.show(id) }, name);
      this.tabs.append(tab);
      this.pages[id] = { tab, page: el('div', { role: 'tabpanel', id: `page-${id}`, class: 'page', 'aria-labelledby': `tab-${id}` }) };
      this.body.append(this.pages[id].page);
    }
    this.tabs.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      const i = (TABS.findIndex(([id]) => id === this.current) + step + TABS.length) % TABS.length;
      this.show(TABS[i][0]);
      this.pages[TABS[i][0]].tab.focus();
    });
    this.#typePage(this.pages.type.page);
    for (const c of CATEGORIES) this.#movementPage(this.pages[c.id].page, c);
    this.#lookPage(this.pages.look.page);
    host.append(this.tabs, this.body);
    this.show('type');
    this.render();
  }

  show(id) {
    this.current = id;
    for (const [key, { tab, page }] of Object.entries(this.pages)) {
      tab.setAttribute('aria-selected', String(key === id));
      tab.tabIndex = key === id ? 0 : -1;
      page.hidden = key !== id;
    }
    this.body.scrollTop = 0;
  }

  /** Bring every control in line with the active build. */
  render() {
    for (const fn of this.sync) fn(this.store.active);
  }

  #typePage(page) {
    const { store } = this;
    const cards = ANIMATION_TYPES.map((t) => el('button', {
      type: 'button', class: 'style', role: 'radio', 'data-type': t.id,
      onclick: () => {
        if (store.active.type === t.id) return;
        store.setType(t.id);
        toast(`${t.name} technique`, () => store.undo());
      },
    }, el('strong', {}, t.name), el('span', {}, t.blurb)));
    page.append(
      el('div', { class: 'head' }, el('h2', {}, 'Animation type')),
      el('div', { class: 'styles', role: 'radiogroup', 'aria-label': 'Animation type' }, cards),
      el('p', { class: 'note' }, 'Changing style moves the sliders you haven’t touched. Your own adjustments stay.'),
      el('button', { type: 'button', class: 'btn wide', id: 'reset-all', onclick: () => { store.resetMovement(); toast('All movement sliders reset', () => store.undo()); } }, 'Reset all sliders'),
    );
    this.sync.push((b) => cards.forEach((c) => c.setAttribute('aria-checked', String(c.dataset.type === b.type))));
  }

  #movementPage(page, category) {
    const { store } = this;
    page.append(el('div', { class: 'head' },
      el('h2', {}, category.title),
      el('button', { type: 'button', class: 'link', 'data-reset': category.id, onclick: () => { store.resetCategory(category.id); toast(`${category.title} reset`, () => store.undo()); } }, 'Reset')));
    for (const s of category.sliders) page.append(this.#slider(category, s));
    if (category.style) {
      const options = category.style.options.map(([id, name]) => ({ id, name }));
      const seg = choice(category.style.label, options, null, (id) => store.set(category.id, 'style', id));
      page.append(el('div', { class: 'field' }, el('h3', {}, category.style.label), seg));
      this.sync.push((b) => seg.pick(b[category.id].style));
    }
  }

  #slider(category, s) {
    const id = `${category.id}-${s.id}`;
    const input = el('input', { type: 'range', id, min: '0', max: '100', step: '1', 'aria-describedby': `${id}-hint` });
    const out = el('output', { for: id });
    const real = el('span', { class: 'real' });
    const paint = (v) => {
      input.style.setProperty('--v', `${v}%`);
      out.textContent = String(v);
      real.textContent = describe(s, v);
      input.setAttribute('aria-valuetext', `${v}, ${describe(s, v)}`);
    };
    input.addEventListener('input', () => {
      const v = Number(input.value);
      paint(v);
      this.store.set(category.id, s.id, v);
    });
    this.sync.push((b) => { const v = b[category.id][s.id]; input.value = String(v); paint(v); });
    return el('div', { class: 'slider' }, el('label', { for: id }, s.label), real, out, input, el('p', { id: `${id}-hint` }, s.hint));
  }

  #lookPage(page) {
    const { store } = this;
    page.append(el('div', { class: 'head' }, el('h2', {}, 'Appearance'),
      el('button', { type: 'button', class: 'link', id: 'reset-look', onclick: () => { store.resetLook(); toast('Appearance reset', () => store.undo()); } }, 'Reset')));

    const kits = KITS.map((k) => el('button', {
      type: 'button', class: 'kitbtn', 'data-kit': k.id, onclick: () => store.setLook({ ...k.wear }),
    }, el('span', { class: 'kit', style: { '--a': k.wear.shirtColor, '--b': k.wear.shortsColor, '--c': k.wear.accentColor }, 'aria-hidden': 'true' }), k.name));
    page.append(this.#field('Uniform presets', el('div', { class: 'kits' }, kits)));
    this.sync.push((b) => kits.forEach((btn, i) => {
      const w = KITS[i].wear;
      btn.setAttribute('aria-pressed', String(Object.keys(w).every((k) => k === 'headbandColor' || b.appearance[k] === w[k])));
    }));

    const option = (title, key) => {
      const seg = choice(title, OPTIONS[key], null, (id) => store.setLook({ [key]: id }), 'chips');
      this.sync.push((b) => seg.pick(b.appearance[key]));
      return this.#field(title, seg);
    };
    const colour = (title, key, list) => this.#field(title, this.#swatches(title, key, list));
    const band = el('button', { type: 'button', class: 'toggle', role: 'switch', onclick: () => store.setLook({ headband: !store.active.appearance.headband }) }, 'Headband');
    this.sync.push((b) => band.setAttribute('aria-checked', String(b.appearance.headband)));

    page.append(
      colour('Skin', 'skin', SKIN_TONES),
      option('Hair', 'hair'), colour('Hair colour', 'hairColor', HAIR_COLORS),
      el('div', { class: 'field' }, band, this.#swatches('Headband colour', 'headbandColor', KIT_COLORS)),
      option('Shirt', 'top'), colour('Shirt colour', 'shirtColor', KIT_COLORS),
      option('Shorts', 'bottom'), colour('Shorts colour', 'shortsColor', KIT_COLORS),
      option('Uniform design', 'design'), colour('Design colour', 'accentColor', KIT_COLORS),
      option('Socks', 'socks'), colour('Sock colour', 'sockColor', KIT_COLORS),
      option('Running shoes', 'shoes'), colour('Shoe colour', 'shoeColor', KIT_COLORS), colour('Shoe detail', 'shoeAccent', KIT_COLORS),
    );
  }

  #field(title, control) {
    return el('div', { class: 'field' }, el('h3', {}, title), control);
  }

  #swatches(title, key, list) {
    const { store } = this;
    const box = el('div', { class: 'swatches', role: 'group', 'aria-label': title });
    const items = list.map((hex) => el('button', { type: 'button', class: 'swatch', style: { '--c': hex }, 'aria-label': `${title} ${hex}`, onclick: () => store.setLook({ [key]: hex }) }));
    const custom = el('input', { type: 'color', id: `colour-${key}`, 'aria-label': `${title}, custom` });
    custom.addEventListener('input', () => store.setLook({ [key]: custom.value }));
    const wrap = el('label', { class: 'swatch custom' }, custom);
    box.append(...items, wrap);
    this.sync.push((b) => {
      const v = b.appearance[key];
      items.forEach((s, i) => s.setAttribute('aria-pressed', String(list[i] === v)));
      const own = !list.includes(v);
      wrap.classList.toggle('on', own);
      wrap.style.setProperty('--c', own ? v : 'transparent');
      custom.value = v;
    });
    return box;
  }
}
