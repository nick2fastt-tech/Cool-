// The three build slots: defaults, editing, saving and undo.
//
// Each slot keeps two copies. `draft` is what the player is editing and is
// written to storage continuously, so nothing is lost on a refresh. `saved` is
// the last version they pressed Save on, which Reset goes back to.
import { ANIMATION_TYPES, CATEGORIES, TYPE_DEFAULTS } from '../animation/settings.js';
import { DEFAULT_LOOKS, OPTIONS } from '../data/appearance.js';
import { bodyById } from '../data/bodies.js';

export const STORAGE_KEY = 'sprint-lab.builds.v1';
export const NAME_LIMIT = 22;
const SLOTS = [
  ['build-1', 'Standard Sprinter', 'standard'],
  ['build-2', 'Power Sprinter', 'power'],
  ['build-3', 'Smooth Sprinter', 'smooth'],
];
const clone = (v) => JSON.parse(JSON.stringify(v));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Power and stamina share 100 points. */
const split = (power) => { const p = Math.round(Math.min(100, Math.max(0, power))); return { power: p, stamina: 100 - p }; };

export function defaultBuild(id) {
  const i = SLOTS.findIndex((s) => s[0] === id);
  const [, name, type] = SLOTS[i];
  return { id, name, type, stats: split(50), body: 'classic', ...clone(TYPE_DEFAULTS[type]), appearance: clone(DEFAULT_LOOKS[i]) };
}

/** Rebuilds a stored build field by field so damaged data can never break the app. */
export function sanitize(raw, id) {
  const out = defaultBuild(id);
  if (!raw || typeof raw !== 'object') return out;
  if (typeof raw.name === 'string' && raw.name.trim()) out.name = raw.name.trim().slice(0, NAME_LIMIT);
  if (ANIMATION_TYPES.some((t) => t.id === raw.type)) {
    out.type = raw.type;
    Object.assign(out, clone(TYPE_DEFAULTS[raw.type]));
  }
  if (Number.isFinite(raw.stats?.power)) out.stats = split(raw.stats.power);
  if (Object.hasOwn(bodyById, raw.body)) out.body = raw.body;
  for (const c of CATEGORIES) {
    for (const s of c.sliders) {
      const v = raw[c.id]?.[s.id];
      if (Number.isFinite(v)) out[c.id][s.id] = Math.round(Math.min(100, Math.max(0, v)));
    }
    if (c.style && c.style.options.some(([k]) => k === raw[c.id]?.style)) out[c.id].style = raw[c.id].style;
  }
  for (const [key, fallback] of Object.entries(out.appearance)) {
    const v = raw.appearance?.[key];
    if (OPTIONS[key]) { if (OPTIONS[key].some((o) => o.id === v)) out.appearance[key] = v; }
    else if (typeof fallback === 'boolean') { if (typeof v === 'boolean') out.appearance[key] = v; }
    else if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) out.appearance[key] = v.toLowerCase();
  }
  return out;
}

export class BuildStore {
  constructor(storage) {
    this.storage = storage;
    this.listeners = new Set();
    this.history = [];
    this.persisted = Boolean(storage); // false when the browser refuses storage
    let raw = null;
    try { raw = JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null'); } catch { /* unreadable: start fresh */ }
    this.saved = {};
    this.draft = {};
    for (const [id] of SLOTS) {
      this.saved[id] = sanitize(raw?.saved?.[id], id);
      this.draft[id] = sanitize(raw?.draft?.[id] ?? raw?.saved?.[id], id);
    }
    this.activeId = SLOTS.some(([id]) => id === raw?.active) ? raw.active : SLOTS[0][0];
  }

  get ids() { return SLOTS.map((s) => s[0]); }
  get active() { return this.draft[this.activeId]; }
  build(id) { return this.draft[id]; }
  isDirty(id = this.activeId) { return !same(this.draft[id], this.saved[id]); }

  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  #changed(reason) {
    this.#persist();
    for (const fn of this.listeners) fn(reason);
  }
  #persist() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 150);
  }
  /** Write to storage now. */
  flush() {
    clearTimeout(this.timer);
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, active: this.activeId, saved: this.saved, draft: this.draft }));
      this.persisted = true;
    } catch {
      this.persisted = false;
    }
    return this.persisted;
  }

  #remember() {
    this.history.push({ activeId: this.activeId, draft: clone(this.draft) });
    if (this.history.length > 20) this.history.shift();
  }
  /** Undo the last reset, restore, copy or style change. */
  undo() {
    const last = this.history.pop();
    if (!last) return false;
    this.draft = last.draft;
    this.activeId = last.activeId;
    this.#changed('build');
    return true;
  }

  select(id) {
    if (!this.draft[id] || id === this.activeId) return;
    this.activeId = id;
    this.#changed('select');
  }
  set(category, key, value) {
    this.active[category][key] = value;
    this.#changed('value');
  }
  /** More power means less stamina, and the other way round. */
  setPower(value) {
    this.active.stats = split(value);
    this.#changed('stats');
  }
  setBody(id) {
    if (!Object.hasOwn(bodyById, id)) return;
    this.active.body = id;
    this.#changed('stats');
  }
  setLook(patch) {
    Object.assign(this.active.appearance, patch);
    this.#changed('look');
  }
  rename(id, name) {
    const clean = name.trim().replace(/\s+/g, ' ').slice(0, NAME_LIMIT);
    if (clean) this.draft[id].name = clean;
    this.#changed('build');
  }
  /** Switch running style. Sliders still at the old style's default follow; ones the player moved stay. */
  setType(type) {
    const b = this.active;
    if (b.type === type) return;
    this.#remember();
    const from = TYPE_DEFAULTS[b.type], to = TYPE_DEFAULTS[type];
    for (const c of CATEGORIES) for (const k of Object.keys(from[c.id])) if (b[c.id][k] === from[c.id][k]) b[c.id][k] = to[c.id][k];
    b.type = type;
    this.#changed('build');
  }
  resetCategory(category) {
    this.#remember();
    this.active[category] = clone(TYPE_DEFAULTS[this.active.type][category]);
    this.#changed('build');
  }
  resetMovement() {
    this.#remember();
    Object.assign(this.active, clone(TYPE_DEFAULTS[this.active.type]));
    this.#changed('build');
  }
  resetLook() {
    this.#remember();
    this.active.appearance = defaultBuild(this.activeId).appearance;
    this.#changed('build');
  }
  /** Back to the last saved version. */
  revert(id = this.activeId) {
    this.#remember();
    this.draft[id] = clone(this.saved[id]);
    this.#changed('build');
  }
  /** Back to how the slot shipped. */
  restoreDefault(id = this.activeId) {
    this.#remember();
    this.draft[id] = defaultBuild(id);
    this.#changed('build');
  }
  /** Copy settings into another slot, which keeps its own name. */
  duplicate(from, to) {
    if (from === to) return;
    this.#remember();
    const { name } = this.draft[to];
    this.draft[to] = { ...clone(this.draft[from]), id: to, name };
    this.#changed('build');
  }
  save(id = this.activeId) {
    this.saved[id] = clone(this.draft[id]);
    const ok = this.flush();
    for (const fn of this.listeners) fn('save');
    return ok;
  }
}
