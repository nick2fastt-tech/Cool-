// Is anybody sinking into something? Poses every character through a whole scene and measures feet, legs, body and arms against floors, walls, cars and furniture.
// node tools/film/sink.mjs <scene> [--step 0.25 --from 0 --to 1e9]   writes build/film/sink/<scene>.json, prints what it found
import fs from 'fs';
import { createRequire } from 'module';
import { serve, LAUNCH, quiet } from './server.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; }, scene = process.argv[2];
const srv = await serve(), b = await chromium.launch(LAUNCH);
try {
  const p = await b.newPage(); p.on('pageerror', (e) => console.log('PAGE ERROR', e.message.slice(0, 300)));
  await p.goto(`http://127.0.0.1:${srv.address().port}/film.html?render&gl=1&w=320&h=180&scene=${scene}`); await quiet(p); await p.waitForFunction('window.ready || window.failed', null, { timeout: 280000 }); const f = await p.evaluate('window.failed'); if (f) throw new Error(f);
  const r = await p.evaluate(async ([step, from, to]) => {
    const THREE = await import('three'), { MeshBVH } = await import('three-mesh-bvh'), { DIM } = await import('/src/hd/body.js'), V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
    const st = window.film.film?.stage ?? window.film.stage, film = st.film, solid = st.solids(), T1 = Math.min(to, st.dur), out = {}, ray = new THREE.Ray(), inv = new THREE.Matrix4(), acts = Object.entries(st.A).filter(([, a]) => a.b?.J?.hips);
    const mine = new Set(); for (const [, a] of acts) { a.root.traverse((o) => mine.add(o)); a.P?.holder?.traverse((o) => mine.add(o)); }
    const inSolid = (m) => /^hq_|:/.test(m.name) && !m.userData.soft && !m.material.transparent && !m.name.startsWith('pack') && !!(m.layers.mask & 0xffffffff) && (!st.solid || st.solid(m));
    const free = []; film.scene.traverse((m) => { if (!m.isMesh || m.isSkinnedMesh || m.isInstancedMesh || mine.has(m) || !m.geometry.attributes.position || Array.isArray(m.material) || m.material.transparent || m.userData.soft || inSolid(m)) return; if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); const s = m.geometry.boundingBox.getSize(V3()); if (!(m.geometry.boundingSphere.radius > 0.01) || !Number.isFinite(s.x)) return; free.push({ m, s }); });
    const nameOf = (m) => { let q = m, n = ''; for (let i = 0; i < 4 && q && !n; i++, q = q.parent) n = q.name || ''; const w = m.getWorldScale(V3()), s = m.geometry.boundingBox.getSize(V3()); return `${n || 'thing'}[${(s.x * w.x).toFixed(1)}x${(s.y * w.y).toFixed(1)}x${(s.z * w.z).toFixed(1)}]`; }, shown = (m) => { for (let q = m; q; q = q.parent) if (!q.visible) return false; return true; };
    let near = []; const w0 = V3(), w1 = V3(); let last = null;
    const fixed = []; film.scene.traverse((m) => { if (m.isMesh && !m.isInstancedMesh && !m.isSkinnedMesh && !mine.has(m) && inSolid(m)) { m.geometry.computeBoundingBox(); fixed.push(m); } }); const tri = new THREE.Triangle(), hitP = V3();
    const whose = (pt) => { let b = null, bd = 0.02; for (const m of fixed) { if (m.geometry.boundingBox.distanceToPoint(pt) > 0.02) continue; const P_ = m.geometry.attributes.position, ix = m.geometry.index; for (let i = 0; i < ix.count; i += 3) { tri.a.fromBufferAttribute(P_, ix.getX(i)); tri.b.fromBufferAttribute(P_, ix.getX(i + 1)); tri.c.fromBufferAttribute(P_, ix.getX(i + 2)); const lo = Math.min(tri.a.y, tri.b.y, tri.c.y) - 0.02, hi = Math.max(tri.a.y, tri.b.y, tri.c.y) + 0.02; if (pt.y < lo || pt.y > hi) continue; const d = tri.closestPointToPoint(pt, hitP).distanceTo(pt); if (d < bd) { bd = d; b = m.name; } } } return b ?? 'set'; };
    const cast = (a, c, only) => { // first solid between a and c: [distance, name]
      const l = a.distanceTo(c); if (l < 1e-4) return null; let best = null; ray.origin.copy(a); ray.direction.copy(c).sub(a).multiplyScalar(1 / l); const h = solid.raycastFirst(ray, THREE.DoubleSide); if (h && h.distance < l) best = [h.distance, 'set', h.face?.normal]; if (only) return best; last = best ? a.clone().lerp(c, best[0] / l) : null;
      for (const o of near) { inv.copy(o.m.matrixWorld).invert(); const A = w0.copy(a).applyMatrix4(inv), C = w1.copy(c).applyMatrix4(inv), ll = A.distanceTo(C); if (ll < 1e-6) continue; ray.origin.copy(A); ray.direction.copy(C).sub(A).multiplyScalar(1 / ll); o.b ??= new MeshBVH(o.m.geometry.clone(), { maxLeafTris: 8 }); const q = o.b.raycastFirst(ray, THREE.DoubleSide); if (q && q.distance < ll) { const d = q.distance / ll * l; if (!best || d < best[0]) { best = [d, nameOf(o.m), null]; last = a.clone().lerp(c, d / l); } } }
      return best; };
    const names = {}; const say = (t, k, part, what, depth, seen) => { if (part === 'foot' && depth < 0.07) return; if (what === 'set' && last && seen) { const q = `${k}|${part}|${last.toArray().map((x) => Math.round(x * 4)).join()}`; what = names[q] ??= whose(last); } const id = `${k}|${part}|${what}`, l = (out[id] ??= []), e = l[l.length - 1]; if (e && t - e[1] <= step * 2.1) { e[1] = t; e[2] = Math.max(e[2], depth); e[3] += seen ? 1 : 0; } else l.push([t, t, depth, seen ? 1 : 0, last ? last.toArray().map((x) => +x.toFixed(2)) : []]); };
    for (let t = from; t < T1 - 0.02; t += step) {
      const S = st.update(t, true, t); film.scene.updateMatrixWorld(); const s = st.at(t), F = S.look.isVector3 ? S.look.clone().sub(S.pos).normalize() : V3(...S.look).sub(S.pos).normalize(), right = V3(-F.z, 0, F.x).normalize(), up = V3().crossVectors(right, F), tv = Math.tan(S.fov * Math.PI / 360);
      const seen = (p) => { const v = p.clone().sub(S.pos), z = v.dot(F); if (z < 0.15 || z > 22) return false; if (Math.abs(v.dot(right)) > z * tv * 1.78 * 1.03 || Math.abs(v.dot(up)) > z * tv * 1.03) return false; const h = cast(S.pos, p, true); return !h || h[0] > v.length() - 0.3; };
      const on = free.filter((o) => shown(o.m)); for (const o of on) { o.c = (o.c ?? V3()).copy(o.m.geometry.boundingSphere.center).applyMatrix4(o.m.matrixWorld); const w = o.m.getWorldScale(w0); o.r = o.m.geometry.boundingSphere.radius * Math.max(w.x, w.y, w.z); }
      const here = [];
      for (const [k, a] of acts) {
        if (a.hid?.(t) || a.vis === false || s.hide?.includes(k) || (s.only && !s.only.includes(k))) continue; const J = a.b.J, P = (o) => o.getWorldPosition(V3()), hips = P(J.hips), chest = P(J.chest), head = P(J.headC), sc = a.sc, air = a.airs?.some((x) => t >= x.t0 && t < x.t1); if (hips.distanceTo(S.pos) > 24 || ![hips.x, hips.y, hips.z].every(Number.isFinite)) continue;
        for (const [k2, h2, s2] of here) { const d = Math.hypot(h2.x - hips.x, h2.z - hips.z); if (d < 0.3 * (sc + s2) / 1.72 && Math.abs(h2.y - hips.y) < 0.6 && seen(hips)) { last = hips; say(t, k, 'person', k2, 0.35 - d, true); } } here.push([k, hips, sc]);
        near = on.filter((o) => o.c.distanceTo(hips) < o.r + 1.4 * sc && o.r > 0.16);
        const face = V3(0, 0, 1).applyQuaternion(J.chest.getWorldQuaternion(new THREE.Quaternion()));
        // body
        for (const [n, x, y] of [['body', hips, chest], ['body', chest, head]]) { const h = cast(x, y); if (h) say(t, k, n, h[1], 0.2, seen(x) || seen(y)); }
        for (const [n, c, R] of [['belly', hips.clone().lerp(chest, 0.35), 0.1], ['chest', chest.clone().lerp(head, 0.35), 0.105], ['head', head, 0.12]]) for (let i = 0; i < 8; i++) { const q = i * Math.PI / 4, d = V3(Math.sin(q), 0, Math.cos(q)), h = cast(c, c.clone().addScaledVector(d, R * sc)); if (h && h[0] > 0.004) { say(t, k, n, h[1], R * sc - h[0] + 0.05, seen(c)); break; } }
        const lift = [];
        for (const f of ['L', 'R']) {
          const hp = P(J.hip[f]), kn = P(J.kn[f]), an = P(J.an[f]), so = J.an[f].localToWorld(V3(0, -DIM.foot, 0.02)), to = J.an[f].localToWorld(V3(0, -DIM.foot, 0.13));
          let h = cast(hp.clone().lerp(kn, 0.12), kn); if (h) say(t, k, 'thigh', h[1], 0.1, seen(kn));
          h = cast(kn, an); if (h) say(t, k, 'shin', h[1], kn.distanceTo(an) - h[0] + DIM.foot * sc, seen(kn) || seen(an)); else { h = cast(an, so); const q = cast(an.clone().add(V3(0, 0.05, 0)), to), e = Math.max(h ? an.distanceTo(so) - h[0] : 0, q ? an.clone().add(V3(0, 0.05, 0)).distanceTo(to) - q[0] : 0); if (e > 0.035) say(t, k, 'foot', (h ?? q)[1], e, seen(an)); }
          const dn = cast(so.clone().add(V3(0, 0.06, 0)), so.clone().add(V3(0, -1.6, 0))); lift.push(dn ? dn[0] - 0.06 : 9);
          const sh = P(J.sh[f]), el = P(J.el[f]), ha = P(J.hand[f]); h = cast(sh.clone().lerp(el, 0.25), el) ?? cast(el, ha); if (h) say(t, k, 'arm', h[1], 0.06, seen(ha) || seen(el));
        }
        const lo = Math.min(...lift); if (!air && lo > 0.05 && lo < 1.5 && !a.flyF && !a.seat) say(t, k, 'floats', 'over the floor', lo, seen(P(J.an.L)));
      }
    }
    return out;
  }, [+arg('step', 0.25), +arg('from', 0), +arg('to', 1e9)]);
  fs.mkdirSync('build/film/sink', { recursive: true }); fs.writeFileSync(`build/film/sink/${scene}.json`, JSON.stringify(r)); const L = []; for (const [id, l] of Object.entries(r)) for (const e of l) if (e[3] > 0 && !(/arm/.test(id) && e[1] - e[0] < 0.4)) L.push([id, ...e]);
  L.sort((x, y) => x[1] - y[1]); console.log(`== ${scene}: ${L.length} finds in the picture`); for (const e of L) console.log(`${e[1].toFixed(2)}-${e[2].toFixed(2)} ${e[0]} ${(e[3] * 100).toFixed(0)} cm, seen ${e[4]}x at ${e[5]}`);
} catch (e) { console.log(scene, 'FAILED', e.message.slice(0, 1500)); process.exitCode = 1; } finally { await b.close(); srv.close(); }
