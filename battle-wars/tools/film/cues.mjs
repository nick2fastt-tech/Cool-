// Writes down everything a scene wants to be heard, without drawing it: voices, effects, music and room sound, with
// their times and where in the picture they come from. node tools/film/cues.mjs <scene[,scene]>  ->  build/film/cues/<scene>.json
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { serve, LAUNCH, quiet, root } from './server.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'), dir = path.join(root, 'build/film/cues'); fs.mkdirSync(dir, { recursive: true });
const srv = await serve(), b = await chromium.launch(LAUNCH);
for (const id of process.argv[2].split(',')) {
  const p = await b.newPage(), out = []; p.on('pageerror', (e) => out.push('PAGE ERROR ' + e.message));
  await p.goto(`http://127.0.0.1:${srv.address().port}/film.html?render&w=320&h=180&scene=${id}`); await quiet(p); await p.waitForFunction('window.ready || window.failed', null, { timeout: 200000 }).catch((e) => out.push(e.message));
  const r = await p.evaluate(() => {
    const st = window.film?.film?.stage ?? window.film?.stage; if (!st) return null; const F = 1 / 24, cam = {}; let last = -9;
    const look = (t) => { const tj = Math.min(st.dur - 0.02, Math.max(0, t)); st.update(tj, Math.abs(tj - last) > 0.05, tj); last = tj; const S = st.S; const f = S.look.clone().sub(S.pos).normalize(), r = f.clone().cross(f.clone().set(0, 1, 0)).normalize(); return { pos: S.pos.clone(), f, r, fov: S.fov }; };
    const place = (t, who) => { const c = look(t), a = st.A[who]; if (!a || a.hid?.(t)) return { pan: 0, dist: null }; const h = a.headAt(t).sub(c.pos), d = h.length(), x = h.dot(c.r), z = h.dot(c.f); return { pan: +Math.max(-1, Math.min(1, (x / Math.max(0.3, Math.abs(z))) / (Math.tan(c.fov * Math.PI / 360) * 1.778))).toFixed(3), dist: +d.toFixed(2), back: z < 0 }; };
    const voice = st.voice.map((v) => { const l = st.L[v.id] ?? null, d = l ? l.t1 - l.t0 : 0.5; let q = { pan: 0, dist: null }; try { q = place(v.t + d * 0.4, v.who); } catch (e) { q.err = String(e); } return { ...v, d, ...q }; });
    const cues = st.cues.map((c) => { const o = {}; for (const k in c) if (['number', 'string', 'boolean'].includes(typeof c[k])) o[k] = c[k]; if (c.who && c.sfx) try { Object.assign(o, place(c.t, c.who)); } catch { /* fine without */ } return o; });
    void cam; void F; const off = st.off ?? 0; return { id: st.id, dur: st.dur, frames: Math.round(st.dur * 24), voice, cues, cuts: st.shots.map((s) => +(s.t - off).toFixed(3)).filter((t) => t > -9 && t < st.dur), fades: st.fades.map((f) => ({ ...f, t: f.t - off })), lines: Object.fromEntries(Object.entries(st.L).filter(([, l]) => l.t1 > l.t0 && l.t0 - off > -0.05 && l.t0 - off < st.dur).map(([k, l]) => [k, { t0: l.t0 - off, t1: l.t1 - off, who: l.who, text: l.text }])) };
  }).catch((e) => (out.push(e.message), null));
  if (r) { fs.writeFileSync(path.join(dir, id + '.json'), JSON.stringify(r)); console.log(`${id}: ${r.dur.toFixed(2)} s, ${r.voice.length} voices, ${r.cues.length} cues, ${r.cuts.length} shots`); } if (out.length) console.log(id, out.join('\n').slice(0, 1500)); await p.close();
}
await b.close(); srv.close(); process.exit(0);
