// Is something far away painted over somebody who stands in front of it? Characters behind the focus are drawn with the background, loose things with the
// foreground, so a loose thing that is farther away than such a character would cover them. This walks through a scene and lists every such moment.
// node tools/film/over.mjs <scene> [--step 0.5 --from 0 --to 1e9 --nofars 1]
import fs from 'fs';
import { createRequire } from 'module';
import { serve, LAUNCH, quiet } from './server.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; }, scene = process.argv[2];
const srv = await serve(), b = await chromium.launch(LAUNCH);
try {
  const p = await b.newPage(); p.on('pageerror', (e) => console.log('PAGE ERROR', e.message.slice(0, 300)));
  await p.goto(`http://127.0.0.1:${srv.address().port}/film.html?render&gl=1&w=320&h=180&scene=${scene}`); await quiet(p); await p.waitForFunction('window.ready || window.failed', null, { timeout: 280000 }); const f = await p.evaluate('window.failed'); if (f) throw new Error(f);
  const r = await p.evaluate(async ([step, from, to, nofars]) => {
    const THREE = await import('three'), { MeshBVH } = await import('three-mesh-bvh'), { L } = await import('/src/film/engine.js'), V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), FG = 1 << L.FG;
    const st = window.film.film?.stage ?? window.film.stage, film = st.film, solid = st.solids(), T1 = Math.min(to, st.dur), out = {}, ray = new THREE.Ray(), inv = new THREE.Matrix4(), acts = Object.entries(st.A).filter(([, a]) => a.b?.J?.hips); if (nofars) st.fars = [];
    const mine = new Set(); for (const [, a] of acts) { a.root.traverse((o) => mine.add(o)); a.P?.holder?.traverse((o) => mine.add(o)); }
    const free = []; film.scene.traverse((m) => { if (!m.isMesh || m.isSkinnedMesh || m.isInstancedMesh || mine.has(m) || !m.geometry.attributes.position || Array.isArray(m.material) || m.material.transparent || /^pack|:/.test(m.name)) return; if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); if (m.geometry.boundingSphere.radius > 0.03) free.push({ m }); });
    const nameOf = (m) => { let q = m, n = ''; for (let i = 0; i < 4 && q && !n; i++, q = q.parent) n = q.name || ''; const w = m.getWorldScale(V3()), s = m.geometry.boundingBox.getSize(V3()); return `${n || 'thing'}[${(s.x * w.x).toFixed(1)}x${(s.y * w.y).toFixed(1)}x${(s.z * w.z).toFixed(1)}]`; }, shown = (m) => { for (let q = m; q; q = q.parent) if (!q.visible) return false; return true; };
    const say = (t, id, z, d) => { const l = (out[id] ??= []), e = l[l.length - 1]; if (e && t - e[1] <= step * 1.6) { e[1] = t; e[2]++; } else l.push([t, t, 1, +z.toFixed(1), +d.toFixed(1)]); };
    const seg = (o, d, a, c) => { const u = c.clone().sub(a), w = o.clone().sub(a), A = 1, B = d.dot(u), C = u.dot(u), D = d.dot(w), E = u.dot(w), den = A * C - B * B; let s = den > 1e-9 ? (A * E - B * D) / den : 0; s = Math.max(0, Math.min(1, s)); const q = a.clone().addScaledVector(u, s), k = q.clone().sub(o).dot(d); return [q.distanceTo(o.clone().addScaledVector(d, k)), k]; };
    for (let t = from; t < T1 - 0.02; t += step) {
      const S = st.update(t, true, t); if (S.deep || (S.black ?? 0) > 0.9 || (S.white ?? 0) > 0.95) continue; film.scene.updateMatrixWorld(); const F = S.look.clone().sub(S.pos).normalize(), right = V3(-F.z, 0, F.x).normalize(), up = V3().crossVectors(right, F), tv = Math.tan(S.fov * Math.PI / 360), P = (o) => o.getWorldPosition(V3());
      const on = free.filter((o) => (o.m.layers.mask & FG) && shown(o.m)); for (const o of on) { o.c = V3().copy(o.m.geometry.boundingSphere.center).applyMatrix4(o.m.matrixWorld); const w = o.m.getWorldScale(V3()); o.r = o.m.geometry.boundingSphere.radius * Math.max(Math.abs(w.x), Math.abs(w.y), Math.abs(w.z)); }
      const vis = acts.filter(([, a]) => a.vis && !a.hid?.(t)), lay = (a) => a.P.layer ?? a.P.lay, fgA = vis.filter(([, a]) => lay(a) === L.FG), mid = vis.filter(([, a]) => lay(a) === L.MID);
      for (const [k, a] of mid) { const J = a.b.J, hips = P(J.hips), chest = P(J.chest), head = P(J.headC); if (hips.distanceTo(S.pos) > 22) continue;
        for (const [n, c] of [['head', head], ['chest', chest], ['hips', hips], ['knee', P(J.kn.L)], ['knee', P(J.kn.R)]]) {
          const v = c.clone().sub(S.pos), z = v.dot(F), len = v.length(); if (z < 0.2 || Math.abs(v.dot(right)) > z * tv * 1.78 || Math.abs(v.dot(up)) > z * tv) continue; const d = v.clone().multiplyScalar(1 / len); ray.origin.copy(S.pos); ray.direction.copy(d); const h = solid.raycastFirst(ray, THREE.DoubleSide), wall = h ? h.distance : 1e9; if (wall < len - 0.3) continue;
          for (const o of on) { const w = o.c.clone().sub(S.pos), q = w.dot(d); if (q + o.r < len + 0.25 || w.addScaledVector(d, -q).length() > o.r) continue; inv.copy(o.m.matrixWorld).invert(); const A = S.pos.clone().applyMatrix4(inv), B = S.pos.clone().addScaledVector(d, 1).applyMatrix4(inv), ll = A.distanceTo(B); ray.origin.copy(A); ray.direction.copy(B).sub(A).multiplyScalar(1 / ll); o.b ??= new MeshBVH(o.m.geometry.clone(), { maxLeafTris: 8 }); const g = o.b.raycastFirst(ray, THREE.DoubleSide); if (!g) continue; const D = g.distance / ll; if (D > len + 0.25 && D < (S.occ ? wall + 0.02 : 1e9)) say(t, `${k} ${n} under ${nameOf(o.m)}`, len, D); }
          for (const [k2, f] of fgA) { const j = f.b.J, s = f.sc, hh = P(j.hips); if (hh.distanceTo(S.pos) < len - 0.6) continue; const parts = [[P(j.headC), P(j.headC).add(V3(0, 0.02, 0)), 0.15], [hh, P(j.chest), 0.15], [P(j.hip.L), P(j.kn.L), 0.08], [P(j.hip.R), P(j.kn.R), 0.08], [P(j.kn.L), P(j.an.L), 0.06], [P(j.kn.R), P(j.an.R), 0.06], [P(j.sh.L), P(j.el.L), 0.06], [P(j.sh.R), P(j.el.R), 0.06], [P(j.el.L), P(j.hand.L), 0.05], [P(j.el.R), P(j.hand.R), 0.05]]; for (const [x, y, R] of parts) { const [e, q] = seg(S.pos, d, x, y); if (e < R * s && q > len + 0.2) { say(t, `${k} ${n} under person ${k2}`, len, q); break; } } }
        } }
    }
    return out;
  }, [+arg('step', 0.5), +arg('from', 0), +arg('to', 1e9), !!+arg('nofars', 0)]);
  fs.mkdirSync('build/film/over', { recursive: true }); fs.writeFileSync(`build/film/over/${scene}.json`, JSON.stringify(r)); const O = []; for (const [id, l] of Object.entries(r)) for (const e of l) O.push([id, ...e]); O.sort((x, y) => x[1] - y[1]);
  console.log(`== ${scene}: ${O.length} finds`); for (const e of O) console.log(`${e[1].toFixed(2)}-${e[2].toFixed(2)} ${e[0]}  (${e[4]} m, thing at ${e[5]} m) ${e[3]}x`);
} catch (e) { console.log(scene, 'FAILED', e.message.slice(0, 1500)); process.exitCode = 1; } finally { await b.close(); srv.close(); }
