// Player profiles, friends and reports. One JSON file is enough for a single server; swap this module for a database to scale out.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { cleanLook, randomLook } from '../shared/look.js';
const hash = s => crypto.createHash('sha256').update(s).digest('hex'), ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const code = n => Array.from(crypto.randomBytes(n), b => ALPHA[b % 32]).join('');
export class Store {
  constructor(dir) { this.dir = dir; this.file = dir && path.join(dir, 'profiles.json'); this.p = new Map(); this.byCode = new Map(); this.timer = null; if (dir) { fs.mkdirSync(dir, { recursive: true }); if (fs.existsSync(this.file)) for (const p of JSON.parse(fs.readFileSync(this.file, 'utf8'))) this.index(p); } }
  index(p) { this.p.set(p.id, p); this.byCode.set(p.code, p); }
  login(id, secret) { const p = this.p.get(id); if (!p || typeof secret !== 'string') return null; const a = Buffer.from(hash(secret)), b = Buffer.from(p.hash); return a.length === b.length && crypto.timingSafeEqual(a, b) ? p : null; }
  create(name, look) { const secret = crypto.randomBytes(24).toString('base64url'); let c; do c = code(6); while (this.byCode.has(c)); const p = { id: crypto.randomUUID(), hash: hash(secret), code: c, name, look: look ? cleanLook(look) : randomLook(Math.floor(Math.random() * 1e4)), friends: [], requests: [], blocked: [], stats: { games: 0, wins: 0, points: 0, goals: 0 }, seen: Date.now() }; this.index(p); this.save(); return { p, secret }; }
  save() { if (!this.file || this.timer) return; this.timer = setTimeout(() => this.flush(), 1500); this.timer.unref?.(); }
  flush() { clearTimeout(this.timer); this.timer = null; if (!this.file) return; const t = this.file + '.tmp'; fs.writeFileSync(t, JSON.stringify([...this.p.values()])); fs.renameSync(t, this.file); }
  report(r) { if (this.dir) fs.appendFileSync(path.join(this.dir, 'reports.jsonl'), JSON.stringify({ at: new Date().toISOString(), ...r }) + '\n'); }
}
