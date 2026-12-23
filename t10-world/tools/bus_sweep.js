// Drives every bus route once in thought and lists what stands in the way: [removed, moved]. Run in the page (dry), the answer goes into assets/world/bus.json as "rm" and "mv".
const B = G.buses, it = G.items, rm = new Map(), mv = new Map(), keep = new Map(), a = {}, q = {}, HL = 6.05, HW = 1.275;
for (const R of B.routes) for (let s = 0; s < R.len; s += .8) {
  B.pos(R, s, a); B.pos(R, s - 6.3, q); const dx = a.x - q.x, dz = a.z - q.z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, nx = -uz, nz = ux, cx = q.x + ux * 2.95, cz = q.z + uz * 2.95;
  for (const e of [...it.near(cx, cz, 9.5)]) {
    const t = it.types[e.type], x = e.x - cx, z = e.z - cz, u = x * ux + z * uz, v = x * nx + z * nz; if (e.kind === 'car') { const al = Math.abs(Math.cos(e.ry) * ux - Math.sin(e.ry) * uz), be = Math.sqrt(Math.max(0, 1 - al * al)), L = t.box[0], W = t.box[1]; if (Math.abs(u) < HL + L * al + W * be && Math.abs(v) < HW + L * be + W * al + .06) { rm.set(e.id, [e.id, e.x, e.z]); it.remove(e); } continue; }
    const r = (t.col ? t.col.r * e.s : t.box ? Math.min(...t.box) : .05) + .22, D = HW + r; if (Math.abs(u) > HL + r || Math.abs(v) > D) continue; if (!['signal', 'pole', 'lamp', 'sign'].includes(e.kind)) { rm.set(e.id, [e.id, e.x, e.z]); it.remove(e); continue; }
    if (!keep.has(e.id)) keep.set(e.id, [e.x, e.z]); const d = (v < 0 ? -D : D) - v; e.x += nx * d; e.z += nz * d; it.moved(e); mv.set(e.id, e);
  }
}
const f = v => +v.toFixed(2); return JSON.stringify({ rm: [...rm.values()].map(([i, x, z]) => [i, f(x), f(z)]), mv: [...mv.values()].map(e => [e.id, ...keep.get(e.id).map(f), f(e.x), f(e.z)]) });
