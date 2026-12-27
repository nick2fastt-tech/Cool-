// Left panel: the three build slots, their actions, and the distance test.
import { ANIMATION_TYPES } from '../animation/settings.js';
import { EVENTS } from '../data/events.js';
import { NAME_LIMIT } from '../state/buildStore.js';
import { choice, el } from './dom.js';
import { toast } from './toast.js';

const METERS = [['Arms', 'arms', 'range'], ['Knees', 'knees', 'height'], ['Hips', 'hips', 'drive']];

export class BuildsPanel {
  constructor(host, store, { onEdit, onRun, bests }) {
    this.host = host;
    this.store = store;
    this.onEdit = onEdit;
    this.renaming = null;
    this.copying = false;
    this.cards = el('div', { class: 'cards', role: 'group', 'aria-label': 'Build slots' });
    this.actions = el('div', { class: 'actions' });
    this.event = '100m';
    this.bests = bests;
    this.events = choice('Race distance', EVENTS.map((e) => ({ id: e.id, name: e.id })), this.event, (id) => { this.event = id; this.#drawRunNote(); }, 'grid3');
    this.note = el('p', { class: 'note' });
    host.append(
      el('div', { class: 'block' }, el('h2', {}, 'Builds'), this.cards, this.actions),
      el('div', { class: 'block races' }, el('h2', {}, 'Race test'), this.events, this.note,
        el('button', { id: 'run', type: 'button', class: 'btn red wide', onclick: () => onRun(this.event) }, 'Run it')),
    );
    this.render();
  }

  #drawRunNote() {
    const best = this.bests(this.store.activeId, this.event);
    const e = EVENTS.find((x) => x.id === this.event);
    this.note.textContent = best
      ? `Best with this build: ${best}`
      : e.bend ? `Starts on the ${e.startsOn}, ${e.bend} m of it round the bend` : 'Straight from blocks to line';
  }

  render() {
    const { store } = this;
    this.cards.replaceChildren(...store.ids.map((id, i) => this.#card(id, i)));
    this.#drawActions();
    this.#drawRunNote();
  }

  #card(id, i) {
    const { store } = this;
    const b = store.build(id);
    const on = id === store.activeId;
    const type = ANIMATION_TYPES.find((t) => t.id === b.type).name;
    const a = b.appearance;
    return el('button', {
      type: 'button', class: `card${on ? ' on' : ''}`, 'aria-pressed': String(on), 'data-build': id,
      onclick: () => { this.renaming = null; this.copying = false; store.select(id); },
    },
      el('span', { class: 'kit', style: { '--a': a.shirtColor, '--b': a.shortsColor, '--c': a.accentColor }, 'aria-hidden': 'true' }),
      el('span', { class: 'who' },
        el('small', {}, on ? `Build ${i + 1}, active` : `Build ${i + 1}`),
        el('strong', {}, b.name),
        el('small', {}, type, store.isDirty(id) ? el('em', {}, ' · unsaved') : null)),
      el('span', { class: 'meters', 'aria-hidden': 'true' }, METERS.map(([label, cat, key]) =>
        el('i', { style: { '--v': `${b[cat][key]}%` } }, label))),
    );
  }

  #drawActions() {
    const { store } = this;
    const id = store.activeId;
    const name = store.active.name;
    if (this.renaming) {
      const input = el('input', { id: 'rename', type: 'text', maxlength: String(NAME_LIMIT), 'aria-label': 'Build name', autocomplete: 'off', enterkeyhint: 'done' });
      input.value = name;
      const done = () => { const v = input.value; this.renaming = null; store.rename(id, v); };
      this.actions.replaceChildren(el('form', { class: 'rename', onsubmit: (e) => { e.preventDefault(); done(); } },
        input, el('button', { type: 'submit', class: 'btn red' }, 'Done'),
        el('button', { type: 'button', class: 'btn', onclick: () => { this.renaming = null; this.render(); } }, 'Cancel')));
      input.focus();
      input.select();
      return;
    }
    if (this.copying) {
      const others = store.ids.filter((x) => x !== id);
      this.actions.replaceChildren(
        el('p', { class: 'note' }, `Copy ${name} into which slot? It keeps its own name.`),
        ...others.map((to) => el('button', { type: 'button', class: 'btn', 'data-copy': to, onclick: () => {
          this.copying = false;
          store.duplicate(id, to);
          toast(`Copied into Build ${store.ids.indexOf(to) + 1}`, () => store.undo());
        } }, `Build ${store.ids.indexOf(to) + 1}: ${store.build(to).name}`)),
        el('button', { type: 'button', class: 'btn', onclick: () => { this.copying = false; this.render(); } }, 'Cancel'));
      return;
    }
    const dirty = store.isDirty();
    const act = (label, fn, extra = {}) => el('button', { type: 'button', class: 'btn', onclick: fn, ...extra }, label);
    this.actions.replaceChildren(
      act('Edit', () => this.onEdit(), { id: 'edit' }),
      act('Rename', () => { this.renaming = id; this.render(); }, { id: 'rename-build' }),
      act('Duplicate', () => { this.copying = true; this.render(); }, { id: 'duplicate' }),
      act('Reset', () => { store.revert(); toast(`${name} is back to its last save`, () => store.undo()); }, { id: 'reset-build', class: 'btn half', disabled: !dirty, title: 'Go back to the last saved version' }),
      act('Restore default', () => { store.restoreDefault(); toast('Default build restored', () => store.undo()); }, { id: 'restore', class: 'btn half', title: 'Go back to how this build started' }),
    );
  }
}
