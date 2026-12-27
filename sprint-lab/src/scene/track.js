// The moving strip of track under the athlete. It scrolls at exactly the speed
// of the planted foot, so the athlete runs in place without ever sliding.
import { BoxGeometry, CanvasTexture, Color, EdgesGeometry, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, UniformsLib, UniformsUtils, Vector3 } from 'three';
import { PLATES } from '../animation/blocks.js';

const VERTEX = /* glsl */ `
varying vec3 vPos;
#include <common>
#include <shadowmap_pars_vertex>
void main() {
  vec3 objectNormal = vec3(0.0, 1.0, 0.0);
  vec3 transformedNormal = normalMatrix * objectNormal;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vPos = worldPosition.xyz;
  vec4 mvPosition = viewMatrix * worldPosition;
  gl_Position = projectionMatrix * mvPosition;
  #include <shadowmap_vertex>
}
`;
const FRAGMENT = /* glsl */ `
varying vec3 vPos;
uniform float uTravel, uBlur, uFinish, uStart;
uniform vec3 uTrack, uTrackAlt, uLine;
uniform sampler2D uDigits;
uniform vec3 uFootL, uFootR;
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
// Soft-edged band; "soft" covers both pixel size and motion blur.
float band(float d, float halfWidth, float soft) { return clamp((halfWidth - abs(d)) / soft + 0.5, 0.0, 1.0) * min(1.0, 2.0 * halfWidth / soft + 0.15); }
float repeat(float z, float every) { return z - every * floor(z / every + 0.5); }

// Texture detail comes from the ground position, which is smooth where the digit cells are not.
float digit(float n, vec2 uv) {
  if (uv.y < 0.0 || uv.y > 1.0) return 0.0;
  vec2 across = dFdx(vPos.xz) / vec2(2.6, 0.78), along = dFdy(vPos.xz) / vec2(2.6, 0.78);
  return textureGrad(uDigits, vec2((n + uv.x) / 10.0, uv.y), across, along).r;
}

void main() {
  float z = vPos.z + uTravel;
  float x = vPos.x;
  float sx = fwidth(x) + 0.002;
  float sz = fwidth(vPos.z) + 0.002 + uBlur;
  float lane = abs(x) < 0.61 ? 0.0 : 1.0;
  vec3 col = mix(uTrack, uTrackAlt, lane);
  float grain = hash(floor(vec2(x, z) / 0.012)) - 0.5;
  col *= 1.0 + grain * 0.13 * clamp(1.0 - (fwidth(vPos.z) + uBlur) * 45.0, 0.0, 1.0);

  float line = 0.0;
  line = max(line, band(abs(x) - 0.635, 0.025, sx));
  line = max(line, band(abs(x) - 1.855, 0.025, sx));
  // A tick every metre and a full line every ten.
  float edge = step(abs(abs(x) - 0.55), 0.06);
  line = max(line, band(repeat(z, 1.0), 0.02, sz) * edge * 0.75);
  float inside = step(abs(x), 0.61);
  bool race = uFinish > 0.0;
  float tens = floor(z / 10.0 + 0.5) * 10.0;
  bool marked = !race || (tens > 0.5 && tens < uFinish - 0.5);
  if (marked) line = max(line, band(z - tens, 0.025, sz) * inside);

  // Distance painted on the lane before each ten-metre line.
  float next = ceil((z - 0.05) / 10.0) * 10.0;
  if (race && next > 0.5 && next < uFinish + 0.5 && inside > 0.0) {
    float n = floor(next + 0.5);
    float count = n >= 100.0 ? 3.0 : 2.0;
    vec2 uv = vec2((-x / 0.26) + count * 0.5, (z - next + 1.05) / 0.78);
    float i = floor(uv.x);
    if (i >= 0.0 && i < count) {
      float place = pow(10.0, count - 1.0 - i);
      float v = floor(mod(floor(n / place + 0.001), 10.0));
      line = max(line, digit(v, vec2(fract(uv.x), uv.y)) * clamp(1.2 - uBlur * 3.0, 0.25, 1.0));
    }
  }
  if (race) {
    line = max(line, band(z - uStart, 0.03, sz) * inside);
    // Chequered finish.
    float f = z - uFinish;
    if (abs(x) < 1.83 && f > -0.02 && f < 0.42) {
      float c = mod(floor(x / 0.1525) + floor(f / 0.14), 2.0);
      col = mix(vec3(0.02), vec3(0.95), c);
      line = 0.0;
    }
  }
  col = mix(col, uLine, line);

  float shade = 1.0;
  vec2 l = (vPos.xz - uFootL.xy) / vec2(0.075, 0.17), r = (vPos.xz - uFootR.xy) / vec2(0.075, 0.17);
  shade -= 0.5 * exp(-dot(l, l)) * uFootL.z;
  shade -= 0.5 * exp(-dot(r, r)) * uFootR.z;
  col *= shade * mix(0.42, 1.0, smoothstep(0.2, 0.8, getShadowMask()));

  // Light pools round the athlete and falls away into the dark studio.
  float pool = exp(-dot(vPos.xz, vPos.xz * vec2(0.17, 0.045)));
  col *= 0.35 + 0.75 * pool;
  float a = (1.0 - smoothstep(4.5, 12.0, abs(vPos.z))) * (1.0 - smoothstep(1.88, 1.9, abs(x)));
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}
`;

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

export class Track {
  constructor(font) {
    this.group = new Group();
    this.travel = 0;
    this.uniforms = Object.assign(UniformsUtils.clone(UniformsLib.lights), {
      uTravel: { value: 0 }, uBlur: { value: 0 }, uFinish: { value: 0 }, uStart: { value: 0 },
      uTrack: { value: new Color('#b81f2c') }, uTrackAlt: { value: new Color('#8f1823') }, uLine: { value: new Color('#f4f4f2') },
      uDigits: { value: digitAtlas(font) },
      uFootL: { value: new Vector3() }, uFootR: { value: new Vector3() },
    });
    const floor = new Mesh(
      new PlaneGeometry(3.8, 24).rotateX(-Math.PI / 2),
      new ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, lights: true, transparent: true }),
    );
    floor.receiveShadow = true;
    floor.renderOrder = -1;
    this.group.add(floor);
    this.blocks = this.#startingBlocks();
    this.blocks.visible = false;
    this.group.add(this.blocks);
  }

  #startingBlocks() {
    const g = new Group();
    const metal = new MeshBasicMaterial({ color: '#8d939f' });
    const pad = new MeshBasicMaterial({ color: '#26282e' });
    const ink = new LineBasicMaterial({ color: '#0a0a0d' });
    const add = (geo, mat, place) => {
      const m = new Mesh(geo, mat);
      place(m);
      m.castShadow = true;
      m.add(new LineSegments(new EdgesGeometry(geo), ink));
      g.add(m);
    };
    add(new BoxGeometry(0.05, 0.025, 0.95), metal, (m) => m.position.set(0, 0.013, -0.45));
    for (const p of [PLATES.left, PLATES.right]) {
      add(new BoxGeometry(0.115, 0.02, 0.17), pad, (m) => {
        m.position.set(p.x, 0.085, p.z - 0.075);
        m.rotation.x = (p.tilt * Math.PI) / 180;
      });
      add(new BoxGeometry(0.035, 0.1, 0.03), metal, (m) => m.position.set(p.x, 0.05, p.z - 0.13));
      add(new BoxGeometry(Math.abs(p.x), 0.02, 0.03), metal, (m) => m.position.set(p.x / 2, 0.012, p.z - 0.1));
    }
    return g;
  }

  /** Lay out a race with its start line at the hands and finish at `metres`. */
  setRace(metres, startLine) {
    this.uniforms.uFinish.value = metres ?? 0;
    this.uniforms.uStart.value = 0;
    this.offset = metres ? -startLine : 0;
    this.travel = 0;
    this.blocks.visible = Boolean(metres);
  }

  advance(metres, dt, feet) {
    this.travel += metres;
    const loop = this.uniforms.uFinish.value ? this.travel + this.offset : this.travel % 10;
    this.uniforms.uTravel.value = loop;
    this.uniforms.uBlur.value = dt > 0 ? Math.min(0.5, (metres / dt) * 0.0042) : this.uniforms.uBlur.value * 0.5;
    this.blocks.position.z = -this.travel;
    this.blocks.visible = this.uniforms.uFinish.value > 0 && this.travel < 11;
    this.uniforms.uFootL.value.set(...feet.left);
    this.uniforms.uFootR.value.set(...feet.right);
  }
}
