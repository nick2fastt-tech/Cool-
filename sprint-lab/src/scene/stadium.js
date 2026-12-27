// The night stadium: a real 400 m oval inside a full bowl of fans, with flags,
// cypress trees, a podium and a tower on the skyline.
import {
  BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, EdgesGeometry, Float32BufferAttribute, Group, InstancedBufferAttribute,
  InstancedMesh, LatheGeometry, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry,
  SRGBColorSpace, TorusGeometry, UniformsLib, UniformsUtils, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PLATES } from '../animation/blocks.js';
import { CENTRE_X, INNER, LANE, LANES, STRAIGHT } from '../race/oval.js';
import { random } from '../race/rivals.js';
import { FLAG_CODES, FLAG_COLUMNS, flagSheet } from './flags.js';

const INK = '#17131f';
const BOWL = 56; // radius of the front of the stands
const f = (n) => n.toFixed(4);

// ---- Ground: worked out per pixel, so every line stays sharp at any distance ----
const GROUND_VERTEX = /* glsl */ `
varying vec3 vPos;
#include <common>
#include <shadowmap_pars_vertex>
void main() {
  vec3 objectNormal = vec3(0.0, 1.0, 0.0);
  vec3 transformedNormal = normalMatrix * objectNormal;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vPos = worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
  #include <shadowmap_vertex>
}`;
const GROUND_FRAGMENT = /* glsl */ `
varying vec3 vPos;
uniform float uMetres, uChute;
uniform sampler2D uDigits;
uniform vec3 uTrack, uTrackAlt, uGrass, uGrassAlt, uApron;
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
const float S = ${f(STRAIGHT)}, C = ${f(CENTRE_X)}, IN = ${f(INNER)}, L = ${f(LANE)}, WIDE = ${f(LANE * LANES)};
const float NOWHERE = 10005.0; // clear of every line, and between ten-metre ticks
// How many metres one pixel covers across the lanes, and along them.
float softX, softD;
void footprint(vec2 across) {
  vec2 a = dFdx(vPos.xz), b = dFdy(vPos.xz), along = vec2(-across.y, across.x);
  softX = max(abs(dot(a, across)) + abs(dot(b, across)), 1e-4);
  softD = max(abs(dot(a, along)) + abs(dot(b, along)), 1e-4);
}
float band(float d, float w, float soft) { return clamp((w - abs(d)) / soft + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / soft + 0.12); }
float digit(float n, vec2 uv, float lod) {
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
  return textureLod(uDigits, vec2((n + uv.x) / 10.0, uv.y), lod).r;
}
// Everything painted inside the lanes. lat: metres from the inside line. d: metres to the finish.
void lanes(float lat, float d, float d0, inout vec3 col) {
  float lane = clamp(floor(lat / L), 0.0, ${f(LANES - 1)});
  float x = lat - (lane + 0.5) * L;
  col = mix(uTrack, uTrackAlt, step(0.5, mod(lane, 2.0)));
  float line = band(mod(lat + L * 0.5, L) - L * 0.5, 0.03, softX);
  float lod = log2(max(length(dFdx(vPos.xz)), length(dFdy(vPos.xz))) * 170.0);
  // Start line, with the lane number just ahead of it.
  line = max(line, band(d - uMetres, 0.04, softD));
  float ahead = max(digit(lane + 1.0, vec2(x / 0.86 + 0.5, (uMetres - d - 0.9) / 1.35), lod), digit(lane + 1.0, vec2(x / 0.86 + 0.5, (2.6 - d) / 1.35), lod));
  line = max(line, ahead);
  // Finish: a line and a chequered strip.
  line = max(line, band(d0, 0.05, softD));
  if (d0 < -0.03 && d0 > -0.58) {
    vec2 q = vec2(lat / (L / 6.0), -d0 / 0.1834);
    float c = mod(floor(q.x) + floor(q.y), 2.0);
    col = mix(mix(vec3(0.05, 0.04, 0.07), vec3(1.0), c), vec3(0.53), clamp(max(softX, softD) * 3.0 - 0.4, 0.0, 1.0));
    line = 0.0;
  }
  // Ten-metre ticks on the lane edges.
  line = max(line, band(mod(d + 5.0, 10.0) - 5.0, 0.03, softD) * step(L * 0.5 - 0.17, abs(x)) * 0.8);
  col = mix(col, vec3(1.0), line);
}
void main() {
  vec2 p = vec2(vPos.x - C, vPos.z);
  float zc = p.y - clamp(p.y, -S, 0.0);
  float r = length(vec2(p.x, zc));
  float lat = r - IN;
  footprint(vec2(p.x, zc) / max(r, 0.01));
  // Mown stripes on the infield.
  vec3 col = mix(uGrass, uGrassAlt, smoothstep(-0.02, 0.02, sin(vPos.z * 0.45)));
  if (lat > WIDE) col = uApron;
  float edge = band(lat - WIDE - 0.05, 0.06, softX);
  bool home = p.x < 0.0;
  float d, half_ ;
  if (lat > 0.0 && lat < WIDE) {
    float rl = C + clamp(floor(lat / L), 0.0, ${f(LANES - 1)}) * L;
    if (zc < 0.0) d = S + atan(-zc, -p.x) * rl;
    else if (zc > 0.0) d = 2.0 * S + PI * rl + atan(zc, p.x) * rl;
    else d = home ? -vPos.z : 2.0 * S + PI * rl + vPos.z;
    // Races that start on the straight extension have no line on the bend.
    float mark = uChute > 0.5 && zc < 0.0 ? NOWHERE : d;
    lanes(lat, mark, home && zc >= 0.0 ? -vPos.z : NOWHERE, col);
  }
  // The straight runs on past both ends of the home straight.
  float across = 0.61 - vPos.x;
  float edgeSoft = softX;
  bool chute = across > 0.0 && across < WIDE && ((vPos.z < -S && vPos.z > -S - 27.0) || (vPos.z >= 0.0 && vPos.z < 13.0));
  if (chute) {
    vec3 c2;
    footprint(vec2(1.0, 0.0));
    lanes(across, uChute > 0.5 || vPos.z > 0.0 ? -vPos.z : NOWHERE, -vPos.z, c2);
    bool both = lat > 0.0 && lat < WIDE;
    col = both ? max(col, c2) : c2;
  }
  edge = max(edge, band(across - WIDE - 0.05, 0.06, softX) * step(-S - 27.0, vPos.z) * step(vPos.z, 13.0) * step(vPos.x, 0.0) * (zc == 0.0 ? 0.0 : 1.0));
  edge = max(edge, band(lat + 0.06, 0.07, edgeSoft));
  col = mix(col, vec3(1.0), edge);
  float shade = getShadowMask();
  col *= mix(vec3(0.52, 0.46, 0.62), vec3(1.0), smoothstep(0.25, 0.75, shade));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

function digitAtlas(font) {
  const c = document.createElement('canvas');
  c.width = 1280;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 230px ${font}`;
  for (let i = 0; i < 10; i++) g.fillText(String(i), i * 128 + 64, 138, 122);
  const t = new CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

// ---- Stands ----
/** Points round an oval at distance `r` from its spine, with outward normals. */
function ring(r) {
  const pts = [];
  const add = (x, z, nx, nz) => {
    const last = pts.at(-1);
    pts.push({ x, z, nx, nz, u: last ? last.u + Math.hypot(x - last.x, z - last.z) : 0 });
  };
  const bend = 44, straight = 16;
  for (let i = 0; i < straight; i++) add(CENTRE_X - r, -STRAIGHT + (i / straight) * STRAIGHT, -1, 0);
  for (let i = 0; i < bend; i++) { const a = (i / bend) * Math.PI; add(CENTRE_X - r * Math.cos(a), r * Math.sin(a), -Math.cos(a), Math.sin(a)); }
  for (let i = 0; i < straight; i++) add(CENTRE_X + r, -(i / straight) * STRAIGHT, 1, 0);
  for (let i = 0; i <= bend; i++) { const a = (i / bend) * Math.PI; add(CENTRE_X + r * Math.cos(a), -STRAIGHT - r * Math.sin(a), Math.cos(a), -Math.sin(a)); }
  return pts;
}
/** The bowl dips along the back straight so the skyline shows. */
const rise = (p) => 1.12 - 0.62 * Math.exp(-(((p.x - (CENTRE_X + BOWL)) / 26) ** 2)) * Math.exp(-(((p.z + STRAIGHT / 2) / 70) ** 4));

const BOARD = 0, CROWD = 1, WALL = 2, RIM = 3;
// Cross-section from the trackside board to the rim: [out, up, kind of the surface ending here].
const PROFILE = [[0, 0], [0, 1.15, BOARD], [0.5, 1.15, RIM], [0.5, 1.7, WALL], [15, 9.2, CROWD], [15, 12.4, WALL], [31, 22, CROWD], [31, 25.2, WALL], [33, 25.6, RIM], [36, 0, WALL]];

function standsGeometry() {
  const pts = ring(BOWL);
  const position = [], data = [], index = [];
  for (let k = 1; k < PROFILE.length; k++) {
    const [o0, y0] = PROFILE[k - 1], [o1, y1, kind] = PROFILE[k];
    const long = Math.hypot(o1 - o0, y1 - y0);
    const base = position.length / 3;
    for (const p of pts) {
      const h = rise(p);
      const lift = (y) => (y <= 1.7 ? y : 1.7 + (y - 1.7) * h);
      for (const [o, y, v] of [[o0, y0, 0], [o1, y1, long]]) {
        position.push(p.x + p.nx * o, lift(y), p.z + p.nz * o);
        data.push(p.u, v, kind, long);
      }
    }
    for (let i = 0; i < pts.length - 1; i++) { const a = base + i * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('info', new Float32BufferAttribute(data, 4));
  g.setIndex(index);
  return g;
}
const STANDS_VERTEX = /* glsl */ `
attribute vec4 info;
varying vec4 vInfo;
void main() { vInfo = info; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const STANDS_FRAGMENT = /* glsl */ `
varying vec4 vInfo;
uniform float uTime, uCheer;
uniform sampler2D uBoard;
uniform vec3 uInk;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 fan(float h) {
  if (h < 0.18) return vec3(1.0, 0.36, 0.5);
  if (h < 0.34) return vec3(0.22, 0.66, 0.92);
  if (h < 0.48) return vec3(1.0, 0.72, 0.16);
  if (h < 0.62) return vec3(0.98, 0.48, 0.26);
  if (h < 0.76) return vec3(0.55, 0.42, 0.9);
  if (h < 0.88) return vec3(0.27, 0.74, 0.52);
  return vec3(0.16, 0.18, 0.38);
}
void main() {
  float u = vInfo.x, v = vInfo.y, kind = floor(vInfo.z + 0.5), tall = vInfo.w;
  float px = max(fwidth(u), fwidth(v));
  vec3 cream = vec3(1.0, 0.965, 0.86);
  vec3 col = cream;
  if (kind == 0.0) {
    col = texture2D(uBoard, vec2(-u / 26.0, v / tall)).rgb;
  } else if (kind == 1.0) {
    float row = floor(v / 0.92), y = fract(v / 0.92);
    col = mix(cream, cream * vec3(0.93, 0.9, 0.88), step(0.8, y));
    float seat = u / 0.62 + mod(row, 2.0) * 0.5;
    vec2 id = vec2(floor(seat), row);
    float h = hash(id * 0.731 + 3.1), h2 = hash(id * 1.37 + 9.7);
    float aisle = step(1.4, mod(u, 16.0));
    float here = step(h, 0.62) * aisle * step(0.92, v);
    float hop = uCheer * 0.3 * max(0.0, sin(uTime * (7.0 + h2 * 4.0) + h2 * 40.0));
    vec2 q = vec2(fract(seat) - 0.5, y - hop);
    float shirt = step(abs(q.x), 0.33) * step(0.02, q.y) * step(q.y, 0.46);
    float head = step(length((q - vec2(0.0, 0.62)) * vec2(1.0, 1.25)), 0.2);
    vec3 c = fan(h2), skin = mix(vec3(0.95, 0.74, 0.58), vec3(0.42, 0.25, 0.17), hash(id + 5.5));
    // Too far to make out people: blend to flecks of colour.
    float far = clamp(px * 2.2 - 0.25, 0.0, 1.0);
    vec3 person = mix(mix(col, c, shirt), skin, head);
    person = mix(person, mix(col, c, 0.62), far);
    col = mix(col, person, here);
    col = mix(col, cream * 0.86, (1.0 - aisle) * step(0.5, y) * 0.6);
  } else if (kind == 2.0) {
    col = cream * mix(0.93, 1.0, v / tall);
    col = mix(col, cream * 0.86, step(mod(u, 16.0), max(0.12, px)));
  } else col = vec3(0.98, 0.95, 0.9);
  float ink = max(1.0 - smoothstep(0.05, 0.05 + px * 1.3, v), 1.0 - smoothstep(0.05, 0.05 + px * 1.3, tall - v));
  col = mix(col, uInk, ink * 0.92);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

function boardTexture(font) {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#1b1430';
  g.fillRect(0, 0, c.width, c.height);
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  g.font = `italic 700 74px ${font}`;
  [['SPRINT LAB', '#ff4fa0'], ['KEEP 5.0', '#ffd21f'], ['LEFT RIGHT', '#7fe3ff']].forEach(([t, col], i) => { g.fillStyle = col; g.fillText(t, (i + 0.5) * (2048 / 3), 53); });
  const t = new CanvasTexture(c);
  t.wrapS = 1000;
  t.anisotropy = 4;
  t.colorSpace = SRGBColorSpace;
  return t;
}

// ---- Sky ----
const SKY_VERTEX = 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }';
const SKY_FRAGMENT = /* glsl */ `
varying vec3 vDir;
uniform vec3 uMoon;
uniform float uTime;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// Noise that repeats every 'wide' cells sideways, so the sky joins up all the way round.
float noise(vec2 p, float wide) { vec2 i = floor(p), t = fract(p); t = t * t * (3.0 - 2.0 * t); float a = mod(i.x, wide), b = mod(i.x + 1.0, wide); return mix(mix(hash(vec2(a, i.y)), hash(vec2(b, i.y)), t.x), mix(hash(vec2(a, i.y + 1.0)), hash(vec2(b, i.y + 1.0)), t.x), t.y); }
void main() {
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  vec3 col = mix(vec3(0.012, 0.045, 0.135), vec3(0.003, 0.011, 0.04), smoothstep(0.0, 0.55, h));
  vec2 sky = vec2(atan(d.x, d.z) * 3.0, h * 6.0);
  vec2 cell = floor(sky * 26.0), in_ = fract(sky * 26.0) - 0.5;
  float s = hash(cell);
  col += step(0.985, s) * smoothstep(0.22, 0.05, length(in_)) * (0.5 + 0.5 * hash(cell + 7.0)) * vec3(0.8, 0.9, 1.0);
  float m = acos(clamp(dot(d, uMoon), -1.0, 1.0));
  vec3 e = normalize(cross(uMoon, vec3(0, 1, 0)));
  vec2 q = vec2(dot(d, e), dot(d, cross(e, uMoon))) / 0.085;
  float face = step(m, 0.085);
  float spot = smoothstep(0.48, 0.52, noise(q * 2.6 + 11.0, 99.0));
  col += vec3(0.03, 0.1, 0.17) * exp(-m * 7.0) * 0.8;
  col = mix(col, mix(vec3(0.42, 0.75, 0.87), vec3(0.2, 0.46, 0.62), spot), face);
  vec2 c = vec2(atan(d.x, d.z) / 6.2831853 * 16.0 + uTime * 0.006, sky.y * 1.9);
  float n = noise(c, 16.0) * 0.55 + noise(c * 2.0 + 4.0, 32.0) * 0.3 + noise(c * 5.0, 80.0) * 0.15;
  float bank = smoothstep(0.05, 0.3, h) * 0.07;
  float a = smoothstep(0.55 - bank, 0.57 - bank, n), b = smoothstep(0.64 - bank, 0.66 - bank, n);
  float glow = exp(-m * 5.0);
  col = mix(col, vec3(0.005, 0.014, 0.038) + vec3(0.02, 0.055, 0.09) * glow, a * 0.85);
  col = mix(col, vec3(0.002, 0.006, 0.017) + vec3(0.008, 0.024, 0.04) * glow, b * 0.85);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

// ---- Props: flat colour in two tones, as if inked ----
const PROP_VERTEX = /* glsl */ `
attribute vec3 tone;
varying vec3 vTone, vN, vAt;
uniform float uGrow;
void main() {
  vec3 p = position + normal * uGrow;
  vec3 n = normal;
  #ifdef USE_INSTANCING
    p = (instanceMatrix * vec4(p, 1.0)).xyz; n = mat3(instanceMatrix) * n;
  #endif
  vTone = tone; vN = n; vAt = p;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const PROP_FRAGMENT = /* glsl */ `
varying vec3 vTone, vN, vAt;
uniform float uGrow;
uniform vec3 uInk;
void main() {
  float l = dot(normalize(vN), normalize(vec3(-0.55, 0.75, -0.35)));
  vec3 col = vTone * mix(vec3(0.55, 0.52, 0.66), vec3(1.0), smoothstep(0.08, 0.12, l));
  col *= mix(1.0, 1.14, smoothstep(0.68, 0.72, l));
  if (uGrow > 0.0) col = uInk;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;
const propMaterial = (grow = 0, side = 0) => new ShaderMaterial({ vertexShader: PROP_VERTEX, fragmentShader: PROP_FRAGMENT, uniforms: { uGrow: { value: grow }, uInk: { value: new Color(INK) } }, side: grow ? BackSide : side });
/** Give a geometry one colour, and drop what the prop shader does not need. */
function tint(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new Color(hex);
  const n = g.attributes.position.count;
  g.setAttribute('tone', new BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
  g.deleteAttribute('uv');
  return g;
}
const inkLines = (geo, angle = 25) => new LineSegments(new EdgesGeometry(geo, angle), new LineBasicMaterial({ color: INK }));
const box = (w, h, d, x, y, z) => new BoxGeometry(w, h, d).translate(x, y, z);

/** A four-sided beam that follows a list of [x, y, z, halfWidth]. */
function beam(points) {
  const pos = [];
  const corner = ([x, y, z, w], i) => [x + (i === 0 || i === 3 ? -w : w), y, z + (i < 2 ? -w : w)];
  for (let k = 0; k < points.length - 1; k++) for (let i = 0; i < 4; i++) {
    const a = corner(points[k], i), b = corner(points[k], (i + 1) % 4), c = corner(points[k + 1], (i + 1) % 4), d = corner(points[k + 1], i);
    pos.push(...a, ...c, ...b, ...a, ...d, ...c);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function tower() {
  const H = 150;
  const spread = (t) => 30 * Math.exp(-t * 4.1) + 0.6;
  const parts = [];
  const brown = '#a9753b', dark = '#7d5228';
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 9; i++) { const t = (i / 9) * 0.4; pts.push([sx * spread(t), t * H, sz * spread(t), 6.2 * Math.exp(-t * 3.1)]); }
    parts.push(tint(beam(pts), brown));
  }
  const mast = [];
  for (let i = 0; i <= 8; i++) { const t = 0.37 + (i / 8) * 0.63; mast.push([0, t * H, 0, (spread(t) + 6 * Math.exp(-t * 3.1)) * (t > 0.95 ? 0.45 : 1)]); }
  parts.push(tint(beam(mast), brown));
  for (const [t, over, high] of [[0.17, 8.5, 5], [0.38, 4.6, 3.6], [0.9, 2.4, 3]]) { const w = (spread(t) + over) * 2; parts.push(tint(box(w, high, w, 0, t * H, 0), dark), tint(box(w * 0.9, 1.4, w * 0.9, 0, t * H + high * 0.7, 0), brown)); }
  // Arches under the first deck.
  for (const side of [0, 1, 2, 3]) parts.push(tint(new TorusGeometry(18.5, 1.5, 4, 14, Math.PI).translate(0, 2.4, 21.5).rotateY((side * Math.PI) / 2), dark));
  const geo = mergeGeometries(parts);
  const g = new Group();
  const lines = inkLines(geo, 30);
  g.add(new Mesh(geo, propMaterial(0, DoubleSide)), lines);
  return g;
}

function numberPlate(n, font) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = INK;
  g.font = `700 62px ${font}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(n), 32, 36);
  const map = new CanvasTexture(c);
  return new Mesh(new PlaneGeometry(0.42, 0.42), new MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
}

function podium(font) {
  const boxes = [box(1.9, 0.95, 1.9, 0, 0.475, 0), box(1.9, 0.65, 1.9, -1.95, 0.325, 0), box(1.9, 0.45, 1.9, 1.95, 0.225, 0)];
  const cup = new LatheGeometry([[0, 0], [0.62, 0], [0.62, 0.14], [0.2, 0.3], [0.16, 0.75], [0.5, 1], [0.92, 1.5], [1.02, 2.1], [0.9, 2.1], [0.6, 1.4], [0, 1.2]].map(([x, y]) => new Vector2(x, y)), 14).translate(0, 0.95, -2.4);
  const ears = [-1, 1].map((m) => new TorusGeometry(0.42, 0.09, 5, 12, Math.PI).rotateZ((-m * Math.PI) / 2).translate(m * 0.92, 2.5, -2.4));
  const geo = mergeGeometries([...boxes.map((b) => tint(b, '#cfd2dc')), tint(cup, '#f2b51d'), ...ears.map((e) => tint(e, '#e09a10'))]);
  const g = new Group();
  g.add(new Mesh(geo, propMaterial()), new Mesh(geo, propMaterial(0.04)), inkLines(mergeGeometries(boxes.map((b) => b.toNonIndexed()))));
  for (const [n, x, y] of [[1, 0, 0.5], [2, -1.95, 0.33], [3, 1.95, 0.23]]) g.add(numberPlate(n, font).translateX(x).translateY(y).translateZ(0.96));
  return g;
}

/** Many copies of one shape, each with its own place and size, plus an ink outline. */
function scatter(geo, spots, ink) {
  const g = new Group();
  const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0);
  for (const mat of [propMaterial(), ...(ink ? [propMaterial(ink)] : [])]) {
    const mesh = new InstancedMesh(geo, mat, spots.length);
    spots.forEach(([x, y, z, s, turn = 0, tall = s], i) => mesh.setMatrixAt(i, m.compose(new Vector3(x, y, z), q.setFromAxisAngle(up, turn), new Vector3(s, tall, s))));
    mesh.frustumCulled = false;
    g.add(mesh);
  }
  return g;
}

function cypress() {
  const rnd = random(5);
  const outline = [[0, 0.02], [0.5, 0.05], [0.9, 0.18], [1, 0.34], [0.93, 0.5], [0.72, 0.68], [0.42, 0.85], [0, 1]].map(([x, y]) => new Vector2(x * 1.45, y * 7.6 + 0.5));
  const g = new LatheGeometry(outline, 9);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 1 + (rnd() - 0.5) * 0.16; if (i % 9 && i < p.count - outline.length) { p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } }
  g.computeVertexNormals();
  const trunk = box(0.3, 0.7, 0.3, 0, 0.35, 0);
  return mergeGeometries([tint(g, '#6f8a2f'), tint(trunk, '#6b4526')]);
}

// ---- Flags ----
const FLAG_VERTEX = /* glsl */ `
attribute float which;
varying vec2 vUv; varying float vWhich, vWave;
uniform float uTime;
void main() {
  vUv = uv; vWhich = which + 0.5; // half a cell of slack, so rounding never picks a neighbour
  vec3 p = position;
  float k = (0.5 - uv.y) * 0.5 + 0.5;
  vWave = sin(uv.x * 7.0 - uTime * 3.2 + which * 2.0);
  p.z += vWave * 0.12 * k;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
}`;
const FLAG_FRAGMENT = /* glsl */ `
varying vec2 vUv; varying float vWhich, vWave;
uniform sampler2D uSheet;
uniform vec2 uGrid;
uniform vec3 uInk;
void main() {
  vec2 e = min(vUv, 1.0 - vUv) * vec2(3.0, 2.0);
  float n = floor(vWhich);
  vec2 cell = vec2(n - uGrid.x * floor((n + 0.5) / uGrid.x), floor((n + 0.5) / uGrid.x));
  vec2 uv = (cell + vec2(clamp(vUv.x, 0.02, 0.98), clamp(1.0 - vUv.y, 0.03, 0.97))) / uGrid;
  vec3 col = texture2D(uSheet, vec2(uv.x, 1.0 - uv.y)).rgb;
  col *= vWave > 0.35 ? 0.86 : 1.0;
  float px = fwidth(e.x) + 0.01;
  col = mix(uInk, col, smoothstep(0.06, 0.06 + px, min(e.x, e.y)));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

function flags(uTime) {
  const spots = [];
  for (const [out, up, gap] of [[14.86, 10.9, 9.5], [30.86, 23.7, 11]]) {
    const pts = ring(BOWL + out);
    const total = pts.at(-1).u;
    let i = 0;
    for (let u = gap / 2; u < total; u += gap) {
      while (pts[i + 1].u < u) i++;
      const a = pts[i], b = pts[i + 1], t = (u - a.u) / (b.u - a.u);
      const front = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
      const nx = a.nx + (b.nx - a.nx) * t, nz = a.nz + (b.nz - a.nz) * t;
      const h = rise({ x: front.x - nx * out, z: front.z - nz * out });
      spots.push([front.x, 1.7 + (up - 1.7) * h, front.z, Math.atan2(-nx, -nz)]);
    }
  }
  const sheet = new CanvasTexture(flagSheet());
  sheet.colorSpace = SRGBColorSpace;
  sheet.anisotropy = 4;
  const geo = new PlaneGeometry(3.6, 2.4, 8, 1);
  geo.setAttribute('which', new InstancedBufferAttribute(Float32Array.from(spots, (_, i) => (i * 7 + Math.floor(i / FLAG_CODES.length)) % FLAG_CODES.length), 1));
  const mesh = new InstancedMesh(geo, new ShaderMaterial({
    vertexShader: FLAG_VERTEX, fragmentShader: FLAG_FRAGMENT, side: DoubleSide,
    uniforms: { uTime, uSheet: { value: sheet }, uGrid: { value: new Vector2(FLAG_COLUMNS, Math.ceil(FLAG_CODES.length / FLAG_COLUMNS)) }, uInk: { value: new Color(INK) } },
  }), spots.length);
  const m = new Matrix4(), q = new Quaternion(), Y = new Vector3(0, 1, 0), one = new Vector3(1, 1, 1);
  spots.forEach(([x, y, z, yaw], i) => mesh.setMatrixAt(i, m.compose(new Vector3(x, y, z), q.setFromAxisAngle(Y, yaw), one)));
  mesh.frustumCulled = false;
  return mesh;
}

/** Starting blocks as one mesh, its foot plates where the "set" pose puts the feet. */
export function startingBlocks() {
  const metal = [box(0.05, 0.025, 0.95, 0, 0.013, -0.45)], pads = [];
  for (const p of [PLATES.left, PLATES.right]) {
    pads.push(new BoxGeometry(0.115, 0.02, 0.17).rotateX((p.tilt * Math.PI) / 180).translate(p.x, 0.085, p.z - 0.075));
    metal.push(box(0.035, 0.1, 0.03, p.x, 0.05, p.z - 0.13), box(Math.abs(p.x), 0.02, 0.03, p.x / 2, 0.012, p.z - 0.1));
  }
  const geo = mergeGeometries([...metal.map((g) => tint(g, '#a6abb8')), ...pads.map((g) => tint(g, '#2c2e36'))]);
  const group = new Group();
  group.add(new Mesh(geo, propMaterial()), inkLines(geo));
  return group;
}

export class Stadium {
  constructor(font) {
    this.group = new Group();
    this.time = { value: 0 };
    this.cheer = { value: 0.2 };
    const ink = { value: new Color(INK) };

    this.ground = Object.assign(UniformsUtils.clone(UniformsLib.lights), {
      uMetres: { value: 100 }, uChute: { value: 1 }, uDigits: { value: digitAtlas(font) },
      uTrack: { value: new Color('#b89cf0') }, uTrackAlt: { value: new Color('#af91ea') },
      uGrass: { value: new Color('#63b684') }, uGrassAlt: { value: new Color('#59aa79') }, uApron: { value: new Color('#8f78cf') },
    });
    const ground = new Mesh(new PlaneGeometry(210, 260).rotateX(-Math.PI / 2).translate(CENTRE_X, 0, -STRAIGHT / 2),
      new ShaderMaterial({ uniforms: this.ground, vertexShader: GROUND_VERTEX, fragmentShader: GROUND_FRAGMENT, lights: true }));
    ground.receiveShadow = true;

    const stands = new Mesh(standsGeometry(), new ShaderMaterial({
      vertexShader: STANDS_VERTEX, fragmentShader: STANDS_FRAGMENT, side: DoubleSide,
      uniforms: { uTime: this.time, uCheer: this.cheer, uBoard: { value: boardTexture(font) }, uInk: ink },
    }));
    const sky = new Mesh(new SphereGeometry(1, 24, 16), new ShaderMaterial({
      vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT, side: BackSide, depthWrite: false,
      uniforms: { uMoon: { value: new Vector3(0.93, 0.215, 0.12).normalize() }, uTime: this.time },
    }));
    sky.frustumCulled = false;
    sky.renderOrder = -2;

    const rnd = random(9);
    const trees = [], bushes = [];
    for (let z = -STRAIGHT - 6; z < 8; z += 7.4) trees.push([CENTRE_X + BOWL - 3.4, 0, z, 0.95 + rnd() * 0.15, rnd() * 6, 0.92 + rnd() * 0.25]);
    for (let z = -STRAIGHT; z < 0; z += 2.6) bushes.push([CENTRE_X + INNER - 1.5, 0, z, 0.34 + rnd() * 0.05, rnd() * 6, 0.2]);
    const tree = cypress();
    const landmark = tower();
    landmark.position.set(CENTRE_X + 158, 0, -STRAIGHT / 2 - 14);
    landmark.rotation.y = 0.35;
    landmark.scale.setScalar(0.74);
    const steps = podium(font);
    steps.position.set(8.5, 0, -STRAIGHT + 14);
    steps.rotation.y = -Math.PI / 2 - 0.25;
    this.clock = this.#clock(font);

    this.blocks = Array.from({ length: LANES }, startingBlocks);
    this.group.add(sky, ground, stands, flags(this.time), scatter(tree, trees, 0.1), scatter(tree, bushes, 0.16), landmark, steps, this.clock.group, ...this.blocks);
  }

  /** The yellow trackside clock by the finish. */
  #clock(font) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 192;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    const group = new Group();
    const shell = box(3.3, 1.35, 0.5, 0, 0.95, 0), feet = [box(0.25, 0.3, 0.6, -1.2, 0.15, 0), box(0.25, 0.3, 0.6, 1.2, 0.15, 0)];
    const geo = mergeGeometries([tint(shell, '#ffd21f'), ...feet.map((x) => tint(x, '#5a4a10'))]);
    const face = new Mesh(new PlaneGeometry(2.9, 1.05).translate(0, 0.95, 0.262), new MeshBasicMaterial({ map: texture }));
    group.add(new Mesh(geo, propMaterial()), inkLines(geo), face);
    group.position.set(2.6, 0, 1.2);
    group.rotation.y = -Math.PI / 2 - 0.35;
    const g = canvas.getContext('2d');
    let shown = null;
    const show = (text) => {
      if (text === shown) return;
      shown = text;
      g.fillStyle = '#140f22';
      g.fillRect(0, 0, 512, 192);
      g.fillStyle = '#ffd21f';
      g.font = `italic 700 150px ${font}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, 256, 104);
      texture.needsUpdate = true;
    };
    show('0.0');
    return { group, show };
  }

  /** Paint the start line and lane numbers for a race distance. */
  setEvent(metres, chute) {
    this.ground.uMetres.value = metres;
    this.ground.uChute.value = chute ? 1 : 0;
  }

  update(dt, cheer) {
    this.time.value += dt;
    this.cheer.value += (cheer - this.cheer.value) * Math.min(1, dt * 2);
  }
}
