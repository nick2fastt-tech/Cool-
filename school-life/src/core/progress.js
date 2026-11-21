// Your progress, saved to your account (your Gmail): character, settings, where you are
// in the school day, attendance, classwork and stats. Saved on this device, and on the
// server too when the game is running on the School Life server.
import { storage } from './storage.js';
import { SETTINGS_DEFAULT, STUDENTS_MIN, STUDENTS_MAX } from '../config.js';

const VERSION = 1;

function blank() {
  return {
    v: VERSION,
    updatedAt: 0,
    look: null,
    settings: { ...SETTINGS_DEFAULT },
    save: null,
    stats: { classes: 0, late: 0, baskets: 0, bestStreak: 0, volleyWins: 0, lunches: 0, booksRead: [], checks: 0, answersRight: 0, perfect: 0, days: 0, gymClasses: 0 },
    sheets: {},
    best: {},
  };
}

function normalize(d) {
  const b = blank();
  if (!d || typeof d !== 'object') return b;
  const out = { ...b, ...d };
  out.settings = { ...b.settings, ...(d.settings || {}) };
  out.settings.students = Math.max(STUDENTS_MIN, Math.min(STUDENTS_MAX, Math.round(Number(out.settings.students) || SETTINGS_DEFAULT.students)));
  if (out.settings.graphics !== 'high') out.settings.graphics = 'max';
  out.stats = { ...b.stats, ...(d.stats || {}) };
  if (!Array.isArray(out.stats.booksRead)) out.stats.booksRead = [];
  out.sheets = d.sheets && typeof d.sheets === 'object' ? d.sheets : {};
  out.best = d.best && typeof d.best === 'object' ? d.best : {};
  return out;
}

export class Progress {
  constructor(account) {
    this.account = account;
    this.email = null;
    this.data = blank();
    this.dirty = false;
    this.lastRemote = 0;
    this.remoteBusy = false;
  }

  key() {
    return 'sl.progress:' + (this.email || 'guest');
  }

  async load(user) {
    this.email = user ? user.email : null;
    const local = storage.get(this.key(), null);
    let remote = null;
    if (this.account && this.account.mode === 'server' && this.account.token && !this.account.offline) {
      try {
        const r = await this.account.api('progress', { method: 'GET' });
        if (r && r.ok && r.body && r.body.ok) remote = r.body.progress;
      } catch (e) {
        remote = null;
      }
    }
    let pick = local;
    if (remote && (!local || (remote.updatedAt || 0) > (local.updatedAt || 0))) pick = remote;
    this.data = normalize(pick);
    this.dirty = false;
    return this.data;
  }

  get settings() {
    return this.data.settings;
  }

  get look() {
    return this.data.look;
  }

  get save() {
    return this.data.save;
  }

  get stats() {
    return this.data.stats;
  }

  touch() {
    this.data.updatedAt = Date.now();
    this.dirty = true;
  }

  setLook(look) {
    this.data.look = { ...look };
    this.touch();
    this.flush(true);
  }

  setSettings(patch) {
    Object.assign(this.data.settings, patch);
    this.data.settings = normalize(this.data).settings;
    this.touch();
    this.flush(true);
  }

  setSave(save) {
    this.data.save = save ? { ...save } : null;
    this.touch();
  }

  sheet(key) {
    return this.data.sheets[key] || null;
  }

  setSheet(key, val) {
    this.data.sheets[key] = { strokes: (val.strokes || []).slice(0, 400), marks: val.marks || {}, score: val.score || null };
    this.touch();
  }

  /** A new school day: old worksheets are cleared. */
  newDay() {
    this.data.sheets = {};
    this.touch();
  }

  addStat(k, n = 1) {
    this.data.stats[k] = (Number(this.data.stats[k]) || 0) + n;
    this.touch();
  }

  max(k, v) {
    if (v > (Number(this.data.stats[k]) || 0)) {
      this.data.stats[k] = v;
      this.touch();
    }
  }

  best(key, right, n) {
    const prev = this.data.best[key];
    if (!prev || right > prev[0]) this.data.best[key] = [right, n];
    if (right === n) this.data.stats.perfect = (this.data.stats.perfect || 0) + (prev && prev[0] === n ? 0 : 1);
    this.touch();
  }

  readBook(id) {
    if (!this.data.stats.booksRead.includes(id)) {
      this.data.stats.booksRead.push(id);
      this.touch();
    }
  }

  /** Save now (local always; the server at most every 15 s unless forced). */
  flush(force = false) {
    if (!this.dirty && !force) return;
    try {
      storage.set(this.key(), this.data);
    } catch (e) {
      /* storage full: keep going */
    }
    this.dirty = false;
    const now = Date.now();
    if (this.account && this.account.mode === 'server' && this.account.token && !this.account.offline && (force || now - this.lastRemote > 15000) && !this.remoteBusy) {
      this.lastRemote = now;
      this.remoteBusy = true;
      this.account
        .api('progress', { method: 'POST', body: { progress: this.data } })
        .catch(() => null)
        .finally(() => { this.remoteBusy = false; });
    }
  }
}
