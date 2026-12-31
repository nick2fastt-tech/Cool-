// The show title as real 3D letters.
import * as THREE from 'three';
import { GLYPHS } from '../hd/bangers.js';
import { prop } from './setb.js';
import { plain } from './mats.js';
import { L } from './engine.js';
GLYPHS["'"] ??= { w: 0.13, c: [['M', 0.055, 0.44], ['L', 0.075, 0.72], ['L', 0.185, 0.735], ['L', 0.12, 0.45], ['L', 0.055, 0.44]] };
// the figures of the year, in the same fat hand
GLYPHS['0'] ??= { w: GLYPHS.O.w * 0.9, c: GLYPHS.O.c.map((q) => q.map((v, i) => (i % 2 && typeof v === 'number' ? v * 0.9 : v))) };
GLYPHS['2'] ??= { w: 0.47, c: [['M', 0.02, 0], ['L', 0.45, 0], ['L', 0.46, 0.165], ['L', 0.25, 0.155], ['Q', 0.455, 0.33, 0.455, 0.52], ['Q', 0.455, 0.74, 0.245, 0.74], ['Q', 0.05, 0.74, 0.03, 0.5], ['L', 0.195, 0.475], ['Q', 0.2, 0.585, 0.243, 0.585], ['Q', 0.285, 0.585, 0.285, 0.51], ['Q', 0.285, 0.4, 0.02, 0.15], ['L', 0.02, 0]] };
GLYPHS['7'] ??= { w: 0.45, c: [['M', 0.03, 0.73], ['L', 0.455, 0.745], ['L', 0.45, 0.59], ['Q', 0.31, 0.3, 0.27, -0.005], ['L', 0.085, 0.005], ['Q', 0.13, 0.32, 0.255, 0.575], ['L', 0.025, 0.565], ['L', 0.03, 0.73]] };
export function letters(text, size = 1, o = {}) {
  const G = new THREE.Group(), list = [], face = o.face ?? plain(0xffc63a, { rough: 0.22, metal: 0.5, coat: 1, set: false }), side = o.side ?? plain(0x123a9c, { rough: 0.3, metal: 0.3, coat: 1, set: false }); let x = 0;
  for (const ch of text) { if (ch === ' ') { x += 0.26; continue; } const gl = GLYPHS[ch], sp = new THREE.ShapePath(); let first = true; for (const c of gl.c) { if (c[0] === 'M') { sp.moveTo(c[1], c[2]); first = false; } else if (c[0] === 'L') sp.lineTo(c[1], c[2]); else if (c[0] === 'Q') sp.quadraticCurveTo(c[1], c[2], c[3], c[4]); } void first; let shapes = sp.toShapes(false); if (!shapes.length || Math.abs(THREE.ShapeUtils.area(shapes[0].getPoints(6))) < 0.01) shapes = sp.toShapes(true); const g = new THREE.ExtrudeGeometry(shapes, { depth: o.depth ?? 0.16, bevelEnabled: true, bevelSize: 0.014, bevelThickness: 0.02, bevelSegments: 4, curveSegments: 6 }), cx = gl.w / 2; g.translate(-cx - 0.02, 0, -(o.depth ?? 0.16) / 2); const p = new THREE.Group(), m = prop(() => {}, {}); m.add(new THREE.Mesh(g, [face, side])); m.traverse((q) => { if (q.isMesh) { q.layers.set(o.layer ?? L.FG); q.layers.enable(L.CAST); q.layers.enable(L.CASTD); q.frustumCulled = false; } }); p.add(m); p.position.x = x + cx; p.userData.x = x + cx; G.add(p); list.push(p); x += gl.w + (o.gap ?? 0.035); }
  for (const p of list) { p.position.x = (p.userData.x - x / 2) * size; p.userData.x = p.position.x; p.children[0].scale.setScalar(size); } G.userData.list = list; G.userData.w = x * size; return G;
}
