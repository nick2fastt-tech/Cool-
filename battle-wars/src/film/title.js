// The show title as real 3D letters.
import * as THREE from 'three';
import { GLYPHS } from '../hd/bangers.js';
import { prop } from './setb.js';
import { plain } from './mats.js';
import { L } from './engine.js';
GLYPHS["'"] ??= { w: 0.13, c: [['M', 0.055, 0.44], ['L', 0.075, 0.72], ['L', 0.185, 0.735], ['L', 0.12, 0.45], ['L', 0.055, 0.44]] };
export function letters(text, size = 1, o = {}) {
  const G = new THREE.Group(), list = [], face = o.face ?? plain(0xffc63a, { rough: 0.22, metal: 0.5, coat: 1, set: false }), side = o.side ?? plain(0x123a9c, { rough: 0.3, metal: 0.3, coat: 1, set: false }); let x = 0;
  for (const ch of text) { if (ch === ' ') { x += 0.26; continue; } const gl = GLYPHS[ch], sp = new THREE.ShapePath(); let first = true; for (const c of gl.c) { if (c[0] === 'M') { sp.moveTo(c[1], c[2]); first = false; } else if (c[0] === 'L') sp.lineTo(c[1], c[2]); else if (c[0] === 'Q') sp.quadraticCurveTo(c[1], c[2], c[3], c[4]); } void first; let shapes = sp.toShapes(false); if (!shapes.length || Math.abs(THREE.ShapeUtils.area(shapes[0].getPoints(6))) < 0.01) shapes = sp.toShapes(true); const g = new THREE.ExtrudeGeometry(shapes, { depth: o.depth ?? 0.16, bevelEnabled: true, bevelSize: 0.014, bevelThickness: 0.02, bevelSegments: 4, curveSegments: 6 }), cx = gl.w / 2; g.translate(-cx - 0.02, 0, -(o.depth ?? 0.16) / 2); const p = new THREE.Group(), m = prop(() => {}, {}); m.add(new THREE.Mesh(g, [face, side])); m.traverse((q) => { if (q.isMesh) { q.layers.set(o.layer ?? L.FG); q.layers.enable(L.CAST); q.layers.enable(L.CASTD); q.frustumCulled = false; } }); p.add(m); p.position.x = x + cx; p.userData.x = x + cx; G.add(p); list.push(p); x += gl.w + (o.gap ?? 0.035); }
  for (const p of list) { p.position.x = (p.userData.x - x / 2) * size; p.userData.x = p.position.x; p.children[0].scale.setScalar(size); } G.userData.list = list; G.userData.w = x * size; return G;
}
