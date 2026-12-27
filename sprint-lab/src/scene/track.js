// The moving strip of track in the editing studio. It scrolls at exactly the speed
// of the planted foot, so the athlete runs in place without ever sliding.
import { Color, Group, Mesh, PlaneGeometry, ShaderMaterial, UniformsLib, UniformsUtils, Vector3 } from 'three';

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
uniform float uTravel, uBlur;
uniform vec3 uTrack, uTrackAlt, uLine;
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
  float tens = floor(z / 10.0 + 0.5) * 10.0;
  line = max(line, band(z - tens, 0.025, sz) * inside);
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

export class Track {
  constructor() {
    this.group = new Group();
    this.travel = 0;
    this.uniforms = Object.assign(UniformsUtils.clone(UniformsLib.lights), {
      uTravel: { value: 0 }, uBlur: { value: 0 },
      uTrack: { value: new Color('#b81f2c') }, uTrackAlt: { value: new Color('#8f1823') }, uLine: { value: new Color('#f4f4f2') },
      uFootL: { value: new Vector3() }, uFootR: { value: new Vector3() },
    });
    const floor = new Mesh(
      new PlaneGeometry(3.8, 24).rotateX(-Math.PI / 2),
      new ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, lights: true, transparent: true }),
    );
    floor.receiveShadow = true;
    floor.renderOrder = -1;
    this.group.add(floor);
  }

  advance(metres, dt, feet) {
    this.travel += metres;
    this.uniforms.uTravel.value = this.travel % 10;
    this.uniforms.uBlur.value = dt > 0 ? Math.min(0.5, (metres / dt) * 0.0042) : this.uniforms.uBlur.value * 0.5;
    this.uniforms.uFootL.value.set(...feet.left);
    this.uniforms.uFootR.value.set(...feet.right);
  }
}
