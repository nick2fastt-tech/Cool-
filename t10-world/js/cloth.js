// Clothes that move, printed fabrics, and the newer outfits for women.
import { clamp, angDiff } from './util.js';
const KNIT = ['#d9cfbd', '#8f9298', '#7f8f78', '#b98a86', '#26324a', '#6d2230', '#c49a4a', '#a98660', '#3d4a40', '#1c1d21'], SUITC = ['#1c1d22', '#232d42', '#4a4d55', '#a98a66', '#ddd5c6', '#6a2433', '#6f7f6a', '#7d6a86', '#8a2f2f'], SOFT = ['#efe9dd', '#d7b7b0', '#a9bccb', '#b8c4a6', '#e3c98e', '#b7a6c9', '#26304a', '#7a2e3a'], PRINT = ['#22304c', '#7a2433', '#e9dfcf', '#2f4a3c', '#1c1c20', '#b98f8a', '#c9a24a', '#5c4a6e', '#9db4c4'], SKIRT = ['#2b2c31', '#5a4a3c', '#6d2230', '#2f3d55', '#4d5a45', '#a98660', '#8d8b86'], WH = ['#ffffff'], DARK = ['#1b1d22', '#262c38', '#3a3a3c', '#2e3a4c'];
/** 15 outfits. [garment, colours ('=': the same as the first one), pattern] */
export const NEWFITS = [
  { n: ['long cardigan'], m: null, f: [['tuck', ['#efece4', '#17181c', '#c9c2b2', '#8f9aa8']], ['cardigan', KNIT], ['straight', WH]], s: ['ankleboots', 'flats', 'sneakers'] },
  { n: ['pantsuit'], m: null, f: [['pantsuit', SUITC]], s: ['flats', 'dress'] },
  { n: ['skirt suit'], m: null, f: [['skirtsuit', SUITC]], s: ['flats', 'dress'] },
  { n: ['fisherman sweater'], m: null, f: [['fisher', KNIT], ['slacks', DARK]], s: ['ankleboots', 'flats'] },
  { n: ['nordic sweater'], m: null, f: [['nordic', ['#9db4d8', '#d08a8a', '#b9c4a4', '#cfcac0', '#7f8fb8']], ['straight', WH]], s: ['ankleboots', 'hightops'] },
  { n: ['flannel shirt'], m: null, f: [['flannel', ['#b8332f', '#2f5fa8', '#3c7a4c', '#c98a2f', '#8a8d94'], [6, 0, 0, 0]], ['bootcut', WH]], s: ['ankleboots', 'sneakers'] },
  { n: ['boho top'], m: null, f: [['boho', WH], ['harem', WH]], s: ['flats'] },
  { n: ['ruffle blouse'], m: null, f: [['ruffle', WH], ['patch', WH]], s: ['flats', 'ankleboots'] },
  { n: ['maxi dress'], m: null, f: [['tuck', PRINT, [7, 0, 0, 0]], ['maxi', '=', [7, 0, 0, 0]]], s: ['flats', 'ankleboots'] },
  { n: ['summer dress'], m: null, f: [['tuck', PRINT, [8, 0, 0, 0]], ['midi', '=', [8, 0, 0, 0]]], s: ['flats', 'sneakers'] },
  { n: ['knit dress'], m: null, f: [['knit', KNIT], ['pencil', '=']], s: ['ankleboots', 'flats'] },
  { n: ['pleated skirt'], m: null, f: [['sweater', SOFT], ['midi', SKIRT]], s: ['ankleboots', 'flats', 'sneakers'] },
  { n: ['long skirt'], m: null, f: [['lace', SOFT], ['maxi', SKIRT]], s: ['ankleboots', 'flats'] },
  { n: ['tunic'], m: null, f: [['tunic', WH], ['leggings', DARK]], s: ['flats', 'ankleboots'] },
  { n: ['striped shirt and skirt'], m: null, f: [['tuck', ['#2a3a5c', '#1c1d21', '#8a2f38'], [9, 0, 0, 0]], ['pencil', ['#3f5a80', '#2b2c31', '#6b5a48']]], s: ['sneakers', 'flats'] },
];
/** dresses are a top and a skirt of the same cloth */
export const DRESS = { maxidress: ['tuck', 'maxi', [7, 0, 0, 0], PRINT], sundress: ['tuck', 'midi', [8, 0, 0, 0], PRINT], plaindress: ['tuck', 'midi', null, PRINT], gown: ['tuck', 'maxi', null, PRINT], knitdress: ['knit', 'pencil', null, KNIT] };
export const TOPS = ['cardigan', 'nordic', 'knit', 'lace', 'flannel', 'boho', 'ruffle', 'tunic', 'fisher'], FULLS = ['skirtsuit', 'pantsuit'], SKIRTY = /^(maxi|midi|pencil|skirtsuit|blouse)/;
/** cloth that is dark or colored to begin with: how it takes a new color, and how bright it is by itself. 11 all of it, 12 not the blue jeans, 13 only what is blue (no shirt, no tie), 14 not the white soles */
/** a jacket or a shirt that was made together with trousers, without them (tools/halves.py): it wears the same picture */
export const HALF = ['stripes', 'denim', 'jacket', 'suit', 'tuxedo'], pic = n => n?.endsWith('T') && HALF.includes(n.slice(0, -1)) ? n.slice(0, -1) : n;
export const DYE = { baggy: [11, .021], jeans: [11, .031], hoodie: [11, .125], sweater: [11, .105], joggers: [11, .195], denim: [11, .066], jacket: [12, .057], stripes: [12, .064], suit: [13, .017], overalls: [13, .27], asics: [14, .017], sneakers: [14, .12], runners: [14, .032], blorp: [14, .12], dress: [14, .017] };
for (const n of HALF) if (DYE[n]) DYE[n + 'T'] = DYE[n];
/** what the cloth shader gets: a pattern, or a real dye when somebody picked that color (d) */
export const dyed = (n, fx, d) => d && DYE[n] && !(fx && (fx[0] || fx[1])) ? [DYE[n][0], 0, DYE[n][1], fx?.[3] || 0] : fx;
/** marks a piece of clothing: its color was picked, so it has to look exactly like that */
const denim = c => { const v = parseInt(c.slice(1), 16), r = v >> 16, g = v >> 8 & 255, b = v & 255; return c.length === 7 && b > r * 1.5 && b > g * 1.15 && b > 60; };
export const dye = w => { if (w) { if ((w.n === 'jeans' || pic(w.n) === 'denim') && w.c && denim(w.c)) w.c = '#ffffff'; /* blue jeans are blue by themselves */ if (w.c && !/^#fff(fff)?$/i.test(w.c)) w.d = 1; else delete w.d; } return w; };
const DYES = `vec3 dye_(vec3 t,vec3 c,float k,float m){ float l=dot(t,vec3(.3,.59,.11)),g=clamp(l/m,0.,2.4),b=t.b/(t.r+t.g+t.b+.0008); vec3 o=c*mix(.16,1.,min(g,1.))+c*max(g-1.,0.)*.45; if(k>13.5) return mix(o,t,smoothstep(.24,.42,l)); if(k>12.5) return mix(t,o,max(smoothstep(.37,.43,b),1.-smoothstep(.006,.02,l))); if(k>11.5) return mix(o,t,smoothstep(.352,.392,b)*smoothstep(.01,.03,l)); return o; }
`;
/** patterns 6 plaid, 7 flowers, 8 dots, 9 thin stripes, 10 tweed. p: place on the body in metres */
export const PRINTS = DYES + `float bd_(float x,float a,float b,float w){ return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x)); }
vec3 prt_(vec3 c,float k,vec3 p){ vec2 s=vec2(p.x*(p.z<0.?-1.:1.)+p.z,p.y),d=vec2(length(vec2(dFdx(p.x)+dFdx(p.z),dFdy(p.x)+dFdy(p.z))),fwidth(p.y));
 if(k<6.5){ vec2 q=s*11.,g=fract(q),w=min(d*11.+.012,.5); float v=bd_(g.x,.08,.50,w.x),h=bd_(g.y,.08,.50,w.y),t=min(1.,bd_(g.x,.72,.765,w.x)+bd_(g.y,.72,.765,w.y)); c*=mix(1.12,.26,.5*(v+h)); return mix(c,vec3(.72,.66,.52),.55*t*(1.-smoothstep(.2,.5,w.y))); }
 if(k<7.5){ for(int l=0;l<2;l++){ float z=l==0?13.:19.; vec2 q=s*z+float(l)*3.7,i=floor(q); float h=h21(i+float(l)*17.),h2=h21(i*1.7+5.); vec2 f=fract(q)-.5-vec2(h-.5,h2-.5)*.38; float r=length(f),a=atan(f.y,f.x),w=min(max(d.x,d.y)*z+.02,.4),fd=1.-smoothstep(.15,.4,w); if(l==0){ if(h<.18) continue; float R=.27*(.72+.28*cos(5.*a+h*6.)); vec3 pc=h2<.35?vec3(.80,.70,.62):h2<.6?vec3(.66,.20,.22):h2<.8?vec3(.76,.50,.13):vec3(.30,.38,.60); pc*=.72+.5*smoothstep(.0,.26,r); c=mix(c,pc,(1.-smoothstep(R-w,R+w,r))*fd); c=mix(c,vec3(.55,.36,.06),(1.-smoothstep(.06-w,.06+w,r))*fd); } else if(h>.45){ vec2 e=vec2(cos(h2*6.3),sin(h2*6.3)); vec2 o=vec2(dot(f,e),dot(f,vec2(-e.y,e.x))*2.7); float r2=length(o); c=mix(c,vec3(.13,.24,.11),(1.-smoothstep(.26-w,.26+w,r2))*fd*.8); } } return c; }
 if(k<8.5){ vec2 q=s*24.; q.x+=.5*mod(floor(q.y),2.); vec2 f=fract(q)-.5; float w=min(max(d.x,d.y)*24.+.03,.5); return mix(c,vec3(.80,.77,.70),(1.-smoothstep(.22-w,.22+w,length(f)))*(1.-smoothstep(.3,.5,w))+.15*smoothstep(.3,.5,w)); }
 if(k<9.5){ float w=min(d.y*30.+.02,.5); return mix(vec3(.80,.78,.72),c,bd_(fract(p.y*30.),.0+w,.42,w)); }
 vec2 q=s*150.; float w=max(d.x,d.y)*150.; return c*mix(.72+.5*step(.5,fract(q.y*.5+abs(fract(q.x*.12)-.5)*4.)),.97,smoothstep(.5,1.4,w)); }`;
/** folds: soft ones everywhere, sharp ones where an arm or a leg is bent. vCr: how much the bones at this place disagree */
export const CREASE = (on, P, near) => `if(${on}){ float n_=fb(vec2(vB.x*8.+vB.z*6.,vB.y*4.3)),m_=fb(vB.xy*31.+vB.z*27.),b_=min(vCr*.040,.0060),h_=(n_*.026+m_*.0016)*smoothstep(-.74,-.66,vB.y)+sin((abs(vB.x)-vB.y)*104.+n_*10.)*b_; vec3 u_=dFdx(${P}),v_=dFdy(${P}),x_=cross(v_,normal),y_=cross(normal,u_); float t_=dot(u_,x_); vec3 g_=sign(t_)*(dFdx(h_)*x_+dFdy(h_)*y_)*(${near}); normal=normalize(abs(t_)*normal-g_); }`;
// ------------------------------------------------------------------ what hangs loose
const LEGW = /^(baggy|harem|bootcut|slacks|joggers|straight|kneeshorts|pantsuit)/, HEM = /^(hoodie|sweater|oldsweater|knit|fisher|nordic|flannel|boho|ruffle|lace|tunic|boxy|teeF|tee|polo|jersey|(?:stripes|denim|jacket|suit|tuxedo)T?|suitF)$/, HAIR = /^(long|pony|braid)/;
/** 0 (tight) .. 127 (hangs free) for every point of a garment or of long hair, +128 where the legs push it. null: nothing of it moves. `own(i)`: false for the lining, which stays on the body */
export function loose(name, P, own = () => true) {
  const SK = /^(maxi|midi|pencil)/.test(name), CD = name === 'cardigan';
  const n = P.length / 3, o = new Uint8Array(n); let lo = 9, hi = -9; for (let i = 1; i < P.length; i += 3) { if (P[i] < lo) lo = P[i]; if (P[i] > hi) hi = P[i]; } const set = f => { let any = 0; for (let i = 0; i < n; i++) { const v = f(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); if (!own(i)) continue; if (v > .004) o[i] = Math.min(127, v * 127); if (SK || CD && P[i * 3 + 1] < .06 && Math.abs(P[i * 3]) < .3) o[i] |= 128; if (o[i]) any = 1; } return any ? o : null; }, pw = (a, k) => a <= 0 ? 0 : Math.pow(Math.min(1, a), k);
  if (/^(maxi|midi)/.test(name)) return set((x, y) => pw((hi - .16 - y) / (hi - .16 - lo), 1.35) * (name === 'maxi' ? 1 : .85)); if (/^(pencil|skirtsuit)/.test(name)) return set((x, y) => y > .12 ? 0 : pw((.05 - y) / (.05 - lo), 1.6) * .22);
  if (name === 'cardigan') return set((x, y) => Math.abs(x) > .27 && y > .1 ? 0 : pw((.22 - y) / (.22 - lo), 1.3) * .95); if (HAIR.test(name)) { const c = hi - .27; return set((x, y) => pw((c - y) / Math.max(.05, c - lo), 1.2) * .5); }
  if (LEGW.test(name)) { const k = /harem|bootcut|baggy/.test(name) ? .34 : .2; return set((x, y) => y > -.12 ? 0 : pw((-.12 - y) / (-.12 - lo), 1.4) * k); } if (HEM.test(name)) { let b = 9; for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i]) < .2 && P[i + 1] < b) b = P[i + 1]; const k = /tunic|boho|flannel|lace|ruffle/.test(name) ? .42 : /hoodie|sweater|fisher|jacket|suit|tuxedo/i.test(name) ? .2 : .3; return set((x, y) => Math.abs(x) > .24 ? 0 : pw((b + .17 - y) / .17, 1.5) * k); }
  return null;
}
/** the wind outside */
export const AIR = { w: 1 };
/** the air inside something that drives goes along with it */
export const cabin = (c, o) => { const v = c.speed || 0; o[0] = Math.cos(c.ry) * v; o[1] = -Math.sin(c.ry) * v; return o; };
/** the cloth is a weight on a soft spring behind the hips. gives [x, z, twist, ripple] in the body's own space */
export function swing(b, dt) {
  const wind = AIR.w * (b.calm ? .1 : 1), AX = b.air ? b.air[0] : 0, AZ = b.air ? b.air[1] : 0;
  const r = b.root, p = r.position, S = b.sw_ ||= { a: [0, 0, 0, 0], n: 0 }, a = S.a; if (!(dt > 0)) return a; const ry = r.rotation.y, c = Math.cos(ry), s = Math.sin(ry), k = b.k * r.scale.x || 1, F = b.fp, hx = (F ? F[0] : b.bones[0].position.x) * k, hz = (F ? F[2] : b.bones[0].position.z) * k, X = p.x + hx * c + hz * s, Z = p.z - hx * s + hz * c;
  if (!S.n || Math.abs(X - S.hx) + Math.abs(Z - S.hz) > 1.5 || dt > .4) { S.x = S.hx = X; S.z = S.hz = Z; S.u = S.v = S.tw = S.tv = 0; S.ry = ry; S.n = 1; a[0] = a[1] = a[2] = 0; a[3] = .004; return a; }
  const n = Math.min(4, Math.ceil(dt / .025)), h = Math.min(dt, .1) / n, vx = (X - S.hx) / dt, vz = (Z - S.hz) / dt, t = b.swt = (b.swt || (b.row || 1) * 1.7) + dt, g = wind * (.55 + .45 * Math.sin(t * .9) + .3 * Math.sin(t * 2.3 + 1)), dw = angDiff(S.ry, ry); S.ry = ry; S.tw -= dw;
  for (let i = 0; i < n; i++) { const w = i / n, ex = S.hx + (X - S.hx) * w - S.x, ez = S.hz + (Z - S.hz) * w - S.z; S.u += (ex * 95 + (vx - S.u) * 8.6 - (S.u - AX) * 1.1 + g * 1.5) * h; S.v += (ez * 95 + (vz - S.v) * 8.6 - (S.v - AZ) * 1.1 + g * .7) * h; S.x += S.u * h; S.z += S.v * h; S.tv += (-S.tw * 80 - S.tv * 8) * h; S.tw += S.tv * h; }
  S.hx = X; S.hz = Z; const q = V => clamp(V, -.13, .13), ox = S.x - X, oz = S.z - Z; a[0] = q((ox * c - oz * s) / k); a[1] = q((ox * s + oz * c) / k); a[2] = clamp(S.tw, -.5, .5); a[3] = .0035 + .010 * Math.min(1, Math.hypot(vx - AX, vz - AZ) / 2) + .005 * Math.min(2.5, wind); return a;
}
/** a leg inside a skirt: the cloth is always outside of it. a, b: ends of the bone, ra, rb: how thick */
export const PUSH = `void push_(inout vec3 p,vec3 n,vec3 a,vec3 b,float ra,float rb){ vec3 d=b-a; float L=max(length(d),1e-4); d/=L; float t=dot(p-a,d); if(t<-.05||t>L+.06) return; vec3 q=p-a-d*t,m=n-d*dot(n,d); float ml=length(m); if(ml<.2) return; m/=ml; float r=mix(ra,rb,clamp(t/L,0.,1.))+.014,qn=dot(q,m),l2=max(dot(q,q)-qn*qn,0.),s=(-qn+sqrt(max(r*r-l2,0.)))*(1.-smoothstep(r*.9,r*2.3,sqrt(l2))); if(s>0.) p+=m*min(s,.35)*smoothstep(-.05,.02,t)*(1.-smoothstep(L,L+.06,t)); }`;
export const LEGS = get => `{ vec3 n_=normalize(objectNormal); { /* the front of a skirt goes with the leg in front, the back with the one behind */ vec4 A_=${get('0')},B_=${get('1')},E_=${get('2')},C_=${get('3')},D_=${get('4')},F_=${get('5')}; float v_=clamp(position.y>E_.w?(B_.w-position.y)/(B_.w-E_.w):1.+(E_.w-position.y)*2.5,0.,1.98),k_=max(v_-1.,0.),j_=min(v_,1.); vec3 l_=v_<1.?mix(A_.xyz,B_.xyz,v_):mix(B_.xyz,E_.xyz,k_),m_=v_<1.?mix(C_.xyz,D_.xyz,v_):mix(D_.xyz,F_.xyz,k_),x_=normalize(A_.xyz-C_.xyz),q_=normalize(mix(normalize(B_.xyz+D_.xyz-A_.xyz-C_.xyz),normalize(E_.xyz+F_.xyz-B_.xyz-D_.xyz),smoothstep(.8,1.2,v_))+1e-5),z_=normalize(cross(q_,x_)+1e-6); float s_=dot(l_-m_,z_),K_=smoothstep(.04,.18,abs(s_)); if(K_>0.){ if(k_>0.){ /* below the knee it hangs more than it follows the heel */ vec3 o_=normalize(B_.xyz+D_.xyz-A_.xyz-C_.xyz)*k_; l_=mix(l_,B_.xyz+o_*length(E_.xyz-B_.xyz),.6*smoothstep(0.,.25,k_)); m_=mix(m_,D_.xyz+o_*length(F_.xyz-D_.xyz),.6*smoothstep(0.,.25,k_)); s_=dot(l_-m_,z_); } vec2 h_=vec2(position.x,position.z-mix(mix(.007,.040,j_),.024,k_)),u_=h_/max(length(h_),1e-3); float w_=mix(D_.w,F_.w,j_)+.035*k_,g_=smoothstep(-.3,.3,2.*u_.x*dot(l_-m_,x_)+u_.y*s_); transformed=mix(transformed,mix(m_,l_,g_)+(x_*(h_.x-(2.*g_-1.)*w_)+z_*h_.y)*A_.w,K_); } } for(int i_=0;i_<2;i_++){ vec4 j0_=${get('i_*3')},j1_=${get('i_*3+1')},j2_=${get('i_*3+2')}; push_(transformed,n_,j0_.xyz,j1_.xyz,.094*j0_.w,.064*j0_.w); push_(transformed,n_,j1_.xyz,j2_.xyz,.060*j0_.w,.045*j0_.w); } /* thighs level: the cloth lies on the seat */ vec4 a_=${get('0')},b_=${get('1')},c_=${get('3')},d_=${get('4')}; float t_=smoothstep(.27,.14,max(a_.y-b_.y,c_.y-d_.y)); if(t_>0.){ float y_=(a_.y+b_.y+c_.y+d_.y)*.25-.088*a_.w,k_=(b_.z+d_.z)*.5; transformed.y=mix(transformed.y,max(transformed.y,y_),t_*(1.-smoothstep(k_-.01,k_+.07,transformed.z))); } }`;
/** joints of the legs, and how thick they are */
/** what comes with the six joints: how stout, and where hip and knee are at rest */
export const legw = (J, i, w) => i === 1 ? J[43] : i === 2 ? J[46] : i === 4 ? J[42] : i === 5 ? J[45] : w;
export const LEGJ = [14, 15, 16, 18, 19, 20], stout = t => 1 + (t.m.heavy || 0) * .34 - (t.m.thin || 0) * .1 + (t.m.muscle || 0) * .08;
/** shader: L how loose (0..1), S from swing(), id a number of the person */
export const SWAY = (L, S, id) => `{ float l_=${L}; if(l_>.004){ vec4 s_=${S}; vec2 h_=transformed.xz; float a_=atan(position.z,position.x),q_=dot(s_.xy,h_)<0.?.45:1.,w_=sin(uTime*6.3-position.y*11.+a_*3.+${id}*1.7)*.6+sin(uTime*10.1-position.y*19.+a_*5.+${id})*.4; transformed.xz+=l_*(s_.xy*q_+s_.z*vec2(h_.y,-h_.x)); transformed.y+=l_*dot(s_.xy,s_.xy)*1.6; transformed+=objectNormal*(w_*s_.w*l_); { float c_=cos(uTime*6.3-position.y*11.+a_*3.+${id}*1.7),d_=cos(uTime*10.1-position.y*19.+a_*5.+${id}); vec2 e_=normalize(vec2(-position.z,position.x)+1e-5); objectNormal=normalize(objectNormal-l_*s_.w*(vec3(0.,-6.6*c_-7.6*d_,0.)+vec3(e_.x,0.,e_.y)*(7.*c_+7.*d_))); } } }`;
