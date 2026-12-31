// Tires for buses, trucks and fire engines: thick rubber with grooves on a steel rim with hand holes, ten nuts and a cap. Near ones turn, far ones are part of the body, so there is no distance without tires.
import * as THREE from 'three';
export const BIG = new Set(['bus', 'school', 'truck', 'engine']);
const R0 = .48, TAU = Math.PI * 2;
/** [radius, how far out (minus is outside), material, light in the corner]. 160: rubber, 250: the painted side (see BW) */
const FINE = [[.30, .13, 160, 90], [.42, .15, 160, 150], [.47, .13, 160, 200], [.48, .10, 160, 235], [.48, .058, 160, 235], [.469, .052, 160, 70], [.469, .040, 160, 70], [.48, .034, 160, 235], [.48, -.034, 160, 235], [.469, -.040, 160, 70], [.469, -.052, 160, 70], [.48, -.058, 160, 235], [.48, -.10, 160, 235], [.468, -.132, 160, 235], [.468, -.132, 250, 235], [.42, -.152, 250, 240], [.33, -.148, 250, 230], [.292, -.128, 250, 190], [.287, -.142, 250, 255], [.270, -.138, 250, 250], [.262, -.078, 250, 120], [.205, -.066, 250, 215], [.160, -.060, 250, 170], [.153, -.100, 250, 235], [.088, -.106, 250, 215], [.080, -.146, 250, 255], [.0, -.156, 250, 255]];
const FAR = [[.44, .12, 160, 150], [.48, .10, 160, 220], [.48, -.10, 160, 235], [.455, -.14, 160, 235], [.455, -.14, 250, 235], [.0, -.13, 250, 240]];
const cache = new Map();
function wheel(seg, fine) {
  const k = seg + (fine ? 'f' : ''); if (cache.has(k)) return cache.get(k); const L = fine ? FINE : FAR, P = [], N = [], K = [], A = [], I = [], n = L.length;
  for (let j = 0; j < n; j++) { const [r, z, m, a] = L[j], p = L[Math.max(0, j - 1)], q = L[Math.min(n - 1, j + 1)]; /* outside is -z: the outline runs from the back over the tread to the front */ let nr = p[1] - q[1], nz = q[0] - p[0]; const l = Math.hypot(nr, nz) || 1; nr /= l; nz /= l; if (r === 0) { nr = 0; nz = -1; } for (let i = 0; i <= seg; i++) { const t = i / seg * TAU, u = Math.cos(t), v = Math.sin(t); P.push(u * r, v * r, z); N.push(u * nr, v * nr, nz); K.push(u * r / R0 * .5 + .5, v * r / R0 * .5 + .5); A.push(m, a); } }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; if (L[j + 1][0] > 0) I.push(a, b, b + 1, a, b + 1, a + 1); else I.push(a, b, a + 1); }
  const w = { P, N, K, A, I, n: P.length / 3 }; cache.set(k, w); return w;
}
const S16 = x => Math.max(0, Math.min(65535, Math.round(x * 65535)));
/** one wheel for those that turn; outside is -z */
export function bigWheel(seg = 30) { const w = wheel(seg, true), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(w.P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(w.N), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(w.K.map(S16)), 2, true)); g.setAttribute('aM', new THREE.BufferAttribute(new Uint8Array(w.A), 2, true)); g.setIndex(w.I); return g; }
/** puts four of them on a body that stands still or is far away */
export function onBody(g, c, seg, fine) {
  const w = wheel(seg, fine), k = c.R / R0, a = g.attributes, v = a.position.count, m = w.n * 4, J = (o, T, d) => { const q = new T((v + m) * d); q.set(o.array); return q; }, P = J(a.position, Float32Array, 3), N = J(a.normal, Int8Array, 4), K = J(a.uv, Uint16Array, 2), A = J(a.aM, Uint8Array, 2), i0 = g.index.array, I = new Uint16Array(i0.length + w.I.length * 4); I.set(i0); let o = v, q = i0.length;
  for (const x of [c.wf, c.wr]) for (const s of [1, -1]) { for (let i = 0; i < w.n; i++) { const e = o + i, h = -s; P[e * 3] = w.P[i * 3] * k * h + x; P[e * 3 + 1] = w.P[i * 3 + 1] * k + c.R; P[e * 3 + 2] = w.P[i * 3 + 2] * k * h + s * c.tw; N[e * 4] = w.N[i * 3] * 127 * h; N[e * 4 + 1] = w.N[i * 3 + 1] * 127; N[e * 4 + 2] = w.N[i * 3 + 2] * 127 * h; K[e * 2] = S16(w.K[i * 2]); K[e * 2 + 1] = S16(w.K[i * 2 + 1]); A[e * 2] = w.A[i * 2]; A[e * 2 + 1] = w.A[i * 2 + 1]; } for (const t of w.I) I[q++] = t + o; o += w.n; }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(P, 3)); r.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); r.setAttribute('uv', new THREE.BufferAttribute(K, 2, true)); r.setAttribute('aM', new THREE.BufferAttribute(A, 2, true)); r.setIndex(new THREE.BufferAttribute(I, 1)); r.computeBoundingSphere(); return r;
}
/** the side of such a wheel. rgb and whether it is steel */
export const BW = `
vec4 bw_(vec2 u){ vec2 q=u*2.-1.; float r=length(q),a=atan(q.y,q.x)*1.5915494,w=min(fwidth(r)*.8+.004,.2); float c=(fract(a)-.5)*.6283185; /* ten times around */
 if(r>.605){ float g=smoothstep(.012+w,.0,abs(r-.665))+smoothstep(.010+w,.0,abs(r-.86)); return vec4(vec3(.034,.033,.032)*(1.-.45*min(g,1.))+.012*smoothstep(.80,.98,r),0.); }
 float hole=smoothstep(.052+w,.052-w,length(vec2(r-.468,c*r))),nut=smoothstep(.030+w,.030-w,length(vec2(r-.262,c*r))),ring=smoothstep(.014+w,.0,abs(r-.335))+smoothstep(.016+w,.0,abs(r-.178)); vec3 k=vec3(.56,.57,.58)*(.86+.14*smoothstep(.3,.6,r)); k*=1.-.62*min(ring,1.); k=mix(k,vec3(.80,.81,.82),nut*.85); k*=1.-.35*smoothstep(.055,.034,length(vec2(r-.262,c*r)))*(1.-nut); if(r<.165) k=vec3(.70,.71,.73); return vec4(mix(k,vec3(.012),hole),hole>.5?0.:1.); }`;
