// Looks for mistakes in a scene without drawing it: people who jump, sink, walk through each other or talk off camera.
// node tools/film/qa.mjs <scene[,scene]>
import { createRequire } from 'module';
import { serve, LAUNCH, quiet } from './server.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'), list = process.argv[2].split(',');
const srv = await serve(), b = await chromium.launch(LAUNCH);
await Promise.all(list.map(async (id) => {
  const p = await b.newPage(), out = []; p.on('pageerror', (e) => out.push('PAGE ERROR ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) out.push(m.text().slice(0, 700)); });
  await p.goto(`http://127.0.0.1:${srv.address().port}/film.html?render&w=320&h=180&scene=${id}`); await quiet(p); await p.waitForFunction('window.ready || window.failed', null, { timeout: 200000 }).catch((e) => out.push(e.message));
  const r = await p.evaluate(() => {
    const st = window.film?.film?.stage ?? window.film?.stage; if (!st) return 'no stage'; const o = [], seen = new Map(), say = (k, t, m) => { const q = seen.get(k); if (q && t - q < 0.6) { seen.set(k, t); return; } seen.set(k, t); o.push(`${t.toFixed(2)} ${m}`); };
    const N = Math.floor(st.dur * 24), A = Object.entries(st.A), sh = st.shots; let si = 0; const prev = {};
    for (let f = 0; f <= N; f++) {
      const t = f / 24; while (si + 1 < sh.length && sh[si + 1].t <= t) si++; const s = sh[si], first = !(sh[si].t <= t - 1 / 24), pos = {};
      for (const [k, a] of A) {
        if (a.hid?.(t)) { prev[k] = null; continue; } if (s.hide?.includes(k) || (s.only && !s.only.includes(k))) { prev[k] = null; continue; } const p = a.placeAt(t), q = a.placeAt(t + 1 / 48), h = a.hipDrop(t), H = a.headAt(t); if (!p.every(Number.isFinite) || ![H.x, H.y, H.z].every(Number.isFinite)) { say(k + 'nan', t, `${k} NOT A NUMBER`); continue; } const air = a.airs?.some((x) => t >= x.t0 && t < x.t1);
        const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (d > (air ? 0.5 : 0.22)) say(k + 'in', t, `${k} jumps ${d.toFixed(2)} m inside one picture`); if (a.hid?.(t + 1 / 48)) say(k + 'pop', t, `${k} vanishes inside one picture`);
        const w = prev[k]; if (w && !first) { const e = Math.hypot(p[0] + h[0] - w[0], p[1] + h[1] - w[1], p[2] + h[2] - w[2]); if (e > (air ? 0.95 : 0.4)) say(k + 'tele', t, `${k} jumps ${e.toFixed(2)} m between two pictures of a shot`); const y = Math.abs(((p[3] - w[3] + 9.42478) % 6.28319) - 3.14159); if (y > 0.9 && !air) say(k + 'yaw', t, `${k} snaps round by ${(y * 57).toFixed(0)} degrees`); }
        prev[k] = [p[0] + h[0], p[1] + h[1], p[2] + h[2], p[3]]; pos[k] = [p[0] + h[0], p[1] + h[1], p[2] + h[2], a.sc, air];
      }
      if (f % 6 === 0) { const K = Object.keys(pos); for (let i = 0; i < K.length; i++) for (let j = i + 1; j < K.length; j++) { const a = pos[K[i]], c = pos[K[j]]; if (a[4] || c[4] || Math.abs(a[1] - c[1]) > 0.5) continue; const d = Math.hypot(a[0] - c[0], a[2] - c[2]); if (d < 0.2 * (a[3] + c[3])) say(K[i] + K[j], t, `${K[i]} and ${K[j]} stand in the same place (${d.toFixed(2)} m)`); } }
    }
    for (const [k, l] of Object.entries(st.L)) { if (l.t1 > st.dur + 0.05) o.push(`${l.t0.toFixed(2)} line ${k} runs past the end`); } const v = Object.entries(st.L).map(([k, l]) => [k, l.t0, l.t1]).sort((a, b) => a[1] - b[1]); for (let i = 1; i < v.length; i++) if (v[i][1] < v[i - 1][2] - 0.35) o.push(`${v[i][1].toFixed(2)} lines ${v[i - 1][0]} and ${v[i][0]} overlap`);
    for (let i = 0; i < sh.length; i++) { const d = (sh[i + 1]?.t ?? st.dur) - sh[i].t; if (d < 0.3) o.push(`${sh[i].t.toFixed(2)} shot of only ${d.toFixed(2)} s`); }
    return `dur ${st.dur.toFixed(2)} shots ${sh.length} lines ${v.length}\n` + o.sort((a, b) => parseFloat(a) - parseFloat(b)).join('\n');
  }).catch((e) => e.message); console.log(`== ${id}: ${r}\n${out.join('\n')}`); await p.close();
})); await b.close(); srv.close(); process.exit(0);
