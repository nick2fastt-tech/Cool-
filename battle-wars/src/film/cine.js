// Film look: one shader for everything (skin, hair, cloth, armour, sets) so characters and places share the same light.
// Sets carry bounced light that was worked out in advance (see bake.js); characters get a key light with soft shadows,
// two rim lights, a fill, light from the room around them, and soft contact shade from eight sky directions.
import * as THREE from 'three';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C3 = (r = 0, g = r, b = r) => new THREE.Color(r, g, b);
export const DK = 8; // sky directions for soft contact shade
const u = (value) => ({ value });
// shared by every material (same objects, so one change reaches all of them)
export const G = {
  uKeyDir: u(V3(0, 1, 0)), uKeyCol: u(C3(1)), uKeyMat: u(new THREE.Matrix4()), uKeyMap: u(null), uKeyB: u(V3(0.012, 0.0006, 0.0009)), uKeySet: u(0.2),
  uRimDir: u([V3(-1, 0.5, -1).normalize(), V3(1, 0.5, -1).normalize()]), uRimCol: u([C3(0), C3(0)]), uFillDir: u(V3(0, 0, 1)), uFillCol: u(C3(0)),
  uSH: u(Array.from({ length: 9 }, () => V3())), uEnv: u(null), uEnvI: u(1), uAmbU: u(C3(0)), uAmbD: u(C3(0)),
  uDomeMat: u(Array.from({ length: DK }, () => new THREE.Matrix4())), uDomeDir: u(Array.from({ length: DK }, () => V3(0, 1, 0))), uDomeMap: u(null), uDomeC: u(new THREE.Vector4(0, 0, 0, 2)), uAoSet: u(0.75), uAoChar: u(0.85),
  uPL: u(Array.from({ length: 5 }, () => new THREE.Vector4(0, -99, 0, 1))), uPC: u(Array.from({ length: 5 }, () => C3(0))), uNPL: u(0),
  uFogC: u(C3(0)), uFogP: u(V3(0, 0, 0)), uBakeI: u(1), uSetTint: u(C3(1)), uPass: u(0), uRes: u(new THREE.Vector2(1, 1)), uMirror: u(null), uMirI: u(0), uTime: u(0),
};

const VERT = `
#include <common>
#include <skinning_pars_vertex>
varying vec3 vWP; varying vec3 vN;
#ifdef UVS
varying vec2 vUv; uniform vec2 uRep;
#endif
#if defined(USE_COLOR) || defined(USE_COLOR_ALPHA) || defined(USE_INSTANCING_COLOR)
varying vec4 vCol;
#endif
#ifdef SET
#ifdef USE_INSTANCING
attribute vec3 iBake;
#else
attribute vec3 bake;
#endif
varying vec3 vBk;
#endif
#ifdef HAIR
attribute vec3 aTan; attribute vec3 aAux; varying vec3 vTan; varying float vRnd; uniform vec3 uSway; uniform float uT, uWind;
#endif
#ifdef CUT
varying vec3 vObj;
#endif
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  vec3 transformed = position;
  #ifdef CUT
  vObj = position;
  #endif
  #ifdef HAIR
  float fx = aAux.x * aAux.x + aAux.x * 0.25; transformed += uSway * fx; transformed += vec3(sin(uT * 1.7 + aAux.y), 0.35 * sin(uT * 2.3 + aAux.y * 1.7), cos(uT * 1.3 + aAux.y * 2.1)) * uWind * fx;
  #endif
  #include <skinning_vertex>
  vec4 w = vec4(transformed, 1.0); vec3 n = objectNormal;
  #ifdef USE_INSTANCING
  w = instanceMatrix * w; { mat3 im = mat3(instanceMatrix); n /= vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])); n = im * n; }
  #endif
  w = modelMatrix * w; vWP = w.xyz; vN = (vec4(normalMatrix * n, 0.0) * viewMatrix).xyz;
  #ifdef HAIR
  vTan = mat3(modelMatrix) * aTan; vRnd = aAux.z;
  #endif
  #ifdef UVS
  vUv = uv * uRep;
  #endif
  #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA) || defined(USE_INSTANCING_COLOR)
  vCol = vec4(1.0);
  #ifdef USE_COLOR_ALPHA
  vCol *= color;
  #elif defined(USE_COLOR)
  vCol.rgb *= color;
  #endif
  #ifdef USE_INSTANCING_COLOR
  vCol.rgb *= instanceColor.rgb;
  #endif
  #endif
  #ifdef SET
  #ifdef USE_INSTANCING
  vBk = iBake;
  #else
  vBk = bake;
  #endif
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const CUTG = `{ vec3 q = vObj; if (q.z > 0.2) {
  for (int i = 0; i < 2; i++) { vec2 d = (q.xy - uHole[i].xy) / uHole[i].zw; if (dot(d, d) < 1.0) discard; }
  float xx = q.x / uMouth.x; if (abs(xx) < 1.0) { float b = uMouth2.x + uMouth.w * xx * xx + uMouth2.y * xx; float k = sqrt(1.0 - xx * xx); if (q.y < b + uMouth.y * k && q.y > b - uMouth.z * pow(k, 1.15)) discard; } } }`;

const FRAG = `
#define DK ${DK}
varying vec3 vWP; varying vec3 vN;
uniform vec3 uBase, uEmis; uniform float uRough, uMetal, uCoat, uCoatR, uSpec, uOp, uPass, uEnvK;
uniform vec3 uKeyDir, uKeyCol, uKeyB, uFillDir, uFillCol, uAmbU, uAmbD, uFogC, uFogP, uSetTint; uniform vec3 uRimDir[2], uRimCol[2], uSH[9]; uniform mat4 uKeyMat;
uniform highp sampler2DShadow uKeyMap, uDomeMap; uniform mat4 uDomeMat[DK]; uniform vec3 uDomeDir[DK]; uniform vec4 uDomeC; uniform sampler2D uEnv; uniform float uEnvI, uAoSet, uAoChar, uKeySet, uBakeI, uMirI, uTime; uniform vec4 uPL[5]; uniform vec3 uPC[5]; uniform int uNPL; uniform vec2 uRes; uniform sampler2D uMirror;
#ifdef UVS
varying vec2 vUv;
#endif
#ifdef MAP
uniform sampler2D uMap;
#endif
#ifdef NMAP
uniform sampler2D uNor; uniform float uNorK;
#endif
#ifdef OMAP
uniform sampler2D uOrm;
#endif
#ifdef EMAP
uniform sampler2D uEmi;
#endif
#ifdef SHEEN
uniform vec3 uSheen;
#endif
#if defined(USE_COLOR) || defined(USE_COLOR_ALPHA) || defined(USE_INSTANCING_COLOR)
varying vec4 vCol;
#endif
#ifdef SET
varying vec3 vBk;
#endif
#ifdef HAIR
varying vec3 vTan; varying float vRnd; uniform vec2 uHS; uniform vec3 uHC;
#endif
#ifdef CUT
varying vec3 vObj; uniform vec4 uHole[2]; uniform vec4 uMouth; uniform vec4 uMouth2;
#endif
#ifdef EXTRA_PARS
EXTRA_PARS
#endif
float keyVis(vec3 p) {
  vec3 c = (uKeyMat * vec4(p, 1.0)).xyz; if (c.x < 0.004 || c.y < 0.004 || c.x > 0.996 || c.y > 0.996 || c.z > 1.0) return 1.0; c.z -= uKeyB.y; float r = uKeyB.z;
  float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 1.5708; vec2 d = vec2(cos(a), sin(a)) * r;
  return (texture(uKeyMap, c + vec3(d.x, d.y, 0.0)) + texture(uKeyMap, c + vec3(-d.y, d.x, 0.0)) + texture(uKeyMap, c + vec3(-d.x, -d.y, 0.0)) + texture(uKeyMap, c + vec3(d.y, -d.x, 0.0))) * 0.25;
}
float skyVis(vec3 p, vec3 n) { // share of the sky this point can see past the characters
  vec3 q0 = p - uDomeC.xyz; int nd = dot(q0, q0) > uDomeC.w * uDomeC.w ? 0 : DK; float s = 0.0, w = 0.0;
  for (int i = 0; i < nd; i++) { float k = dot(n, uDomeDir[i]) * 0.85 + 0.15; if (k <= 0.0) continue; vec3 c = (uDomeMat[i] * vec4(p, 1.0)).xyz; float v = 1.0;
    if (c.x > 0.004 && c.y > 0.004 && c.x < 0.996 && c.y < 0.996 && c.z < 1.0) { vec2 tl = vec2(float(i % 4), float(i / 4)); v = texture(uDomeMap, vec3((c.xy + tl) * vec2(0.25, 0.5), c.z - 0.0012)); } s += k * v; w += k; }
  return nd == 0 ? 1.0 : s / max(w, 1e-3);
}
vec3 shE(vec3 n) { return max(vec3(0.0), uSH[0] + uSH[1] * n.y + uSH[2] * n.z + uSH[3] * n.x + uSH[4] * (n.x * n.y) + uSH[5] * (n.y * n.z) + uSH[6] * (3.0 * n.z * n.z - 1.0) + uSH[7] * (n.x * n.z) + uSH[8] * (n.x * n.x - n.y * n.y)); }
vec3 envL(vec3 r, float rough) { vec2 q = vec2(atan(r.x, r.z) * 0.15915494 + 0.5, asin(clamp(r.y, -1.0, 1.0)) * 0.31830989 + 0.5); return textureLod(uEnv, q, sqrt(clamp(rough, 0.0, 1.0)) * 5.0).rgb; }
float p5(float x) { float a = x * x; return a * a * x; }
float ggx(vec3 N, vec3 V, vec3 L, float r) { vec3 H = normalize(L + V); float nh = max(dot(N, H), 0.0), lh = max(dot(L, H), 0.0), a = r * r, d = nh * nh * (a * a - 1.0) + 1.0; return min(a * a / (12.566 * d * d * max(0.1, lh * lh) * (r + 0.5)), 24.0); }
void main() {
  #ifdef CUT
  ${CUTG}
  #endif
  vec3 alb = uBase; float op = uOp;
  #ifdef MAP
  { vec4 t = texture2D(uMap, vUv); alb *= t.rgb; op *= t.a; }
  #ifdef ATEST
  if (op < 0.5) discard;
  #endif
  #endif
  #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA) || defined(USE_INSTANCING_COLOR)
  alb *= vCol.rgb; op *= vCol.a;
  #endif
  vec3 emi = uEmis;
  #ifdef EMAP
  emi *= texture2D(uEmi, vUv).rgb;
  #endif
  float vz = -(viewMatrix * vec4(vWP, 1.0)).z; vec3 col;
  #ifdef EXTRA_ALB
  EXTRA_ALB
  #endif
  #ifdef UNLIT
  col = alb + emi;
  #else
  vec3 V = normalize(cameraPosition - vWP), Ng = normalize(vN);
  #ifdef TWOSIDE
  if (!gl_FrontFacing) Ng = -Ng;
  #endif
  vec3 N = Ng;
  #ifdef NMAP
  { vec3 q0 = dFdx(vWP), q1 = dFdy(vWP); vec2 s0 = dFdx(vUv), s1 = dFdy(vUv); vec3 a = cross(q1, N), b = cross(N, q0); vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float d = max(dot(T, T), dot(B, B)); if (d > 0.0) { float sc = inversesqrt(d); vec3 m = texture2D(uNor, vUv).xyz * 2.0 - 1.0; m.xy *= uNorK; N = normalize(T * sc * m.x + B * sc * m.y + N * m.z); } }
  #endif
  float rough = uRough, metal = uMetal, coat = uCoat;
  #ifdef OMAP
  { vec3 o = texture2D(uOrm, vUv).rgb; coat *= o.r; rough *= o.g; metal *= o.b; }
  #endif
  #ifdef EXTRA_SURF
  EXTRA_SURF
  #endif
  rough = clamp(rough, 0.045, 1.0); float nv = max(dot(N, V), 1e-3);
  vec3 F0 = mix(vec3(0.04 * uSpec), alb, metal), dif = alb * (1.0 - metal);
  vec3 p1 = vWP + Ng * uKeyB.x; float ao = skyVis(vWP + Ng * uKeyB.x * 1.6, Ng), kv = keyVis(p1);
  vec3 spec = vec3(0.0), E;
  #ifdef SET
  E = vBk * uBakeI * uSetTint * mix(1.0, ao, uAoSet); vec3 kc = uKeyCol * uKeySet; float so = mix(1.0, ao, 0.5) * clamp(dot(vBk, vec3(0.4)) * 2.0 + 0.25, 0.0, 1.0);
  #else
  ao = mix(1.0, ao, uAoChar); E = (shE(N) * uEnvI + mix(uAmbD, uAmbU, N.y * 0.5 + 0.5)) * ao; vec3 kc = uKeyCol; float so = clamp(ao * 1.15, 0.0, 1.0);
  #endif
  float knl = dot(N, uKeyDir);
  #ifdef HAIR
  { vec3 hT = normalize(vTan + N * (vRnd - 0.5) * 0.25); vec3 Hh = normalize(uKeyDir + V); float t1 = dot(normalize(hT - N * 0.12), Hh), t2 = dot(normalize(hT + N * 0.16), Hh), s1 = pow(max(0.0, 1.0 - t1 * t1), 55.0), s2 = pow(max(0.0, 1.0 - t2 * t2), 13.0), at = smoothstep(-0.25, 0.4, knl) * mix(kv, 1.0, 0.12);
    E += kc * clamp((knl + 0.35) / 1.35, 0.0, 1.0) * mix(kv, 1.0, 0.12); spec += kc * at * (uHC * s1 * uHS.x * 0.09 * (0.5 + vRnd) + dif * s2 * uHS.y * 0.8);
    for (int i = 0; i < 2; i++) { vec3 L = uRimDir[i]; float nl = dot(N, L); vec3 H2 = normalize(L + V); float t = dot(hT, H2), s = pow(max(0.0, 1.0 - t * t), 20.0); E += uRimCol[i] * clamp((nl + 0.3) / 1.3, 0.0, 1.0) * so; spec += uRimCol[i] * smoothstep(-0.2, 0.5, nl) * s * (dif * 0.9 + uHC * 0.05 * vRnd) * so; } }
  #else
  #ifdef SKIN
  { vec3 wr = vec3(0.42, 0.17, 0.11); E += kc * pow(clamp((knl + wr) / (1.0 + wr), 0.0, 1.0), vec3(1.15)) * mix(vec3(kv), vec3(1.0), vec3(0.10, 0.03, 0.02)); }
  #else
  E += kc * max(knl, 0.0) * kv;
  #endif
  if (knl > 0.0) spec += kc * knl * kv * ggx(N, V, uKeyDir, rough) * (F0 + (1.0 - F0) * 0.02);
  #ifndef SET
  for (int i = 0; i < 2; i++) { float nl = dot(N, uRimDir[i]); if (nl > 0.0) { E += uRimCol[i] * nl * so; 
    #ifdef SKIN
    spec += uRimCol[i] * nl * so * ggx(N, V, uRimDir[i], 0.55) * 0.02; } }
    #else
    spec += uRimCol[i] * nl * so * ggx(N, V, uRimDir[i], max(rough, 0.2)) * (F0 + (1.0 - F0) * p5(1.0 - nv)); } }
    #endif
  #endif
  #endif
  #ifndef SET
  E += uFillCol * max(dot(N, uFillDir) * 0.7 + 0.3, 0.0) * so;
  #endif
  for (int i = 0; i < uNPL; i++) { vec3 d = uPL[i].xyz - vWP; float d2 = dot(d, d), rr = uPL[i].w; if (d2 < rr * rr) { float a = 1.0 - d2 / (rr * rr); vec3 L = d / sqrt(d2 + 1e-4), c = uPC[i] * a * a / (d2 + 0.08); float nl = dot(N, L); E += c * max(nl * 0.8 + 0.2, 0.0);
    #ifndef HAIR
    if (nl > 0.0) spec += c * nl * ggx(N, V, L, max(rough, 0.15)) * F0;
    #endif
  } }
  #ifdef HAIR
  col = dif * E + spec;
  #else
  // light from the room mirrored in the surface
  vec3 R = reflect(-V, N); vec4 r4 = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04); float a4 = min(r4.x * r4.x, exp2(-9.28 * nv)) * r4.x + r4.y; vec2 AB = vec2(-1.04, 1.04) * a4 + r4.zw;
  vec3 pre = envL(R, rough) * uEnvI * uEnvK * so;
  #ifdef MIRROR
  { vec2 q = gl_FragCoord.xy / uRes + (N.xz - Ng.xz) * 0.08; vec4 m = textureLod(uMirror, q, uMirB); pre = mix(pre, m.rgb, uMirI); }
  #endif
  col = dif * E + spec + pre * (F0 * AB.x + AB.y * uSpec);
  #ifdef SHEEN
  col += uSheen * E * (p5(1.0 - nv) * 0.9 + 0.06);
  #endif
  #ifdef COAT
  if (coat > 0.01) { float nc = max(dot(Ng, V), 1e-3), fc = (0.04 + 0.96 * p5(1.0 - nc)) * coat; vec3 Nc = normalize(mix(N, Ng, 0.5)), Rc = reflect(-V, Nc); vec3 cs = envL(Rc, uCoatR) * uEnvI * uEnvK * so * fc; float kn = max(dot(Nc, uKeyDir), 0.0); cs += kc * kn * kv * ggx(Nc, V, uKeyDir, max(uCoatR, 0.08)) * 0.05 * coat;
    #ifndef SET
    for (int i = 0; i < 2; i++) { float nl = max(dot(Nc, uRimDir[i]), 0.0); cs += uRimCol[i] * nl * so * ggx(Nc, V, uRimDir[i], max(uCoatR, 0.12)) * (0.05 + fc); }
    #endif
    col = col * (1.0 - fc) + cs; }
  #endif
  #endif
  #ifdef EXTRA_COL
  EXTRA_COL
  #endif
  col += emi;
  #endif
  #ifndef NOFOG
  if (uFogP.x > 0.0) { float f = 1.0 - exp(-vz * uFogP.x * exp(-max(0.0, vWP.y - uFogP.z) * uFogP.y)); col = mix(col, uFogC, clamp(f, 0.0, 1.0)); }
  #endif
  col = min(col, vec3(50.0));
  gl_FragColor = vec4(col, uPass > 0.5 ? vz * 0.01 : 1.0);
  #ifdef BLEND
  gl_FragColor.a = op;
  #endif
}`;

const BLACK = new THREE.Color(0);
// o: color, map, nmap, nk, orm, emap, emissive (Color), rough, metal, coat, coatR, sheen, set, skin, hair, cut, unlit, side, vcol, op, spec, rep, extra {pars, alb, surf, col, uniforms}
export function cine(o = {}) {
  const d = {}, U = { ...G, uBase: u(new THREE.Color(o.color ?? 0xffffff)), uEmis: u(o.emissive ? new THREE.Color().copy(o.emissive) : BLACK.clone()), uRough: u(o.rough ?? 0.6), uMetal: u(o.metal ?? 0), uCoat: u(o.coat ?? 0), uCoatR: u(o.coatR ?? 0.1), uSpec: u(o.spec ?? 1), uOp: u(o.op ?? 1), uEnvK: u(o.envK ?? 1) };
  if (o.map) { d.MAP = 1; U.uMap = u(o.map); } if (o.nmap) { d.NMAP = 1; U.uNor = u(o.nmap); U.uNorK = u(o.nk ?? 1); } if (o.orm) { d.OMAP = 1; U.uOrm = u(o.orm); } if (o.emap) { d.EMAP = 1; U.uEmi = u(o.emap); }
  if (o.map || o.nmap || o.orm || o.emap || o.uvs) { d.UVS = 1; U.uRep = u(o.rep ? new THREE.Vector2(...o.rep) : new THREE.Vector2(1, 1)); }
  if (o.sheen) { d.SHEEN = 1; U.uSheen = u(new THREE.Color().copy(o.sheen)); } if ((o.coat ?? 0) > 0) d.COAT = 1; if (o.set) d.SET = 1; if (o.skin) d.SKIN = 1; if (o.unlit) d.UNLIT = 1; if (o.nofog) d.NOFOG = 1; if (o.atest) d.ATEST = 1; if (o.side === THREE.DoubleSide) d.TWOSIDE = 1; if (o.op != null && o.op < 1 || o.blend) d.BLEND = 1;
  if (o.mirror) { d.MIRROR = 1; U.uMirB = u(o.mirror.blur ?? 1.5); }
  if (o.hair) { d.HAIR = 1; Object.assign(U, o.hair.U, { uHS: u(new THREE.Vector2(o.hair.s1 ?? 0.5, o.hair.s2 ?? 0.6)), uHC: u(new THREE.Color(o.hair.c ?? 0xffe2c0)) }); }
  if (o.cut) { d.CUT = 1; Object.assign(U, o.cut); }
  let frag = FRAG.replace('uniform sampler2D uMirror;', o.mirror ? 'uniform sampler2D uMirror; uniform float uMirB;' : 'uniform sampler2D uMirror;'), ex = o.extra; // small per-material additions
  for (const [k, n] of [['pars', 'EXTRA_PARS'], ['alb', 'EXTRA_ALB'], ['surf', 'EXTRA_SURF'], ['col', 'EXTRA_COL']]) frag = frag.replace(new RegExp(`#ifdef ${n}\\n\\s*${n}\\n\\s*#endif`), ex?.[k] ? '\n' + ex[k] + '\n' : ''); if (ex?.uniforms) Object.assign(U, ex.uniforms);
  const m = new THREE.ShaderMaterial({ defines: d, uniforms: U, vertexShader: VERT, fragmentShader: frag, side: o.side ?? THREE.FrontSide, vertexColors: !!o.vcol, depthWrite: o.depthWrite ?? !d.BLEND, polygonOffset: !!o.poly, polygonOffsetFactor: o.poly ?? 0, polygonOffsetUnits: o.poly ?? 0 });
  if (d.BLEND) { m.transparent = true; m.blending = THREE.CustomBlending; m.blendSrc = o.add ? THREE.SrcAlphaFactor : THREE.SrcAlphaFactor; m.blendDst = o.add ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = G.fast && !o.add ? THREE.OneFactor : THREE.ZeroFactor; m.blendDstAlpha = G.fast && !o.add ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor; }
  m.isCine = true; m.userData.o = o; return m;
}

// height canvas -> normal map, so relief costs one texture read
const nmCache = new Map();
export function bumpToNormal(tex, k = 2) {
  const key = tex.source.uuid + k; if (nmCache.has(key)) return nmCache.get(key); const src = tex.image, w = src.width, h = src.height, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0); const d = x.getImageData(0, 0, w, h).data, o = new Uint8ClampedArray(w * h * 4), H = (a, b) => d[((((b % h) + h) % h) * w + (((a % w) + w) % w)) * 4] / 255;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const dx = (H(i + 1, j) - H(i - 1, j)) * k, dy = (H(i, j - 1) - H(i, j + 1)) * k, l = 1 / Math.hypot(dx, dy, 1), q = (j * w + i) * 4; o[q] = (-dx * l * 0.5 + 0.5) * 255; o[q + 1] = (-dy * l * 0.5 + 0.5) * 255; o[q + 2] = (l * 0.5 + 0.5) * 255; o[q + 3] = 255; }
  x.putImageData(new ImageData(o, w, h), 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 1; nmCache.set(key, t); return t;
}

// turn an ordinary three.js material (as made by the character builders) into the film shader
const conv = new Map();
export function toCine(m, o = {}) {
  if (m.isCine || m.isShaderMaterial) return m; const key = m.uuid + (o.set ? 's' : ''); if (conv.has(key)) return conv.get(key); let r;
  const U = m.userData.U, rep = m.map?.repeat ?? m.normalMap?.repeat ?? m.bumpMap?.repeat ?? m.emissiveMap?.repeat, side = m.side;
  for (const t of [m.map, m.normalMap, m.roughnessMap, m.emissiveMap]) if (t) t.anisotropy = o.set ? 4 : 1;
  if (m.isMeshBasicMaterial) r = cine({ unlit: true, color: m.color, map: m.map, side, vcol: m.vertexColors, op: m.opacity, blend: m.transparent, set: false, rep: rep?.toArray(), depthWrite: m.depthWrite, uvs: !!m.map });
  else if (U?.uSway) r = cine({ color: m.color, vcol: true, side: THREE.DoubleSide, hair: { U, s1: U.uSpec.value.x, s2: U.uSpec.value.y, c: U.uSpecC.value } });
  else {
    const nm = m.normalMap ?? (m.bumpMap ? bumpToNormal(m.bumpMap, 0.6 * m.bumpScale + 0.2) : null), isSkin = !!U?.uHole;
    r = cine({ color: m.color, map: m.map, nmap: isSkin ? null : nm, orm: m.roughnessMap, emap: m.emissiveMap, emissive: m.emissive.clone().multiplyScalar(m.emissiveIntensity), rough: m.roughness, metal: m.metalness, coat: m.clearcoat ?? 0, coatR: m.clearcoatRoughness ?? 0.1, sheen: m.sheen > 0 ? m.sheenColor.clone().multiplyScalar(m.sheen * (isSkin ? 0.6 : 1)) : null, side, vcol: m.vertexColors, op: m.opacity, blend: m.transparent, set: o.set, skin: isSkin, cut: isSkin && U.uCut.value ? { uHole: U.uHole, uMouth: U.uMouth, uMouth2: U.uMouth2 } : null, rep: rep?.toArray(), spec: isSkin ? 0.7 : 1 });
  }
  r.userData.src = m; conv.set(key, r); return r;
}

export const depthMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: `#include <common>\n#include <skinning_pars_vertex>\nvoid main(){\n#include <beginnormal_vertex>\n#include <skinbase_vertex>\n vec3 transformed = position;\n#include <skinning_vertex>\n vec4 w = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n w = instanceMatrix * w;\n#endif\n gl_Position = projectionMatrix * viewMatrix * modelMatrix * w; }`, fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }' });
depthMat.colorWrite = false;
