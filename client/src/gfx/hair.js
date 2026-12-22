// Hair shading: textured strand ribbons with the double highlight real hair has, and stacked shells for very short cuts.
import * as THREE from 'three';
const HEAD = `uniform vec3 uCell; varying float vL, vE, vD; varying vec2 vH; varying vec3 vT;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 follicle(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 best = vec2(9.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); float a = h21(i + g), b = h21(i + g + 17.3); float d = length(g + .15 + .7 * vec2(a, b) - f); if (d < best.x) best = vec2(d, a); } return best; }`;
export function hairMaterial(map) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: .62, metalness: 0, side: THREE.DoubleSide, alphaTest: .36, alphaToCoverage: true, envMapIntensity: .55 }), u = m.userData = { cell: { value: new THREE.Vector3(300, 0, 0) }, sway: { value: new THREE.Vector3() }, band: { value: 0 } };
  m.onBeforeCompile = s => {
    s.uniforms.uCell = u.cell; s.uniforms.uSway = u.sway; s.uniforms.uBand = u.band;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float layer, aSway, aLift; attribute vec4 aTan; uniform vec3 uSway; uniform float uBand; varying float vL, vE, vD; varying vec2 vH; varying vec3 vT;')
      // a headband presses whatever is under it flat against the head
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = layer; vH = uv; vE = aTan.w; vT = normalMatrix * aTan.xyz; vD = aSway; float bandK = 0.; transformed += uSway * aSway * step(layer, .5); if (uBand > .5) { vec3 c = vec3(0., .066, -.012); float yb = position.y - (.088 + position.z * .16), k = 1. - smoothstep(.016, .030, abs(yb)); bandK = k; transformed -= normalize(position - c) * max(0., aLift * .064 - .0008) * k; }')
      // draw order bias of a few millimetres: scalp hair always wins over the skin it grows from
      .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 q = projectionMatrix * (mvPosition + vec4(0., 0., .0045 - .009 * bandK, 0.)); gl_Position.z = q.z / q.w * gl_Position.w; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD)
      .replace('#include <map_fragment>', `float hHigh, hId, hLum;
        if (vL > .5) { // shell: every pixel asks which follicle it belongs to and how thick that hair is at this height
          hHigh = clamp((vL - .505) / .49, 0., 1.); vec2 p = vH * uCell.x; float w = length(fwidth(p)); float tw = hHigh * 6. + h21(floor(p * .31)) * 6.28; vec2 f = follicle(p + uCell.y * vec2(cos(tw), sin(tw)) * .55 * hHigh); hId = f.y; hLum = 1. - f.x * .6; float soft = h21(floor(p * .5)) + h21(floor(p * 1.3)); if (vE < .47 + .085 * soft || vD < .97 && mix(h21(floor(p) + 3.1), h21(floor(gl_FragCoord.xy)), smoothstep(.5, 1., w)) > vD) discard;
          vec2 q = vH - .5; float ring = 1.; if (uCell.z > .5) { float r = length(q), a = atan(q.y, q.x); ring = mix(.45, 1.55, smoothstep(-.7, .8, sin(r * 236. + sin(a * 9. + r * 30.) * .9 + sin(a * 23.) * .35))); }
          float patchy = .84 + .32 * mix(h21(floor(p * .22)), h21(floor(p * .22 + .5)), .5);
          float near = 1. - smoothstep(mix(.80, .20, hHigh), mix(.92, .34, hHigh), f.x), far = 1. - smoothstep(.45, 1.05, hHigh) * .85; diffuseColor.a = mix(near, far, smoothstep(.55, 1.5, w)); diffuseColor.rgb *= mix(.55, 1.12, hHigh) * (.78 + .44 * hId) * ring * patchy;
        } else {
          vec4 t = texture2D(map, vMapUv); float px = max(length(dFdx(vMapUv)), length(dFdy(vMapUv))) * 1024.; hHigh = clamp(vL * 2.05, 0., 1.); hId = t.g; hLum = t.r; diffuseColor.a = min(1., t.a * (1. + max(0., log2(max(px, 1.))) * .16)); diffuseColor.rgb *= mix(.30, 1.22, hLum) * mix(.40, 1.12, smoothstep(0., .85, hHigh)) * (.82 + .36 * hId);
        }`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec3 T = vT; float tl = length(T); vec3 V = geometryViewDir, up = normalize((viewMatrix * vec4(.12, 1., .08, 0.)).xyz);
          if (vL <= .5 && tl > .2) { T /= tl; float j = (hId - .5) * .42; vec3 t1 = normalize(T + normal * (j - .10)), t2 = normalize(T + normal * (j + .16)); float occ = vE * smoothstep(.08, .8, hHigh) * (.35 + .65 * hLum); vec3 warm = mix(vec3(1.), normalize(diffuse + .02) * 1.7, .55);
            #if NUM_DIR_LIGHTS > 0
            vec3 L = directionalLights[0].direction, H = normalize(L + V); float nl = clamp(dot(normal, L) * .7 + .3, 0., 1.), s1 = pow(max(0., 1. - pow(dot(t1, H), 2.)), 70.), s2 = pow(max(0., 1. - pow(dot(t2, H), 2.)), 14.); reflectedLight.directSpecular += directionalLights[0].color * nl * occ * (s1 * .085 + s2 * .16 * diffuse * warm + s2 * .012);
            #endif
            vec3 H2 = normalize(up + V); float q1 = pow(max(0., 1. - pow(dot(t1, H2), 2.)), 46.), q2 = pow(max(0., 1. - pow(dot(t2, H2), 2.)), 10.); reflectedLight.indirectSpecular += occ * clamp(dot(normal, up) * .6 + .5, 0., 1.) * (q1 * .070 + q2 * (.30 * diffuse * warm + .010));
          } else if (vL > .5) { float rim = pow(1. - clamp(dot(normal, V), 0., 1.), 2.5); reflectedLight.indirectDiffuse += diffuseColor.rgb * rim * .5 * hHigh; } }`);
  }; m.customProgramCacheKey = () => 'strand-hair'; return m;
}
