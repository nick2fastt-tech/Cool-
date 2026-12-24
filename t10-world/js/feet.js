// Feet: every size, the fine lines of the skin, nails and polish, and the dirt from walking barefoot outside.
import { ahead, THREE, clamp, rng } from './util.js';
/** US shoe sizes, and how long such a foot is in metres */
export const RANGE = { m: [7.5, 12], f: [5.5, 11.5] };
const LEN = { m: s => (s + 22) / 3 * .0254, f: s => (s + 20.5) / 3 * .0254 };
/** [style, colour]. 1: the whole nail, 2: only the tip */
export const PEDI = [[1, '#b3121f'], [1, '#b3121f'], [1, '#f4f1ec'], [2, '#f7f5f1'], [2, '#f7f5f1'], [2, '#ff5a3c'], [1, '#e58a9a'], [1, '#f3c6c0'], [1, '#5a0f22'], [1, '#15151a'], [1, '#1c2a55'], [1, '#b59ad6'], [1, '#1f8f8a'], [1, '#d9a441'], [2, '#ff4fa0']];
const SOCK = ['#eceae5', '#eceae5', '#eceae5', '#24252a', '#24252a', '#8f9298', '#2c3a55', '#7a2f35'];
/** size, polish and socks of somebody. worked out from their number, so everybody stays the person they were */
export function feetOf(t) {
  if (t.foot || !t.sex || t.cr) return t; if (t.player) { t.foot = 10.5; t.sock ||= '#eceae5'; return t; } const r = rng(Math.abs(t.seed | 0) * 5407 + 71), f = t.sex === 'f', [a, b] = RANGE[t.sex];
  t.foot = clamp(Math.round(((f ? 8 : 9.6) + (t.height - (f ? 1.625 : 1.755)) * 17 + r.gauss() * .85) * 2) / 2, a, b); const p = r(), q = r.pick(PEDI); if (t.pol === undefined) t.pol = f ? p < (t.age > 62 ? .35 : .62) ? q : null : p < .03 ? [1, '#15151a'] : null; t.sock ||= r.pick(SOCK); return t;
}
/** what somebody has on their feet: the name of a shoe, 'socks', or nothing. the player keeps socks on */
/** what is on each foot. t.fr: what is on the right one while somebody takes their shoes off */
export const eachFoot = t => t.fr === undefined || t.fr === t.shoes || t.player ? [[onFeet(t), 0]] : [[onFeet(t), 1], [onFeet({ ...t, shoes: t.fr }), -1]];
/** only the triangles of one side. at(i): x of a point */
export const oneSide = (I, at, s) => { const o = []; for (let i = 0; i < I.length; i += 3) if ((at(I[i]) + at(I[i + 1]) + at(I[i + 2])) * s > 0) o.push(I[i], I[i + 1], I[i + 2]); return Uint16Array.from(o); };
export const onFeet = t => t.shoes ? t.shoes : t.player ? 'socks' : '';
const hex = h => parseInt(h.slice(1), 16);
/** four numbers for the shader: 1 + style, dirt, colour of the polish, the brightest the skin gets */
export const footFx = (t, top) => [1 + (t.pol ? t.pol[0] : 0), clamp(t.dirt || 0), t.pol ? hex(t.pol[1]) : 0, top];
/** makes shoes, socks and feet as long as this person's size says. P: points, jp: joints, k: how much the body is scaled */
export function fitFoot(H, t, P, jp, k) {
  const m = H.meta.foot?.[t.sex]; if (!m) return; feetOf(t); const S = LEN[t.sex](t.foot) / (m[0] * k) - 1, X = S * .72; if (Math.abs(S) < .004) return;
  for (let i = 0; i < P.length; i += 3) { const r = P[i] < 0 ? 60 : 48, y = P[i + 1] - jp[r + 1]; if (y > .045) continue; let w = 1; if (y > -.015) { w = (.045 - y) / .06; w = w * w * (3 - 2 * w); } P[i] += (P[i] - jp[r]) * X * w; P[i + 2] += (P[i + 2] - jp[r + 2]) * S * w; }
}
/** how much higher the body stands because of its soles */
export const under0 = (P, floor) => { let lo = 9; for (let i = 1; i < P.length; i += 3) if (P[i] < lo) lo = P[i]; return clamp(floor - lo - .002, -.004, .05); };
// ------------------------------------------------------------------ the picture: height, shade, blood or nail
const grey = new THREE.DataTexture(new Uint8Array([128, 128, 26, 255]), 1, 1); grey.needsUpdate = true;
export const FT = { value: grey }; let job = null;
/** the fine skin of the feet, fetched when the first bare feet come close */
export function footPic(size = 1024, aniso = 4) {
  return job ||= (async () => {
    const b = await ahead('humans/tex/feet.webp'), im = await createImageBitmap(b, { resizeWidth: size, resizeHeight: size * 3, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), c = document.createElement('canvas'); c.width = size; c.height = size; const g = c.getContext('2d', { willReadFrequently: true }), o = new Uint8Array(size * size * 4).fill(255);
    for (let k = 0; k < 3; k++) { g.drawImage(im, 0, -k * size); const d = g.getImageData(0, 0, size, size).data; for (let i = k, j = 0; i < o.length; i += 4, j += 4) o[i] = d[j]; await new Promise(f => setTimeout(f, 0)); }
    im.close?.(); const t = new THREE.DataTexture(o, size, size); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; FT.value = t; return t;
  })().catch(() => { job = null; });
}
/** shader: foot_ gives the skin its lines, nails and dirt; BUMP makes the light follow the lines. m: where the feet are in the skin's picture */
export const FOOTH = m => `uniform highp sampler2D uFt; vec2 fq_=vec2(-1.); float nl_=0.,fd_=0.;
vec3 foot_(vec3 c,vec2 u,vec4 X,float pale,vec3 B){ if(B.x<0.) u.x=${m[4].toFixed(6)}-u.x; vec2 q=(u-vec2(${m[0].toFixed(6)},${m[1].toFixed(6)}))/vec2(${m[2].toFixed(6)},${m[3].toFixed(6)}); vec4 f=texture2D(uFt,clamp(q,0.,1.)); if(min(q.x,q.y)<0.||max(q.x,q.y)>1.) f=vec4(.5,.5,.1,0.); else fq_=q;
 float n=smoothstep(.46,.53,f.b),v=clamp((f.b-.54)/.46,0.,1.),bl=clamp(f.b*2.38,0.,1.)*(1.-n),h=B.y+.8185; c*=1.+(f.g-.5)*2.1; c=mix(c,c*vec3(1.16,.86,.79),bl*.62*(1.-.85*pale));
 if(n>.01){ float L=dot(c,vec3(.3,.59,.11)),s=floor(X.x-.5); vec3 e=c*vec3(1.10,1.,.97)+vec3(.030,.016,.014)*(1.-pale); e=mix(e,e*1.10+.02,smoothstep(.17,.05,v)); e=mix(e,vec3(.80,.75,.66)*(.30+.70*smoothstep(0.,.45,L)),smoothstep(.87,.94,v)*.75); if(pale>.5) e=mix(e,vec3(.16,.13,.07),.45*fb(B.xz*210.));
  if(s>.5){ vec3 p=vec3(floor(X.z/65536.),floor(mod(X.z,65536.)/256.),mod(X.z,256.))/255.; p=pow(p,vec3(2.2)); p=s<1.5?p:mix(c*vec3(1.14,1.02,1.)+vec3(.06,.036,.036),p,smoothstep(.62,.67,v)); e=mix(e,p,pale>.5?smoothstep(.42,.5,fb(B.xz*160.+3.)):1.); } c=mix(c,e,n); }
 if(X.y>.004){ float a=fb(B.xz*34.+B.y*26.),b=fb(B.xz*130.+9.),k=(1.-smoothstep(.0010,.0092,h))*(.50+.85*a)+(1.-smoothstep(.004,.088,h))*.95*smoothstep(.70-.45*X.y,1.02-.30*X.y,a*.75+b*.5)+max(.5-f.r,0.)*2.6*(1.-smoothstep(.01,.07,h)); fd_=clamp(k*X.y*1.3,0.,.93)*(1.-n*.6); c=mix(c,c*vec3(.29,.215,.155)+vec3(.011,.008,.0052),fd_); }
 nl_=n*(1.-fd_); return c; }`;
/** P: position whose changes over the screen are known */
export const BUMP = (P, far) => `if(fq_.x>=0.${far ? '&&' + far : ''}){ vec2 a_=dFdx(fq_),b_=dFdy(fq_); if(max(abs(a_.x)+abs(a_.y),abs(b_.x)+abs(b_.y))<.05){ float h_=texture2D(uFt,fq_).r,hx_=texture2D(uFt,fq_+a_).r-h_,hy_=texture2D(uFt,fq_+b_).r-h_; vec3 s1_=dFdx(${P}),s2_=dFdy(${P}),r1_=cross(s2_,normal),r2_=cross(normal,s1_); float dt_=dot(s1_,r1_); vec3 g_=sign(dt_)*(hx_*r1_+hy_*r2_)*.0046; normal=normalize(abs(dt_)*normal-g_); } }`;
export const GLOSS = X => `if(nl_>.01) roughnessFactor=mix(roughnessFactor,${X}.x>1.5?.13:.34,nl_); roughnessFactor=mix(roughnessFactor,.92,fd_*.8);`;
// ------------------------------------------------------------------ dirt
/** walking barefoot outside makes feet dirty, water washes them. called a few times a second */
export function soil(G, n, d) {
  const t = n.t; if (t.cr || onFeet(t)) return; const p = n.p, w = G.world; let k = t.dirt || 0; const was = n.dirtS ?? -1;
  if (d > 0 && !n.room && !n.bus && !(G.rooms?.map.size && G.rooms.at(p.x, p.z, p.y + .1))) { const y = w.type(p.x, p.z), wet = G.events.wetness || 0; if (y === 5 && p.y < G.waterY) k -= d * .06; else k += (1 - k) * d * (y === 0 || y === 6 || y === 4 ? .016 + .03 * wet : .0075) * (n.zombie ? 2 : 1); }
  t.dirt = k = clamp(k); if (Math.abs(k - was) > .02) { n.dirtS = k; n.body.soles?.(t); }
}
