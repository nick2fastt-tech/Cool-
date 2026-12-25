// Works out soft bounced light for a film set: direct light from round and flat lamps with soft shadows, then several
// bounces between surfaces. Input: one binary file written by the page. Output: light (r,g,b) for every point.
// g++ -O3 -march=native -ffast-math -pthread bake.cpp -o bake
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <thread>
#include <unordered_map>
#include <vector>
struct V { float x, y, z; };
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, float k) { return {a.x * k, a.y * k, a.z * k}; }
static inline V mul(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline float len(V a) { return std::sqrt(dot(a, a)); }
static inline V norm(V a) { float l = len(a); return l > 1e-12f ? a * (1 / l) : V{0, 1, 0}; }
struct Node { V lo, hi; int a, n; }; // n > 0 leaf: triangles a..a+n; else children a, a+1
struct Tri { V p, e1, e2; int id; };
struct Light { int type; V p, u, v, c; float r, range; }; // 0 sphere, 1 rectangle (u,v half sides, shines along u x v), 2 far sun (p = direction to it, r = softness), 3 spot (u = aim, v.x inner cos, v.y outer cos)
std::vector<Tri> T; std::vector<Node> N;
static void build(int ni, int a, int b, std::vector<V>& c) {
  V lo{1e9, 1e9, 1e9}, hi{-1e9, -1e9, -1e9}, cl = lo, ch = hi;
  for (int i = a; i < b; i++) { V q[3] = {T[i].p, T[i].p + T[i].e1, T[i].p + T[i].e2}; for (V& w : q) { lo = {std::min(lo.x, w.x), std::min(lo.y, w.y), std::min(lo.z, w.z)}; hi = {std::max(hi.x, w.x), std::max(hi.y, w.y), std::max(hi.z, w.z)}; } V m = (q[0] + q[1] + q[2]) * (1 / 3.f); cl = {std::min(cl.x, m.x), std::min(cl.y, m.y), std::min(cl.z, m.z)}; ch = {std::max(ch.x, m.x), std::max(ch.y, m.y), std::max(ch.z, m.z)}; }
  N[ni].lo = lo; N[ni].hi = hi; N[ni].a = a; N[ni].n = b - a; if (b - a <= 4) return;
  float best = 1e30f; int ax = -1, bs = 0; const int B = 16; float ext[3] = {ch.x - cl.x, ch.y - cl.y, ch.z - cl.z}, c0[3] = {cl.x, cl.y, cl.z}; auto cen = [&](int i, int k) { V m = T[i].p + (T[i].e1 + T[i].e2) * (1 / 3.f); return k == 0 ? m.x : k == 1 ? m.y : m.z; };
  auto area = [](V l, V h) { V d = h - l; return d.x * d.y + d.y * d.z + d.z * d.x; };
  for (int k = 0; k < 3; k++) { if (ext[k] < 1e-7f) continue; int cnt[B] = {0}; V bl[B], bh[B]; for (int i = 0; i < B; i++) bl[i] = {1e9, 1e9, 1e9}, bh[i] = {-1e9, -1e9, -1e9}; for (int i = a; i < b; i++) { int q = std::min(B - 1, int((cen(i, k) - c0[k]) / ext[k] * B)); cnt[q]++; V w[3] = {T[i].p, T[i].p + T[i].e1, T[i].p + T[i].e2}; for (V& p : w) { bl[q] = {std::min(bl[q].x, p.x), std::min(bl[q].y, p.y), std::min(bl[q].z, p.z)}; bh[q] = {std::max(bh[q].x, p.x), std::max(bh[q].y, p.y), std::max(bh[q].z, p.z)}; } }
    float ra[B]; int rc[B]; V l{1e9, 1e9, 1e9}, h{-1e9, -1e9, -1e9}; int n = 0; for (int i = B - 1; i > 0; i--) { l = {std::min(l.x, bl[i].x), std::min(l.y, bl[i].y), std::min(l.z, bl[i].z)}; h = {std::max(h.x, bh[i].x), std::max(h.y, bh[i].y), std::max(h.z, bh[i].z)}; n += cnt[i]; ra[i] = n ? area(l, h) : 0; rc[i] = n; } l = {1e9, 1e9, 1e9}; h = {-1e9, -1e9, -1e9}; n = 0;
    for (int i = 0; i < B - 1; i++) { l = {std::min(l.x, bl[i].x), std::min(l.y, bl[i].y), std::min(l.z, bl[i].z)}; h = {std::max(h.x, bh[i].x), std::max(h.y, bh[i].y), std::max(h.z, bh[i].z)}; n += cnt[i]; if (!n || !rc[i + 1]) continue; float cost = area(l, h) * n + ra[i + 1] * rc[i + 1]; if (cost < best) best = cost, ax = k, bs = i; } }
  int m; if (ax < 0) m = (a + b) / 2; else { m = std::partition(T.begin() + a, T.begin() + b, [&](const Tri& t) { V q = t.p + (t.e1 + t.e2) * (1 / 3.f); float x = ax == 0 ? q.x : ax == 1 ? q.y : q.z; return std::min(B - 1, int((x - c0[ax]) / ext[ax] * B)) <= bs; }) - T.begin(); if (m == a || m == b) m = (a + b) / 2; }
  int l = N.size(); N.push_back({}); N.push_back({}); N[ni].a = l; N[ni].n = 0; build(l, a, m, c); build(l + 1, m, b, c);
}
struct Hit { float t, u, v; int id; bool back; };
static bool trace(V o, V d, float tm, Hit* h) { // any hit when h is null
  V inv{1 / (std::fabs(d.x) < 1e-9f ? 1e-9f : d.x), 1 / (std::fabs(d.y) < 1e-9f ? 1e-9f : d.y), 1 / (std::fabs(d.z) < 1e-9f ? 1e-9f : d.z)}; int st[64], sp = 0; st[sp++] = 0; bool any = false;
  while (sp) { const Node& n = N[st[--sp]]; float x0 = (n.lo.x - o.x) * inv.x, x1 = (n.hi.x - o.x) * inv.x, y0 = (n.lo.y - o.y) * inv.y, y1 = (n.hi.y - o.y) * inv.y, z0 = (n.lo.z - o.z) * inv.z, z1 = (n.hi.z - o.z) * inv.z; float a = std::max(std::max(std::min(x0, x1), std::min(y0, y1)), std::max(std::min(z0, z1), 0.f)), b = std::min(std::min(std::max(x0, x1), std::max(y0, y1)), std::min(std::max(z0, z1), tm)); if (a > b) continue;
    if (n.n) { for (int i = n.a; i < n.a + n.n; i++) { const Tri& t = T[i]; V p = cross(d, t.e2); float det = dot(t.e1, p); if (std::fabs(det) < 1e-12f) continue; float id = 1 / det; V s = o - t.p; float u = dot(s, p) * id; if (u < 0 || u > 1) continue; V q = cross(s, t.e1); float v = dot(d, q) * id; if (v < 0 || u + v > 1) continue; float tt = dot(t.e2, q) * id; if (tt > 1e-4f && tt < tm) { if (!h) return true; tm = tt; h->t = tt; h->u = u; h->v = v; h->id = t.id; h->back = det < 0; any = true; } } }
    else { V m0 = (N[n.a].lo + N[n.a].hi) * 0.5f - o, m1 = (N[n.a + 1].lo + N[n.a + 1].hi) * 0.5f - o; if (dot(m0, d) < dot(m1, d)) { st[sp++] = n.a + 1; st[sp++] = n.a; } else { st[sp++] = n.a; st[sp++] = n.a + 1; } } }
  return any;
}
struct Rng { uint64_t s; float f() { s ^= s << 13; s ^= s >> 7; s ^= s << 17; return (s >> 40) / 16777216.f; } };
int main(int argc, char** argv) {
  FILE* f = fopen(argv[1], "rb"); if (!f) return 1; int32_t h[8]; if (fread(h, 4, 8, f) != 8) return 1; int nv = h[0], nt = h[1], nl = h[2], nm = h[3], rays = argc > 3 ? atoi(argv[3]) : h[4], bounces = h[5]; float sky[8]; if (fread(sky, 4, 8, f) != 8) return 1;
  std::vector<V> P(nv), Nn(nv); std::vector<int32_t> mat(nv), ix(nt * 3), flags(nt); std::vector<V> alb(nm), emi(nm); std::vector<float> lf(nl * 16);
  size_t ok = fread(P.data(), 12, nv, f); ok += fread(Nn.data(), 12, nv, f); ok += fread(mat.data(), 4, nv, f); ok += fread(ix.data(), 4, nt * 3, f); ok += fread(flags.data(), 4, nt, f); ok += fread(alb.data(), 12, nm, f); ok += fread(emi.data(), 12, nm, f); ok += fread(lf.data(), 4, nl * 16, f); fclose(f);
  std::vector<Light> L(nl); for (int i = 0; i < nl; i++) { float* q = &lf[i * 16]; L[i] = {(int)q[0], {q[1], q[2], q[3]}, {q[4], q[5], q[6]}, {q[7], q[8], q[9]}, {q[10], q[11], q[12]}, q[13], q[14]}; }
  for (int i = 0; i < nt; i++) if (!(flags[i] & 1)) { V a = P[ix[i * 3]], b = P[ix[i * 3 + 1]], c = P[ix[i * 3 + 2]]; T.push_back({a, b - a, c - a, i}); }
  N.reserve(T.size() * 2 + 4); N.push_back({}); std::vector<V> dummy; build(0, 0, T.size(), dummy);
  std::vector<V> E(nv), D(nv), I(nv); int nth = std::max(1u, std::thread::hardware_concurrency());
  auto par = [&](auto fn) { std::atomic<int> nx{0}; std::vector<std::thread> th; for (int k = 0; k < nth; k++) th.emplace_back([&] { int i; while ((i = nx.fetch_add(512)) < nv) for (int j = i; j < std::min(nv, i + 512); j++) fn(j); }); for (auto& t : th) t.join(); };
  par([&](int i) { Rng r{(uint64_t)(i + 1) * 0x9E3779B97F4A7C15ull}; for (int k = 0; k < 4; k++) r.f(); V n = norm(Nn[i]), o = P[i] + n * 0.012f, s{0, 0, 0};
    for (auto& l : L) { int ns = l.type == 2 ? 16 : (l.r > 0.02f || l.type == 1) ? 16 : 4; V c{0, 0, 0};
      for (int k = 0; k < ns; k++) { float a = r.f(), b = r.f(); V d; float dist, w = 1;
        if (l.type == 2) { d = norm(l.p + V{(a - .5f), (b - .5f), (r.f() - .5f)} * (2 * l.r)); dist = 200; }
        else { V q = l.p; if (l.type == 1) q = l.p + l.u * (2 * a - 1) + l.v * (2 * b - 1); else { float z = 2 * a - 1, ph = 6.2832f * b, rr = std::sqrt(1 - z * z); q = l.p + V{rr * std::cos(ph), z, rr * std::sin(ph)} * l.r; } d = q - o; float d2 = dot(d, d); dist = std::sqrt(d2); d = d * (1 / dist); float rg = std::max(0.f, 1 - d2 / (l.range * l.range)); w = rg * rg / (d2 + 0.05f); if (l.type == 1) w *= std::max(0.f, -dot(norm(cross(l.u, l.v)), d)); if (l.type == 3) { float ca = -dot(l.u, d); float q2 = std::clamp((ca - l.v.y) / std::max(1e-4f, l.v.x - l.v.y), 0.f, 1.f); w *= q2 * q2 * (3 - 2 * q2); } }
        float nl2 = dot(n, d); if (nl2 <= 0 || w <= 1e-6f) continue; if (!trace(o, d, dist - (l.type == 2 ? 0 : l.r * 0.98f + 0.015f), nullptr)) c = c + l.c * (nl2 * w); }
      s = s + c * (1.f / ns); } D[i] = s; });
  E = D; auto smooth = [&](std::vector<V>& X, float rad) { // even out sampling noise between neighbours that face the same way
    std::unordered_map<int64_t, std::vector<int>> g; auto key = [&](V p) { return ((int64_t)std::floor(p.x / rad) * 73856093) ^ ((int64_t)std::floor(p.y / rad) * 19349663) ^ ((int64_t)std::floor(p.z / rad) * 83492791); }; for (int i = 0; i < nv; i++) g[key(P[i])].push_back(i); std::vector<V> O(nv);
    par([&](int i) { V s = X[i]; float w = 1; V n = norm(Nn[i]); int c = 0; for (int a = -1; a < 2 && c < 220; a++) for (int b = -1; b < 2; b++) for (int e = -1; e < 2; e++) { auto it = g.find(key(P[i] + V{a * rad, b * rad, e * rad})); if (it == g.end()) continue; int st = std::max<int>(1, it->second.size() / 24); for (size_t q = (i * 7) % st; q < it->second.size(); q += st) { int j = it->second[q]; V d = P[j] - P[i]; float d2 = dot(d, d); if (d2 > rad * rad) continue; float nd = dot(n, norm(Nn[j])); if (nd < 0.85f || std::fabs(dot(d, n)) > 0.06f) continue; float k = std::exp(-3 * d2 / (rad * rad)); s = s + X[j] * k; w += k; c++; } } O[i] = s * (1 / w); }); X = O; };
  for (int b = 0; b < bounces; b++) { par([&](int i) { Rng r{(uint64_t)(i + 1) * 0xD1342543DE82EF95ull + b * 977}; for (int k = 0; k < 4; k++) r.f(); V n = norm(Nn[i]), t = std::fabs(n.y) < 0.9f ? norm(cross(n, V{0, 1, 0})) : norm(cross(n, V{1, 0, 0})), bt = cross(n, t), o = P[i] + n * 0.012f, s{0, 0, 0}; float r0 = r.f(), r1 = r.f();
      for (int k = 0; k < rays; k++) { float u = std::fmod((k + 0.5f) / rays + r0, 1.f), v = std::fmod(k * 0.61803399f + r1, 1.f), ph = 6.2832f * v, rr = std::sqrt(u); V d = t * (rr * std::cos(ph)) + bt * (rr * std::sin(ph)) + n * std::sqrt(std::max(0.f, 1 - u)); Hit q; if (trace(o, d, 300, &q)) { if (q.back && !(flags[q.id] & 2)) continue; int* v3 = &ix[q.id * 3], m = mat[v3[0]]; V e = E[v3[0]] * (1 - q.u - q.v) + E[v3[1]] * q.u + E[v3[2]] * q.v; s = s + mul(alb[m], e); if (b == 0 || true) { V em = emi[m]; s = s + V{std::min(em.x, sky[6]), std::min(em.y, sky[6]), std::min(em.z, sky[6])}; } } else { float k2 = d.y * 0.5f + 0.5f; s = s + V{sky[3] + (sky[0] - sky[3]) * k2, sky[4] + (sky[1] - sky[4]) * k2, sky[5] + (sky[2] - sky[5]) * k2}; } }
      I[i] = s * (1.f / rays); }); smooth(I, 0.3f); for (int i = 0; i < nv; i++) E[i] = D[i] + I[i]; }
  f = fopen(argv[2], "wb"); fwrite(E.data(), 12, nv, f); fclose(f); double m = 0; for (auto& e : E) m += e.x + e.y + e.z; printf("%d points, %zu triangles, average light %.3f\n", nv, T.size(), m / nv / 3); return 0;
}
