// The film shader (same light and materials as cine.js), sixteen pixels at a time.
#include "simd.h"
#include <algorithm>
#include <cstring>

uint32_t packE5(float r, float g, float b) { const float mx = 65408.f; r = std::min(std::max(r, 0.f), mx); g = std::min(std::max(g, 0.f), mx); b = std::min(std::max(b, 0.f), mx); float m = std::max(r, std::max(g, b)); if (m < 1e-7f) return 0; int e; frexpf(m, &e); e = std::max(-15, e - 1) + 16; float d = ldexpf(1.f, e - 24); if ((int)floorf(m / d + 0.5f) == 512) { d *= 2; e++; } return (uint32_t)floorf(r / d + 0.5f) | (uint32_t)floorf(g / d + 0.5f) << 9 | (uint32_t)floorf(b / d + 0.5f) << 18 | (uint32_t)e << 27; }

FI void dec(const Tex& t, I ix, F w, F& r, F& g, F& b) {
  I c = _mm512_i32gather_epi32(ix, (const int*)t.d.data(), 4);
  if (t.fmt == 0) { const I k = i1(1023); const F q = s1(1.f / 1023.f); F x = _mm512_cvtepi32_ps(_mm512_and_si512(c, k)) * q, y = _mm512_cvtepi32_ps(_mm512_and_si512(_mm512_srli_epi32(c, 10), k)) * q, z = _mm512_cvtepi32_ps(_mm512_and_si512(_mm512_srli_epi32(c, 20), k)) * q; if (t.srgb) { x = x * x; y = y * y; z = z * z; } r = r + x * w; g = g + y * w; b = b + z * w; }
  else { const I k = i1(511); F s = _mm512_castsi512_ps(_mm512_slli_epi32(_mm512_add_epi32(_mm512_srli_epi32(c, 27), i1(127 - 24)), 23)) * w; r = r + _mm512_cvtepi32_ps(_mm512_and_si512(c, k)) * s; g = g + _mm512_cvtepi32_ps(_mm512_and_si512(_mm512_srli_epi32(c, 9), k)) * s; b = b + _mm512_cvtepi32_ps(_mm512_and_si512(_mm512_srli_epi32(c, 18), k)) * s; }
}
FI void level(const Tex& t, F u, F v, I l, F wt, F& r, F& g, F& b) { // u, v already in 0..1 for repeating textures
  I lw = _mm512_max_epi32(_mm512_srlv_epi32(i1(t.w), l), i1(1)), lh = _mm512_max_epi32(_mm512_srlv_epi32(i1(t.h), l), i1(1)), of = _mm512_permutexvar_epi32(l, _mm512_load_si512(t.off)); F x = u * _mm512_cvtepi32_ps(lw) - s1(0.5f), y = v * _mm512_cvtepi32_ps(lh) - s1(0.5f), xf = vfloor(x), yf = vfloor(y), fx = x - xf, fy = y - yf; I x0 = _mm512_cvtps_epi32(xf), y0 = _mm512_cvtps_epi32(yf), x1, y1; const I Z = _mm512_setzero_si512(), O = i1(1);
  if (t.clS) { x1 = _mm512_max_epi32(Z, _mm512_min_epi32(_mm512_add_epi32(x0, O), _mm512_sub_epi32(lw, O))); x0 = _mm512_max_epi32(Z, _mm512_min_epi32(x0, _mm512_sub_epi32(lw, O))); } else { x1 = _mm512_add_epi32(x0, O); x0 = _mm512_mask_add_epi32(x0, _mm512_cmplt_epi32_mask(x0, Z), x0, lw); x1 = _mm512_mask_sub_epi32(x1, _mm512_cmpge_epi32_mask(x1, lw), x1, lw); x0 = _mm512_max_epi32(Z, _mm512_min_epi32(x0, _mm512_sub_epi32(lw, O))); x1 = _mm512_max_epi32(Z, _mm512_min_epi32(x1, _mm512_sub_epi32(lw, O))); }
  if (t.clT) { y1 = _mm512_max_epi32(Z, _mm512_min_epi32(_mm512_add_epi32(y0, O), _mm512_sub_epi32(lh, O))); y0 = _mm512_max_epi32(Z, _mm512_min_epi32(y0, _mm512_sub_epi32(lh, O))); } else { y1 = _mm512_add_epi32(y0, O); y0 = _mm512_mask_add_epi32(y0, _mm512_cmplt_epi32_mask(y0, Z), y0, lh); y1 = _mm512_mask_sub_epi32(y1, _mm512_cmpge_epi32_mask(y1, lh), y1, lh); y0 = _mm512_max_epi32(Z, _mm512_min_epi32(y0, _mm512_sub_epi32(lh, O))); y1 = _mm512_max_epi32(Z, _mm512_min_epi32(y1, _mm512_sub_epi32(lh, O))); }
  I a = _mm512_add_epi32(of, _mm512_mullo_epi32(y0, lw)), c = _mm512_add_epi32(of, _mm512_mullo_epi32(y1, lw)); F gx = s1(1.f) - fx, gy = (s1(1.f) - fy) * wt; fy = fy * wt;
  dec(t, _mm512_add_epi32(a, x0), gx * gy, r, g, b); dec(t, _mm512_add_epi32(a, x1), fx * gy, r, g, b); dec(t, _mm512_add_epi32(c, x0), gx * fy, r, g, b); dec(t, _mm512_add_epi32(c, x1), fx * fy, r, g, b);
}
FI void tri(const Tex& t, F u, F v, F lod, F wt, F& r, F& g, F& b) {
  if (!t.clS) u = u - vfloor(u); if (!t.clT) v = v - vfloor(v); lod = vmin(vmax(lod, s1(0.f)), s1((float)(t.nl - 1))); F lf = vfloor(lod), f = lod - lf; I l0 = _mm512_cvtps_epi32(lf);
  if (_mm512_cmp_ps_mask(f, s1(0.004f), _CMP_GT_OQ)) { level(t, u, v, l0, (s1(1.f) - f) * wt, r, g, b); level(t, u, v, _mm512_min_epi32(_mm512_add_epi32(l0, i1(1)), i1(t.nl - 1)), f * wt, r, g, b); } else level(t, u, v, l0, wt, r, g, b);
}
struct UD { F u, v, ux, vx, uy, vy; };
FI V3 tex2(const Tex& t, const UD& q) {
  F r = s1(0.f), g = r, b = r; if (t.nl <= 1) { tri(t, q.u, q.v, s1(0.f), s1(1.f), r, g, b); return { r, g, b }; }
  F W = s1((float)t.w), H = s1((float)t.h), ax = q.ux * W, bx = q.vx * H, ay = q.uy * W, by = q.vy * H, lx = ax * ax + bx * bx, ly = ay * ay + by * by, mx = vmax(lx, ly), mn = vmax(vmin(lx, ly), s1(1e-12f));
  if (t.aniso > 1) { F ra = vsqrt(mx / mn); M an = gt(ra, s1(1.35f)) & gt(mx, s1(1.2f)); if (an) { F n = vmin(_mm512_roundscale_ps(ra, 0x0A), s1((float)t.aniso)); n = sel(an, n, s1(1.f)); F lod = vlog2(mx / (n * n)) * s1(0.5f), in = s1(1.f) / n; M xm = gt(lx, ly); F du = sel(xm, q.ux, q.uy), dv = sel(xm, q.vx, q.vy); int k = (int)_mm512_reduce_max_ps(n); for (int i = 0; i < k; i++) { F s = (s1(i + 0.5f) * in - s1(0.5f)); M on = lt(s1((float)i), n); tri(t, q.u + du * s, q.v + dv * s, lod, sel(on, in, s1(0.f)), r, g, b); } return { r, g, b }; } }
  tri(t, q.u, q.v, vlog2(mx) * s1(0.5f), s1(1.f), r, g, b); return { r, g, b };
}

// shadow maps hold 16-bit depth; two neighbours are read at once and the comparison is blended
FI F cmpTap(const uint16_t* map, int N, F x, F y, F z) {
  F xf = vfloor(x), yf = vfloor(y), fx = x - xf, fy = y - yf; const I Z = _mm512_setzero_si512(), m = i1(N - 2); I x0 = _mm512_max_epi32(Z, _mm512_min_epi32(_mm512_cvtps_epi32(xf), m)), y0 = _mm512_max_epi32(Z, _mm512_min_epi32(_mm512_cvtps_epi32(yf), m)), a = _mm512_add_epi32(_mm512_mullo_epi32(y0, i1(N)), x0);
  I t0 = _mm512_i32gather_epi32(a, map, 2), t1 = _mm512_i32gather_epi32(_mm512_add_epi32(a, i1(N)), map, 2), lo = i1(0xffff), zi = _mm512_cvtps_epi32(z); const F O = s1(1.f), E = s1(0.f);
  F p = sel(_mm512_cmple_epi32_mask(zi, _mm512_and_si512(t0, lo)), O, E), q = sel(_mm512_cmple_epi32_mask(zi, _mm512_srli_epi32(t0, 16)), O, E), r = sel(_mm512_cmple_epi32_mask(zi, _mm512_and_si512(t1, lo)), O, E), s = sel(_mm512_cmple_epi32_mask(zi, _mm512_srli_epi32(t1, 16)), O, E);
  return mixf(mixf(p, q, fx), mixf(r, s, fx), fy);
}
FI V3 xf(const float* m, V3 p) { return { p.x * s1(m[0]) + p.y * s1(m[4]) + p.z * s1(m[8]) + s1(m[12]), p.x * s1(m[1]) + p.y * s1(m[5]) + p.z * s1(m[9]) + s1(m[13]), p.x * s1(m[2]) + p.y * s1(m[6]) + p.z * s1(m[10]) + s1(m[14]) }; }
FI M inside(V3 c) { const F a = s1(0.004f), b = s1(0.996f); return gt(c.x, a) & gt(c.y, a) & lt(c.x, b) & lt(c.y, b) & lt(c.z, s1(1.f)); }
static const int KT = 8; // key light taps, spread over a disc that is turned for every pixel
FI F keyVis(const Lights& L, V3 p, F fx, F fy, M act) {
  const Glob& g = *L.g; V3 c = xf(g.keyMat, p); M in = inside(c) & act; if (!in || !L.key) return s1(1.f); F z = (c.z - s1(g.keyB[1])) * s1(65535.f), r = s1(g.keyB[2] * L.keyN), n = s1((float)L.keyN);
  F a = fx * s1(0.06711056f) + fy * s1(0.00583715f); a = a - vfloor(a); a = a * s1(52.9829189f); a = (a - vfloor(a)) * s1(6.2831853f); F s = vsin_(a), co = vcos_(a); F x = c.x * n - s1(0.5f), y = c.y * n - s1(0.5f), v = s1(0.f);
  static const float ox[8] = { 0.35f, -0.25f, -0.62f, 0.12f, 0.86f, -0.78f, 0.40f, -0.12f }, oy[8] = { 0.05f, 0.42f, -0.28f, -0.66f, 0.45f, 0.58f, 0.88f, -1.0f }; int T = g.keyTaps > 0 ? (int)g.keyTaps : KT;
  for (int i = 0; i < T; i++) { F dx = (s1(ox[i]) * co - s1(oy[i]) * s) * r, dy = (s1(ox[i]) * s + s1(oy[i]) * co) * r; v = v + cmpTap(L.key, L.keyN, x + dx, y + dy, z); } return sel(in, v * s1(1.f / T), s1(1.f));
}
FI F skyVis(const Lights& L, V3 p, V3 n, M act) {
  const Glob& g = *L.g; V3 q = p - v3(g.domeC); M in = le(dot(q, q), s1(g.domeC[3] * g.domeC[3])) & act; if (!in || !L.dome) return s1(1.f); F s = s1(0.f), w = s; int N = L.domeN;
  for (int i = 0; i < (int)g.nDome; i++) { F k = dot(n, v3(g.domeDir[i])) * s1(0.85f) + s1(0.15f); M mk = gt(k, s1(0.f)) & in; if (!mk) continue; V3 c = xf(g.domeMat[i], p); M ok = inside(c) & mk; F v = s1(1.f); if (ok) v = sel(ok, cmpTap(L.dome + (size_t)i * N * N, N, c.x * s1((float)N) - s1(0.5f), c.y * s1((float)N) - s1(0.5f), (c.z - s1(0.0012f)) * s1(65535.f)), v); k = sel(mk, k, s1(0.f)); s = s + k * v; w = w + k; }
  return sel(in, s / vmax(w, s1(1e-3f)), s1(1.f));
}
FI V3 shE(const Glob& g, V3 n) { F c[9] = { s1(1.f), n.y, n.z, n.x, n.x * n.y, n.y * n.z, s1(3.f) * n.z * n.z - s1(1.f), n.x * n.z, n.x * n.x - n.y * n.y }; F r = s1(0.f), q = r, b = r; for (int i = 0; i < 9; i++) { r = r + s1(g.sh[i][0]) * c[i]; q = q + s1(g.sh[i][1]) * c[i]; b = b + s1(g.sh[i][2]) * c[i]; } const F z = s1(0.f); return { vmax(r, z), vmax(q, z), vmax(b, z) }; }
FI V3 envL(const Lights& L, V3 r, F rough) { F a = s1(0.f), b = a, c = a; if (!L.env) return { a, b, c }; F u = vatan2(r.x, r.z) * s1(0.15915494f) + s1(0.5f), v = vasin(vmin(vmax(r.y, s1(-1.f)), s1(1.f))) * s1(0.31830989f) + s1(0.5f); tri(*L.env, u, v, vsqrt(sat(rough)) * s1(5.f), s1(1.f), a, b, c); return { a, b, c }; }
FI F p5(F x) { F a = x * x; return a * a * x; }
FI F ggx(V3 N, V3 V, V3 L, F r) { V3 H = norm(L + V); F z = s1(0.f), nh = vmax(dot(N, H), z), lh = vmax(dot(L, H), z), a = r * r, a2 = a * a, d = nh * nh * (a2 - s1(1.f)) + s1(1.f); return vmin(a2 / (s1(12.566f) * d * d * vmax(s1(0.1f), lh * lh) * (r + s1(0.5f))), s1(24.f)); }
FI V3 c3(const float* p) { return v3(p); }

void shade16(const Mat& m, const Lights& L, const ViewP& vw, const In& in, V3& out, F& vzo) {
  const Glob& g = *L.g; const uint32_t fl = m.flags; const float* p = m.p; const F O = s1(1.f), Z = s1(0.f); V3 alb = v3(p); UD q;
  if (fl & (MAP | NMAP | OMAP | EMAP)) { F ru = s1(p[17]), rv = s1(p[18]); q = { in.u * ru, in.v * rv, in.dux * ru, in.dvx * rv, in.duy * ru, in.dvy * rv }; }
  if (fl & MAP) alb = alb * tex2(*m.map, q); if (fl & VCOL) alb = alb * in.col; V3 emi = v3(p + 3); if (fl & EMAP) emi = emi * tex2(*m.emi, q);
  F vz = Z - (in.P.x * s1(vw.vrow[0]) + in.P.y * s1(vw.vrow[1]) + in.P.z * s1(vw.vrow[2]) + s1(vw.vrow[3])); V3 col;
  if (fl & UNLIT) col = alb + emi;
  else {
    V3 V = norm(v3(vw.cam) - in.P), Ng = norm(in.N); if ((fl & TWOSIDE) && in.back) Ng = sel3(in.back, Ng * s1(-1.f), Ng); V3 N = Ng;
    if (fl & NMAP) { V3 a = cross(in.dPy, N), b = cross(N, in.dPx), T = a * q.ux + b * q.uy, B = a * q.vx + b * q.vy; F d = vmax(dot(T, T), dot(B, B)), sc = rsq(d), nk = s1(p[16]); V3 t = tex2(*m.nor, q); F mx = (t.x * s1(2.f) - O) * nk, my = (t.y * s1(2.f) - O) * nk, mz = t.z * s1(2.f) - O; N = sel3(gt(d, s1(1e-24f)), norm(T * (sc * mx) + B * (sc * my) + N * mz), N); }
    F rough = s1(p[6]), metal = s1(p[7]), coat = s1(p[8]); if (fl & OMAP) { V3 o = tex2(*m.orm, q); coat = coat * o.x; rough = rough * o.y; metal = metal * o.z; }
    rough = vmin(vmax(rough, s1(0.045f)), O); F nv = vmax(dot(N, V), s1(1e-3f)); F sp0 = s1(p[10]); V3 F0 = mix3({ sp0 * s1(0.04f), sp0 * s1(0.04f), sp0 * s1(0.04f) }, alb, metal), dif = alb * (O - metal);
    F eps = s1(g.keyB[0]); V3 p1 = in.P + Ng * eps; F ao = skyVis(L, in.P + Ng * (eps * s1(1.6f)), Ng, in.act), kv = keyVis(L, p1, in.fx, in.fy, in.act); V3 spec = { Z, Z, Z }, E, kc = c3(g.keyCol); F so;
    const bool set = fl & SET;
    if (set) { F k = s1(g.bakeI) * mixf(O, ao, s1(g.aoSet)); E = in.ex * v3(g.setTint) * k; kc = kc * s1(g.keySet); so = mixf(O, ao, s1(0.5f)) * sat((in.ex.x + in.ex.y + in.ex.z) * s1(0.8f) + s1(0.25f)); }
    else { ao = mixf(O, ao, s1(g.aoChar)); E = (shE(g, N) * s1(g.envI) + mix3(v3(g.ambD), v3(g.ambU), N.y * s1(0.5f) + s1(0.5f))) * ao; so = sat(ao * s1(1.15f)); }
    V3 kd = v3(g.keyDir); F knl = dot(N, kd);
    if (fl & HAIR) {
      V3 hT = norm(in.ex + N * ((in.rnd - s1(0.5f)) * s1(0.25f))), Hh = norm(kd + V), hc = v3(p + 21); F t1 = dot(norm(hT - N * s1(0.12f)), Hh), t2 = dot(norm(hT + N * s1(0.16f)), Hh), a1 = vpow(vmax(Z, O - t1 * t1), 55.f), a2 = vpow(vmax(Z, O - t2 * t2), 13.f), kl = mixf(kv, O, s1(0.12f)), at = smooth(-0.25f, 0.4f, knl) * kl;
      E += kc * (sat((knl + s1(0.35f)) * s1(1.f / 1.35f)) * kl); spec += kc * at * (hc * (a1 * s1(p[19] * 0.09f) * (s1(0.5f) + in.rnd)) + dif * (a2 * s1(p[20] * 0.8f)));
      for (int i = 0; i < 2; i++) { V3 l = v3(g.rimDir[i]), rc = v3(g.rimCol[i]); F nl = dot(N, l), t = dot(hT, norm(l + V)), s = vpow(vmax(Z, O - t * t), 20.f); E += rc * (sat((nl + s1(0.3f)) * s1(1.f / 1.3f)) * so); spec += rc * (smooth(-0.2f, 0.5f, nl) * s * so) * (dif * s1(0.9f) + hc * (s1(0.05f) * in.rnd)); }
    } else {
      if (fl & SKIN) { const float wr[3] = { 0.42f, 0.17f, 0.11f }, sm[3] = { 0.10f, 0.03f, 0.02f }; F* e[3] = { &E.x, &E.y, &E.z }; F k[3] = { kc.x, kc.y, kc.z }; for (int i = 0; i < 3; i++) *e[i] = *e[i] + k[i] * vpow(sat((knl + s1(wr[i])) * s1(1.f / (1.f + wr[i]))), 1.15f) * mixf(kv, O, s1(sm[i])); }
      else E += kc * (vmax(knl, Z) * kv);
      F kp = vmax(knl, Z); spec += kc * (kp * kv * ggx(N, V, kd, rough)) * (F0 * s1(0.98f) + V3{ s1(0.02f), s1(0.02f), s1(0.02f) });
      if (!set) for (int i = 0; i < 2; i++) { if (g.rimCol[i][0] + g.rimCol[i][1] + g.rimCol[i][2] <= 0) continue; V3 l = v3(g.rimDir[i]), rc = v3(g.rimCol[i]); F nl = vmax(dot(N, l), Z) * so; E += rc * nl; if (fl & SKIN) spec += rc * (nl * ggx(N, V, l, s1(0.55f)) * s1(0.02f)); else { F fr = p5(O - nv); spec += rc * (nl * ggx(N, V, l, vmax(rough, s1(0.2f)))) * (F0 * (O - fr) + V3{ fr, fr, fr }); } }
    }
    if (!set) E += v3(g.fillCol) * (vmax(dot(N, v3(g.fillDir)) * s1(0.7f) + s1(0.3f), Z) * so);
    for (int i = 0; i < (int)g.npl; i++) { V3 d = v3(g.pl[i]) - in.P; F d2 = dot(d, d), rr = s1(g.pl[i][3] * g.pl[i][3]); M ok = lt(d2, rr); if (!(ok & in.act)) continue; F a = vmax(O - d2 / rr, Z); F at = a * a / (d2 + s1(0.08f)); at = at / (O + at * s1(std::max(g.pc[i][0], std::max(g.pc[i][1], g.pc[i][2])) * 0.3f)); V3 l = d * rsq(d2 + s1(1e-4f)), c = v3(g.pc[i]) * at; F nl = dot(N, l); E += c * vmax(nl * s1(0.8f) + s1(0.2f), Z); if (!(fl & HAIR)) spec += c * (vmax(nl, Z) * ggx(N, V, l, vmax(rough, s1(0.15f)))) * F0; }
    if (fl & HAIR) col = dif * E + spec;
    else {
      V3 R = N * (s1(2.f) * dot(N, V)) - V; F rx = O - rough, ry = s1(0.0425f) - rough * s1(0.0275f), rz = s1(1.04f) - rough * s1(0.572f), rw = rough * s1(0.022f) - s1(0.04f), a4 = vmin(rx * rx, vexp2(nv * s1(-9.28f))) * rx + ry, A = a4 * s1(-1.04f) + rz, B = a4 * s1(1.04f) + rw; F ek = s1(g.envI * p[12]) * so; V3 pre = envL(L, R, rough) * ek;
      if ((fl & MIRROR) && L.mir && g.mirI > 0) { F r = Z, gg = Z, b = Z, u = in.fx * s1(1.f / vw.W) + (N.x - Ng.x) * s1(0.08f), v = in.fy * s1(1.f / vw.H) + (N.z - Ng.z) * s1(0.08f); tri(*L.mir, u, v, s1(p[29]), O, r, gg, b); pre = mix3(pre, { r, gg, b }, s1(g.mirI)); }
      F sb = B * sp0; col = dif * E + spec + pre * (F0 * A + V3{ sb, sb, sb });
      if (fl & SHEEN) col += v3(p + 13) * E * (p5(O - nv) * s1(0.9f) + s1(0.06f));
      if (fl & COAT) { M cm = gt(coat, s1(0.01f)) & in.act; if (cm) { coat = sel(cm, coat, Z); F nc = vmax(dot(Ng, V), s1(1e-3f)), fc = (s1(0.04f) + s1(0.96f) * p5(O - nc)) * coat, cr = s1(p[9]); V3 Nc = norm((N + Ng) * s1(0.5f)), Rc = Nc * (s1(2.f) * dot(Nc, V)) - V, cs = envL(L, Rc, cr) * (ek * fc); F kn = vmax(dot(Nc, kd), Z); cs += kc * (kn * kv * ggx(Nc, V, kd, vmax(cr, s1(0.08f))) * s1(0.05f) * coat);
        if (!set) for (int i = 0; i < 2; i++) { V3 l = v3(g.rimDir[i]); F nl = vmax(dot(Nc, l), Z); cs += v3(g.rimCol[i]) * (nl * so * ggx(Nc, V, l, vmax(cr, s1(0.12f))) * (s1(0.05f) + fc) * sel(cm, O, Z)); } col = col * (O - fc) + cs; } }
    }
    col += emi;
  }
  if (!(fl & NOFOG) && g.fogP[0] > 0) { F f = O - vexp(vz * s1(-g.fogP[0]) * vexp(vmax(Z, in.P.y - s1(g.fogP[2])) * s1(-g.fogP[1]))); col = mix3(col, v3(g.fogC), sat(f)); }
  const F mx = s1(50.f); out = { vmin(col.x, mx), vmin(col.y, mx), vmin(col.z, mx) }; vzo = vz;
}

// ---------------------------------------------------------------- glows, fire, smoke, glass
FI F h2(I x, I y) { I h = _mm512_add_epi32(_mm512_mullo_epi32(x, i1(374761393)), _mm512_mullo_epi32(y, i1(668265263))); h = _mm512_mullo_epi32(_mm512_xor_si512(h, _mm512_srli_epi32(h, 13)), i1(1274126177)); h = _mm512_xor_si512(h, _mm512_srli_epi32(h, 16)); return _mm512_cvtepi32_ps(_mm512_and_si512(h, i1(0xffff))) * s1(1.f / 65535.f); }
FI F ns(F x, F y) { F xf = vfloor(x), yf = vfloor(y), fx = x - xf, fy = y - yf; fx = fx * fx * (s1(3.f) - s1(2.f) * fx); fy = fy * fy * (s1(3.f) - s1(2.f) * fy); I a = _mm512_cvtps_epi32(xf), b = _mm512_cvtps_epi32(yf), o = i1(1), a1 = _mm512_add_epi32(a, o), b1 = _mm512_add_epi32(b, o); return mixf(mixf(h2(a, b), h2(a1, b), fx), mixf(h2(a, b1), h2(a1, b1), fx), fy); }
FI F fb(F x, F y) { F s = s1(0.f); float a = 0.5f; for (int i = 0; i < 4; i++) { s = s + ns(x, y) * s1(a); x = x * s1(2.07f) + s1(3.7f); y = y * s1(2.07f) + s1(3.7f); a *= 0.5f; } return s; }
FI F ss(float a, float b, F x) { return smooth(a, b, x); }
FI F texA(const Tex& t, F u, F v) { UD q = { u, v, s1(0.f), s1(0.f), s1(0.f), s1(0.f) }; F r = s1(0.f), g = r, b = r; tri(t, u, v, s1(0.f), s1(1.f), r, g, b); (void)q; return r; }
void shadeGlass(const Mat& m, const Lights& L, const ViewP& vw, const In& in, V3& out, F& a) {
  const F O = s1(1.f), Z = s1(0.f); const float* p = m.p; if (!m.fx) { V3 c; F vz; shade16(m, L, vw, in, c, vz); F op = s1(p[11]); if (m.alp) { F ru = s1(p[17]), rv = s1(p[18]); UD q = { in.u * ru, in.v * rv, in.dux * ru, in.dvx * rv, in.duy * ru, in.dvy * rv }; op = op * tex2(*m.alp, q).x; } if (m.flags & VCOL) op = op * in.rnd; op = sat(op); out = c * op; a = (m.flags & ADDB) ? Z : op; return; }
  const V3 C = v3(p); const float T = p[3], A = p[4]; F f = Z; V3 col = C; a = Z; F e = Z; V3 N{}, V{}; if (m.fx == 1 || m.fx == 2 || m.fx == 4 || m.fx == 5 || m.fx == 6 || m.fx == 12 || m.fx == 16) { N = norm(in.N); V = norm(v3(vw.cam) - in.P); e = absf(dot(N, V)); }
  switch (m.fx) {
    case 1: { F g = O - e, r = ss(0.75f, 1.f, vsin_((O - in.v) * s1(30.f) - s1(T * 9.f)) * s1(0.5f) + s1(0.5f)); f = s1(0.10f) + s1(0.22f) * g * g + s1(0.16f) * r * (s1(0.4f) + g); f = f * mixf(s1(0.55f), O, in.v) * ss(0.f, 0.16f, in.v) * (s1(0.85f) + s1(0.25f) * ns(in.u * s1(24.f), in.v * s1(3.f) + s1(T * 2.f))); break; }
    case 2: { const float l = p[5]; F k = sat(in.ex.z * s1(1.f / l)), n = ns(vatan2(in.ex.x, in.ex.y) * s1(2.f), in.ex.z * s1(10.f / l) - s1(T * 16.f)); f = vpow(vmax(O - k, s1(1e-5f)), 2.4f) * (s1(0.45f) + s1(0.9f) * n) * vpow(vmax(e, s1(1e-5f)), 1.5f); float mx = std::max(p[0], std::max(p[1], p[2])); col = mix3(C, v3(mx, mx, mx), vpow(vmax(O - k, s1(1e-5f)), 6.f) * s1(0.45f) * e); break; }
    case 3: { F x = in.u - s1(0.5f), y = in.v - s1(0.5f), d = vsqrt(x * x + y * y) * s1(2.f); f = vpow(vmax(O - d, s1(1e-5f)), 2.6f); f = sel(lt(d, O), f, Z); break; }
    case 4: { F g = vpow(vmax(O - e, s1(1e-5f)), 2.4f); V3 h = norm(V + v3(0.4f, 0.8f, 0.4f)); (void)h; V3 rt = norm(cross(v3(0.f, 1.f, 0.f), V)), up = cross(V, rt); F nx = dot(N, rt), ny = dot(N, up), rr = vsqrt(nx * nx + ny * ny) + s1(1e-5f), c1 = (nx * s1(-0.72f) + ny * s1(0.694f)) / rr, c2 = (nx * s1(0.80f) + ny * s1(0.60f)) / rr; F sp = ss(0.86f, 0.93f, c1) * ss(0.70f, 0.735f, rr) * (O - ss(0.80f, 0.835f, rr)) * s1(0.62f) + ss(0.965f, 0.985f, c2) * ss(0.74f, 0.765f, rr) * (O - ss(0.80f, 0.825f, rr)) * s1(0.4f); out = C * (g * s1(0.75f) + s1(0.04f)) + V3{ sp, sp, sp }; out = out * s1(A); return; }
    case 5: { F an = vatan2(in.ex.x, in.ex.z) * s1(1.f / 6.2832f), y = in.ex.y, q = an * s1(3.f) + y * s1(1.6f) - s1(T * 3.4f); F st = ss(0.45f, 0.85f, ns((q - vfloor(q)) * s1(7.f), y * s1(6.f) - s1(T * 2.f)) * s1(0.6f) + s1(0.5f) * absf(vsin_(q * s1(3.1416f)))); f = (s1(0.12f) + s1(0.75f) * st) * (s1(1.35f) - e) * ss(0.f, 0.12f, y) * (O - ss(0.7f, 1.f, y)); break; }
    case 6: { F n = ns(in.u * s1(9.f) + in.ex.z * s1(5.f), in.ex.z * s1(14.f) - s1(T * 12.f)); f = e * e * (s1(0.45f) + s1(0.9f) * n); break; }
    case 7: { F r = vsqrt(in.ex.x * in.ex.x + in.ex.z * in.ex.z), k = ss(0.55f, 0.96f, r); f = k * k * k * (O - ss(0.97f, 1.f, r)); break; }
    case 8: { F px = (in.u - s1(0.5f)) * s1(2.f), py = in.v * s1(1.25f) - s1(0.14f); px = px + s1(p[5]) * py * py; F y = vmax(py, Z), n = fb(px * s1(2.4f), py * s1(2.f) - s1(T * 2.6f)), n2 = fb(px * s1(5.f) + s1(9.f), py * s1(3.6f) - s1(T * 4.2f)), w = s1(0.42f) * vpow(vmax(sat(O - y), s1(1e-5f)), 0.75f) * ss(-0.14f, 0.14f, py), d = absf(px + (n - s1(0.5f)) * s1(0.85f) * y) / vmax(w, s1(0.001f)); f = (O - ss(0.15f, 1.05f, d + (n2 - s1(0.35f)) * s1(0.9f) * (s1(0.25f) + y))) * (O - ss(0.55f, 1.05f, y + (n - s1(0.4f)) * s1(0.6f))); V3 c = mix3(v3(0.9f, 0.08f, 0.01f), v3(1.f, 0.42f, 0.05f), ss(0.1f, 0.55f, f)); c = mix3(c, v3(1.f, 0.86f, 0.42f), ss(0.55f, 0.98f, f)); c = mix3(c, v3(0.25f, 0.4f, 1.f), (O - ss(0.f, 0.22f, py)) * f * s1(0.35f)); out = c * (f * s1(3.4f * A)); return; }
    case 9: { F d = vsqrt(in.u * in.u + in.v * in.v); f = vpow(vmax(O - d, s1(1e-5f)), 2.2f) + s1(0.9f) * (O - ss(0.f, 0.3f, d)); f = sel(lt(d, O), f, Z); out = in.col * (f * in.rnd); return; }
    case 10: { F d = vsqrt(in.u * in.u + in.v * in.v), n = fb(in.u * s1(1.6f) + in.ex.x, in.v * s1(1.6f) + in.ex.x); a = (O - ss(0.f, 1.f, d + (n - s1(0.45f)) * s1(0.7f))) * in.rnd; out = in.col * a; return; }
    case 11: { F q = absf(in.rnd), k = vexp(q * q * s1(-4.f)) * s1(0.55f) + (O - ss(0.12f, 0.32f, q)) * s1(2.4f), mx = vmax(in.col.x, vmax(in.col.y, in.col.z)); out = mix3(in.col, { mx, mx, mx }, (O - ss(0.05f, 0.3f, q)) * s1(0.7f)) * k; return; }
    case 12: { F g0 = O - e, g3 = g0 * g0 * g0, g = ss(0.93f, 1.f, absf(vsin_(vatan2(in.ex.x, in.ex.z) * s1(6.f) + s1(T * 0.4f)))) + ss(0.95f, 1.f, absf(vsin_(in.ex.y * s1(9.f) - s1(T * 1.5f)))); f = (g3 * s1(1.5f) + g * s1(0.16f) * g3 + s1(0.02f)) * (s1(0.7f) + s1(0.6f) * fb(in.ex.x * s1(3.f) + s1(T), in.ex.y * s1(3.f) + s1(T))); break; }
    case 16: { F r = O - e, g = r * r, z = in.v, st = ss(0.52f, 0.8f, absf(vsin_(z * s1(p[5]) + s1(2.2f) * absf(vsin_(in.u * s1(6.2832f))) + fb(in.u * s1(5.f), z * s1(7.f)) * s1(2.2f)))) * s1(p[6]), fl = s1(0.6f) + s1(0.8f) * fb(in.u * s1(5.f), z * s1(9.f) - s1(T * 1.6f)); f = (g * s1(1.05f) + s1(0.1f) + st * s1(0.42f)) * fl; M ey = lt(s1(5.f), z); f = sel(ey, s1(3.f), f); F hot = g * g * s1(0.5f); col = C + V3{ hot, hot, hot }; break; }
    case 13: { F u = in.u + (fb(in.u * s1(5.f) + s1(T), in.v * s1(5.f) + s1(T)) - s1(0.47f)) * s1(0.035f), v = in.v + (fb(in.u * s1(5.f) - s1(T - 7.f), in.v * s1(5.f) - s1(T - 7.f)) - s1(0.47f)) * s1(0.035f); F t = m.alp ? texA(*m.alp, u, v) : Z, n = fb(in.u * s1(6.f), in.v * s1(5.f) - s1(T * 2.f)); f = t * (s1(0.7f) + s1(0.8f) * n) * s1(1.9f); break; }
    case 15: { F d = vsqrt(in.u * in.u + in.v * in.v); a = (O - ss(0.5f, 1.f, d)) * in.rnd; out = in.col * a; return; }
    case 14: { F t = m.alp ? texA(*m.alp, in.u, in.v) : Z; a = t * in.rnd * s1(A); out = C * a; return; }
  } out = col * (f * s1(A));
}

// smaller copies of a picture for clean far-away detail
void buildMips(Tex& t) {
  int w = t.w, h = t.h, l = 0; size_t tot = 0; int lw = w, lh = h; while (true) { t.off[l] = (int)tot; tot += (size_t)lw * lh; if ((lw == 1 && lh == 1) || l == 15) break; lw = std::max(1, lw >> 1); lh = std::max(1, lh >> 1); l++; } t.nl = l + 1; t.d.resize(tot);
  auto rd = [&](uint32_t c, float* o) { if (t.fmt == 0) { for (int k = 0; k < 3; k++) { o[k] = ((c >> (10 * k)) & 1023) / 1023.f; if (t.srgb) o[k] *= o[k]; } } else { float s = ldexpf(1.f, (int)(c >> 27) - 24); for (int k = 0; k < 3; k++) o[k] = ((c >> (9 * k)) & 511) * s; } };
  auto wr = [&](const float* o) -> uint32_t { if (t.fmt) return packE5(o[0], o[1], o[2]); uint32_t c = 0; for (int k = 0; k < 3; k++) { float v = t.srgb ? sqrtf(std::max(0.f, o[k])) : o[k]; c |= (uint32_t)(std::min(1.f, v) * 1023.f + 0.5f) << (10 * k); } return c; };
  for (int i = 1; i < t.nl; i++) { int pw = std::max(1, w >> (i - 1)), ph = std::max(1, h >> (i - 1)), nw = std::max(1, w >> i), nh = std::max(1, h >> i); const uint32_t* s = &t.d[t.off[i - 1]]; uint32_t* d = &t.d[t.off[i]]; for (int y = 0; y < nh; y++) for (int x = 0; x < nw; x++) { float a[3] = { 0, 0, 0 }, c[3]; int x0 = std::min(pw - 1, x * 2), x1 = std::min(pw - 1, x * 2 + 1), y0 = std::min(ph - 1, y * 2), y1 = std::min(ph - 1, y * 2 + 1); for (int k = 0; k < 4; k++) { rd(s[(size_t)(k & 2 ? y1 : y0) * pw + (k & 1 ? x1 : x0)], c); for (int e = 0; e < 3; e++) a[e] += c[e] * 0.25f; } d[(size_t)y * nw + x] = wr(a); } }
}
