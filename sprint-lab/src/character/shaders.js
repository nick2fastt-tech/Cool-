// Cel shading, ink outlines and everything painted onto the athlete.
//
// Garments are not textures. Each is a signed function of the vertex's rest
// position (positive = covered), evaluated per pixel. That gives razor-sharp
// hems at any zoom, lets one body wear any cut, and means fabric moves exactly
// with the muscle under it, so it cannot clip through the body.

export const TOPS = ['singlet', 'suit', 'tee', 'long'];
export const BOTTOMS = ['shorts', 'half', 'full'];
export const DESIGNS = ['solid', 'contour', 'panel', 'sash', 'chevron', 'hoops', 'split', 'halftone'];
export const SOCKS = ['none', 'ankle', 'crew', 'knee'];

const COVERAGE = /* glsl */ `
uniform int uTop, uBottom, uSock;
uniform float uHeadband;
const vec3 SHOULDER = vec3(0.182, 1.452, -0.015);
const vec3 ARM_DIR = vec3(0.642788, -0.766044, 0.0);

float along(vec3 p) { return dot(vec3(abs(p.x), p.yz) - SHOULDER, ARM_DIR); }

// Everything below returns metres inside (+) or outside (-) the garment.
float topCover(vec3 p, float arm) {
  float ax = abs(p.x);
  float front = smoothstep(-0.02, 0.03, p.z);
  float d = min(p.y - 1.0, 1.56 - p.y);
  if (uTop == 3) {
    d = min(d, 1.532 + 0.12 * p.z - p.y);
    if (arm > 0.5) d = min(d, 0.545 - along(p));
    return d;
  }
  float deep = uTop == 0 ? mix(0.055, 0.105, front) : mix(0.036, 0.058, front);
  float wide = uTop == 0 ? 0.08 : 0.076;
  d = min(d, (length(vec2(ax / wide, min(p.y - 1.512, 0.0) / deep)) - 1.0) * min(wide, deep));
  if (uTop == 2) {
    if (arm > 0.5) d = min(d, 0.155 - along(p));
  } else if (uTop == 0) {
    float strap = mix(0.21, mix(0.088, 0.118, front), smoothstep(1.295, 1.425, p.y));
    d = min(d, strap - ax);
    d = min(d, (0.42 - arm) * 0.07);
  } else {
    d = min(d, (0.62 - arm) * 0.07);
  }
  return d;
}

float bottomCover(vec3 p, float arm) {
  if (arm > 0.3) return -1.0;
  float hem = uBottom == 1 ? 0.6 : uBottom == 2 ? 0.135 : 0.82;
  return min(p.y - hem, 1.045 - p.y);
}

float sockCover(vec3 p) {
  if (uSock == 0) return -1.0;
  return (uSock == 1 ? 0.142 : uSock == 2 ? 0.235 : 0.435) - p.y;
}

float bandCover(vec3 p) {
  if (uHeadband < 0.5) return -1.0;
  return 0.0135 - abs(p.y - 1.737 - 0.1 * p.z);
}
`;

const DESIGN = /* glsl */ `
uniform int uDesign;
// How far inside the accent-coloured artwork this point is (+ = accent).
float artwork(vec3 p, float arm) {
  float ax = abs(p.x);
  bool legs = p.y < 0.99 && arm < 0.3;
  if (uDesign == 1) {
    // Flowing contour lines crossing on the chest and wrapping the thighs.
    if (arm > 0.3) return 0.004 - abs(along(p) - 0.12);
    if (legs) {
      float a = abs(ax - 0.045 - 0.95 * abs(p.y - 0.86)) * 0.72;
      return 0.0055 - min(a, abs(p.y - 0.665 - 0.35 * (ax - 0.1)));
    }
    float c = (p.y - 1.3) / 0.13;
    float x = 0.008 + 0.075 * abs(c) + 0.03 * c * c;
    return 0.0055 - abs(ax - x) * 0.8;
  }
  if (uDesign == 2) {
    if (arm > 0.3) return 0.018 - abs(p.z - SHOULDER.z);
    return legs ? min(ax - 0.1, 0.024 - abs(p.z + 0.004)) : min(ax - 0.085, 0.05 - abs(p.z + 0.01));
  }
  if (uDesign == 3) {
    if (legs || arm > 0.3) return -1.0;
    float s = dot(p.xy - vec2(0.0, 1.27), normalize(vec2(-0.62, 1.0)));
    return max(0.03 - abs(s), 0.006 - abs(s - 0.047));
  }
  if (uDesign == 4) {
    if (legs) return 0.014 - abs(p.y - 0.7 - 0.35 * (ax - 0.1));
    if (arm > 0.3) return -1.0;
    float v = p.y - 1.225 - 0.62 * ax;
    return max(max(0.021 - abs(v), 0.0085 - abs(v + 0.047)), 0.0045 - abs(v + 0.073)) * 0.85;
  }
  if (uDesign == 5) {
    if (arm > 0.3) return 0.016 - abs(mod(along(p), 0.075) - 0.0375);
    if (legs) return 0.012 - abs(p.y - 0.69 - 0.3 * (ax - 0.1));
    return 0.0165 - abs(mod(p.y - 1.02, 0.076) - 0.038);
  }
  if (uDesign == 6) return p.x;
  if (uDesign == 7) {
    float h = arm > 0.3 ? 1.0 - smoothstep(0.0, 0.5, along(p)) : legs ? smoothstep(0.98, 0.66, p.y) : smoothstep(1.34, 1.0, p.y);
    vec2 g = vec2(p.x + p.z * 0.9, p.y) * mat2(0.7071, -0.7071, 0.7071, 0.7071) / 0.0165;
    return (h * 0.74 - length(fract(g) - 0.5)) * 0.0165;
  }
  return -1.0;
}
`;

const PAINT_UTILS = /* glsl */ `
// Signed fields are in metres, so one pixel's size on the body antialiases all.
float px;
float fill(float d) { return clamp(d / px + 0.5, 0.0, 1.0); }
// Ink line of at least one pixel along the edge of a signed field.
float ink(float d, float half_) { float h = max(half_, px * 0.35); return 1.0 - smoothstep(h, h + px * 0.8, abs(d)); }
`;

const FACE = /* glsl */ `
uniform vec3 uHairColor, uEyeColor;
uniform float uBlink, uEffort;
uniform vec2 uGaze;
uniform int uHair;

float hairline(vec3 p) {
  float ax = abs(p.x);
  float front = 1.752 - 0.004 * smoothstep(0.03, 0.055, ax);
  float side = mix(1.655, 1.7, smoothstep(-0.03, 0.0, p.z));
  float temple = mix(side, front, smoothstep(0.022, 0.056, p.z));
  return p.y - mix(1.625, temple, smoothstep(-0.07, -0.02, p.z));
}

vec3 face(vec3 col, vec3 p, vec3 n) {
  float ax = abs(p.x);
  if (uHair != 0) {
    float h = hairline(p);
    if (ax < 0.0775 || p.y > 1.71) col = mix(col, mix(col * 0.55, uHairColor, 0.8), smoothstep(-0.002, 0.0045, h));
  }
  if (p.z < 0.03) {
    // A darker hollow gives the ear its fold.
    vec2 e = (p.yz - vec2(1.679, -0.006)) / vec2(0.017, 0.009);
    if (ax > 0.079) col *= mix(0.74, 1.0, smoothstep(0.7, 1.0, length(e)));
    return col;
  }
  // Lips
  float smile = 0.0016 * (ax / 0.02) * (ax / 0.02);
  float lip = 1.0 - length(vec2(ax / 0.0225, (p.y - 1.6215 - smile * 0.5) / 0.0098));
  col = mix(col, col * vec3(0.84, 0.62, 0.62), fill(lip * 0.008));
  float mouth = 0.0205 - ax;
  float open = 0.0011 + uEffort * 0.0022 * (1.0 - (ax * ax) / 0.00042);
  col = mix(col, vec3(0.09, 0.035, 0.035), fill(min(mouth, open - abs(p.y - 1.6222 - smile))));
  // Nostrils
  col = mix(col, col * 0.4, fill(0.0028 - length((vec2(ax, p.y) - vec2(0.0078, 1.6487)) * vec2(0.7, 1.35))));
  // Eyes: almond shape, iris follows the gaze, lid drops on a blink.
  vec2 e = vec2(ax - 0.0325, p.y - 1.6852);
  e.y -= e.x * 0.1;
  float k = e.x / 0.0152;
  float arc = 1.0 - k * k;
  float up = 0.0076 * arc * (1.0 - uBlink) - 0.0012 * uBlink - uEffort * 0.0012;
  float lo = -0.0052 * arc;
  float eye = min(min(up - e.y, e.y - lo), 0.0152 - abs(e.x));
  float inside = fill(eye);
  vec3 ball = vec3(0.95, 0.95, 0.93);
  vec2 g = vec2(e.x - uGaze.x * sign(p.x), e.y - 0.0008 - uGaze.y);
  float r = length(g);
  ball = mix(ball, uEyeColor * 0.45, fill(0.0065 - r));
  ball = mix(ball, uEyeColor, fill(0.0054 - r));
  ball = mix(ball, vec3(0.02), fill(0.0029 - r));
  ball = mix(ball, vec3(1.0), fill(0.0014 - length(g - vec2(-0.0021 * sign(p.x), 0.0023))));
  ball *= mix(0.72, 1.0, smoothstep(0.0, 0.0026, up - e.y));
  col = mix(col, ball, inside);
  float lid = min(0.0165 - abs(e.x), 0.00125 + 0.0005 * k - abs(e.y - up - 0.0006));
  col = mix(col, vec3(0.05, 0.03, 0.03), fill(lid));
  col = mix(col, col * 0.62, fill(min(0.012 - abs(e.x), 0.0005 - abs(e.y - lo + 0.0004))));
  // Brow
  float b = clamp((ax - 0.0125) / 0.039, 0.0, 1.0);
  float by = 1.7045 + 0.0055 * sin(b * 2.3) - 0.0035 * b * b - uEffort * 0.0035 * (1.0 - b);
  float brow = min(min(ax - 0.0125, 0.0515 - ax), mix(0.0036, 0.0013, b) - abs(p.y - by));
  col = mix(col, mix(uHairColor, vec3(0.05), 0.35), fill(brow));
  return col;
}
`;

/**
 * Longer or shorter legs. The feet and legs grow from the ground up and the
 * rest of the body rides on top. Must match stretchRest in athlete.js.
 */
export const STRETCH = /* glsl */ `
uniform float uLegs;
vec3 stretch(vec3 p) {
  float k = uLegs - 1.0;
  p.z *= 1.0 + k * (1.0 - smoothstep(0.1, 0.4, p.y));
  p.y += k * min(p.y, 0.93);
  return p;
}
`;

const VERTEX = /* glsl */ `
attribute vec2 extra;
varying vec3 vRest;
varying vec3 vN;
varying vec3 vView;
varying float vArm;
varying float vLight;
#include <common>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <COVERAGE>
#include <SWAY>
void main() {
  vRest = position;
  vArm = extra.x;
  vLight = extra.y;
  vec3 objectNormal = normal.xyz;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  vN = transformedNormal;
  vec3 transformed = stretch(position + normal.xyz * thickness(position, extra.x) + sway(position));
  #include <skinning_vertex>
  #include <project_vertex>
  vView = -mvPosition.xyz;
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
}
`;

const FRAGMENT = /* glsl */ `
varying vec3 vRest;
varying vec3 vN;
varying vec3 vView;
varying float vArm;
varying float vLight;
uniform vec3 uRim;
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
#include <UTILS>
#include <COVERAGE>
#include <PAINT>
void main() {
  px = max(length(fwidth(vRest)) * 0.75, 1e-6);
  vec3 n = normalize(vN);
  float facing = gl_FrontFacing ? 1.0 : -1.0;
  // tint: how the material darkens in shade. gloss: strength of the highlight.
  vec3 tint; float gloss;
  vec3 base = paint(vRest, n, facing, tint, gloss);
  n *= facing;
  vec3 v = normalize(vView);
  vec3 l = directionalLights[0].direction;
  float sh = getShadowMask();
  float ndl = dot(n, l) - (1.0 - vLight) * 0.55;
  float w = fwidth(ndl) * 0.75 + 0.004;
  float lit = smoothstep(0.06 - w, 0.06 + w, ndl) * smoothstep(0.35, 0.65, sh);
  float deep = smoothstep(-0.42 - w, -0.42 + w, ndl);
  // Skin pinched inside a bent joint folds over itself: keep it in plain shade.
  float open = smoothstep(0.1, 0.45, dot(normalize(cross(dFdx(vView), dFdy(vView))), n));
  lit *= open;
  vec3 col = base * mix(mix(tint * tint, tint, 0.45 + 0.55 * deep), vec3(1.0), lit);
  float hi = dot(n, normalize(l + v));
  float hw = fwidth(hi) + 0.003;
  col += base * lit * gloss * smoothstep(0.9 - hw, 0.9 + hw, hi) + lit * gloss * 0.1 * smoothstep(0.972 - hw, 0.972 + hw, hi);
  // Cool edge light from behind separates the figure from the dark studio.
  float rim = (1.0 - max(dot(n, v), 0.0)) * smoothstep(-0.1, 0.6, dot(n, normalize(vec3(-l.x * 1.2, 0.35, -0.75))));
  col += uRim * open * smoothstep(0.58, 0.64, rim) * (0.5 + 0.5 * base);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

const OUTLINE_VERTEX = /* glsl */ `
attribute vec2 extra;
varying vec3 vRest;
varying float vArm;
uniform vec2 uResolution;
uniform float uInk, uInkScale;
#include <common>
#include <skinning_pars_vertex>
#include <COVERAGE>
#include <SWAY>
void main() {
  vRest = position;
  vArm = extra.x;
  vec3 objectNormal = normal.xyz;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  vec3 transformed = stretch(position + normal.xyz * thickness(position, extra.x) + sway(position));
  #include <skinning_vertex>
  #include <project_vertex>
  vec3 vn = normalize(normalMatrix * objectNormal);
  vec2 dir = normalize(vn.xy + 1e-5);
  float size = uInk * uInkScale * uResolution.y / max(-mvPosition.z, 0.4);
  size = clamp(size, uResolution.y * 0.0012, uResolution.y * 0.0075);
  gl_Position.xy += dir * size * 2.0 / uResolution * gl_Position.w;
  gl_Position.z += 0.0006 * gl_Position.w;
}
`;

const OUTLINE_FRAGMENT = /* glsl */ `
varying vec3 vRest;
varying float vArm;
uniform vec3 uInkColor;
#include <COVERAGE>
#include <CUT>
void main() {
  cut(vRest, vArm);
  gl_FragColor = vec4(uInkColor, 1.0);
  #include <colorspace_fragment>
}
`;

// ---- What each part of the athlete is made of ----
const SKIN = {
  thickness: `float thickness(vec3 p, float arm) {
    float t = max(topCover(p, arm), uBottom == 0 ? -1.0 : bottomCover(p, arm));
    float s = smoothstep(-0.006, 0.004, t) * 0.0032;
    s = max(s, smoothstep(-0.004, 0.003, sockCover(p)) * 0.003);
    return max(s, smoothstep(-0.003, 0.003, bandCover(p)) * 0.0045);
  }`,
  sway: 'vec3 sway(vec3 p) { return vec3(0.0); }',
  // Skin fully hidden by the loose shorts is never drawn, so it cannot poke out.
  cut: `void cut(vec3 p, float arm) {
    if (uBottom == 0 && arm < 0.3 && p.y < 1.03 && p.y > 0.825 + 0.045 * smoothstep(0.11, 0.2, abs(p.x))) discard;
    if (p.y < 0.088) discard;
  }`,
  paint: `
  uniform vec3 uSkin, uShirt, uShorts, uAccent, uSockColor, uBandColor;
  vec3 paint(vec3 p, vec3 n, float facing, out vec3 tint, out float gloss) {
    cut(p, vArm);
    vec3 skinTint = mix(vec3(0.62, 0.47, 0.5), vec3(0.74, 0.55, 0.53), clamp(dot(uSkin, vec3(0.6)), 0.0, 1.0));
    vec3 col = uSkin;
    tint = skinTint; gloss = 0.2;
    if (p.y > 1.56 && vArm < 0.5) col = face(col, p, n);
    vec3 clothTint = vec3(0.6, 0.58, 0.68);
    float art = artwork(p, vArm);
    float t = topCover(p, vArm);
    float b = uBottom == 0 ? -1.0 : bottomCover(p, vArm);
    float s = sockCover(p);
    float h = bandCover(p);
    float cloth = max(max(fill(t), fill(b)), max(fill(s), fill(h)));
    // Each layer brings its own ink edge, so whatever is worn on top hides it.
    #define WEAR(d, c, line) col = mix(col, c, fill(d)); col = mix(col, uInkColor, ink(d, 0.0011) * (line));
    vec3 shirt = mix(uShirt, uAccent, fill(art));
    if (uDesign != 0) shirt = mix(shirt, uAccent, fill(0.011 - t));
    WEAR(t, shirt, 0.92)
    bool onePiece = uTop == 1 && distance(uShirt, uShorts) < 0.02;
    WEAR(b, mix(uShorts, uAccent, fill(art)), onePiece && p.y > 0.95 ? 0.0 : 0.92)
    float cuff = uSock > 1 ? max(0.006 - abs(s - 0.02), 0.006 - abs(s - 0.04)) : -1.0;
    WEAR(s, mix(uSockColor, uAccent, fill(cuff)), 0.92)
    WEAR(h, uBandColor, 0.92)
    tint = mix(tint, clothTint, cloth);
    gloss = mix(gloss, 0.12, cloth);
    return col;
  }`,
};

const PLAIN = {
  thickness: 'float thickness(vec3 p, float arm) { return 0.0; }',
  sway: 'vec3 sway(vec3 p) { return vec3(0.0); }',
  cut: 'void cut(vec3 p, float arm) {}',
};

const SHORTS = {
  ...PLAIN,
  // Loose fabric trails the thigh: the hem swings, the waistband does not.
  sway: `uniform vec3 uSwayLeft, uSwayRight;
  vec3 sway(vec3 p) {
    float k = smoothstep(0.93, 0.74, p.y);
    return (p.x > 0.0 ? uSwayLeft : uSwayRight) * k * k;
  }`,
  paint: `
  uniform vec3 uShorts, uAccent;
  vec3 paint(vec3 p, vec3 n, float facing, out vec3 tint, out float gloss) {
    tint = vec3(0.6, 0.58, 0.68); gloss = 0.1;
    if (facing < 0.0) return uShorts * 0.16;
    vec3 col = mix(uShorts, uAccent, fill(artwork(p, 0.0)));
    float hem = p.y - mix(0.735, 0.785, smoothstep(0.11, 0.2, abs(p.x)));
    float waist = 1.045 - p.y;
    if (uDesign != 0) col = mix(col, uAccent, fill(0.011 - hem));
    col = mix(col, col * 0.55, ink(waist - 0.03, 0.0008));
    col = mix(col, col * 0.6, ink(hem - 0.017, 0.0006));
    return col;
  }`,
};

const SHOE = {
  ...PLAIN,
  paint: `
  uniform vec3 uShoe, uShoeAccent, uSole;
  uniform int uShoeModel;
  vec3 paint(vec3 p, vec3 n, float facing, out vec3 tint, out float gloss) {
    tint = vec3(0.56, 0.55, 0.66); gloss = 0.22;
    if (facing < 0.0) return vec3(0.03);
    float ax = abs(p.x);
    float spring = 0.55 * pow(max(0.0, p.z - 0.125), 1.5);
    float y = p.y - spring * (uShoeModel == 1 ? 1.25 : uShoeModel == 2 ? 0.9 : 1.0);
    float soleTop = uShoeModel == 0 ? 0.0135 : uShoeModel == 1 ? mix(0.022, 0.029, smoothstep(-0.03, 0.09, p.z)) : mix(0.038, 0.028, smoothstep(-0.05, 0.12, p.z));
    float lift = uShoeModel == 0 ? 0.0 : uShoeModel == 1 ? 0.009 : 0.011;
    float q = y - lift;
    vec3 col = uShoe;
    // Swept side flash, heel tab and laces.
    float flash = 0.0085 - abs(q - 0.03 - 0.42 * (0.075 - p.z)) * 0.9;
    flash = min(min(flash, 0.095 - p.z), min(p.z + 0.035, abs(p.x - sign(p.x) * 0.107) - 0.012));
    col = mix(col, uShoeAccent, fill(flash));
    col = mix(col, uShoeAccent, fill(min(-0.066 - p.z, 0.075 - q)));
    float tongue = 0.0165 - abs(ax - 0.105);
    float lace = min(tongue, 0.0022 - abs(mod(p.z + 0.25, 0.0145) - 0.00725));
    lace = min(lace, min(p.z - 0.018, 0.088 - p.z));
    if (q > 0.04) {
      col = mix(col, uShoe * 0.45, ink(tongue, 0.0008) * step(0.012, p.z) * step(p.z, 0.092));
      col = mix(col, uSole, fill(lace));
    }
    col = mix(col, uShoe * 0.4, ink(p.z - 0.128 + 9.0 * (ax - 0.105) * (ax - 0.105), 0.0007) * step(0.016, q));
    float sole = soleTop - y;
    vec3 soleCol = uSole;
    if (uShoeModel == 1) soleCol = mix(uSole, uShoeAccent, fill(0.0032 - abs(y - soleTop * 0.52)));
    if (uShoeModel == 2) soleCol = mix(uSole, uShoeAccent, fill(0.0065 - y));
    col = mix(col, soleCol, fill(sole));
    col = mix(col, uInkColor, ink(sole, 0.0009) * 0.9);
    return col;
  }`,
};

const HAIR = {
  ...PLAIN,
  paint: `
  uniform vec3 uHairColor, uBandColor;
  vec3 paint(vec3 p, vec3 n, float facing, out vec3 tint, out float gloss) {
    tint = vec3(0.5, 0.48, 0.55); gloss = 0.35;
    float h = bandCover(p);
    vec3 col = mix(uHairColor, uBandColor, fill(h));
    return mix(col, uInkColor, ink(h, 0.0011) * step(0.5, uHeadband));
  }`,
};

const PARTS = { skin: SKIN, shorts: SHORTS, shoe: SHOE, hair: HAIR };

const assemble = (source, part) =>
  source
    .replace('#include <COVERAGE>', COVERAGE)
    .replace('#include <SWAY>', `${part.sway}\n${part.thickness}\n${STRETCH}`)
    .replace('#include <UTILS>', PAINT_UTILS)
    .replace('#include <CUT>', part.cut)
    .replace('#include <PAINT>', `uniform vec3 uInkColor;\n${DESIGN}\n${part.cut}\n${part === SKIN ? FACE : ''}\n${part.paint}`);

export const shaderFor = (kind) => ({
  vertex: assemble(VERTEX, PARTS[kind]),
  fragment: assemble(FRAGMENT, PARTS[kind]),
  outlineVertex: assemble(OUTLINE_VERTEX, PARTS[kind]),
  outlineFragment: assemble(OUTLINE_FRAGMENT, PARTS[kind]),
});
