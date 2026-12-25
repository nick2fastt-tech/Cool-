// Film renderer: takes a posed scene from the film page, works out exactly which surface every pixel sees (8 samples per
// pixel), then lights each visible surface once. All four processor cores share the work in 64 x 64 pixel tiles.
#include "simd.h"
#include "lens.h"
#include <algorithm>
#include <atomic>
#include <chrono>
#include <condition_variable>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <functional>
#include <map>
#include <memory>
#include <mutex>
#include <stdexcept>
#include <string>
#include <thread>
#include <unordered_map>
#include <arpa/inet.h>
#include <netinet/tcp.h>
#include <signal.h>
#include <sys/socket.h>
#include <unistd.h>
using namespace std;
typedef uint32_t u32; typedef uint16_t u16; typedef uint8_t u8;
static double now() { return chrono::duration<double, milli>(chrono::steady_clock::now().time_since_epoch()).count(); }

// ---------------------------------------------------------------- workers
struct Pool {
  int n; vector<thread> th; atomic<int> next{0}, left{0}; int total = 0; const function<void(int, int)>* fn = nullptr; mutex m; condition_variable cv; atomic<int> gen{0};
  explicit Pool(int k) : n(k) { for (int i = 1; i < n; i++) th.emplace_back([this, i] { int g = 0; for (;;) { for (int s = 0; s < 3000 && gen.load(memory_order_acquire) == g; s++) _mm_pause(); if (gen.load(memory_order_acquire) == g) { unique_lock<mutex> l(m); cv.wait(l, [&] { return gen.load() != g; }); } g = gen.load(memory_order_acquire); work(i); left.fetch_sub(1); } }); }
  void work(int id) { for (;;) { int k = next.fetch_add(1); if (k >= total) break; (*fn)(k, id); } }
  void run(int t, const function<void(int, int)>& f) { if (t <= 0) return; if (t == 1) { f(0, 0); return; } fn = &f; total = t; next = 0; left = n - 1; { lock_guard<mutex> l(m); gen.fetch_add(1); } cv.notify_all(); work(0); while (left.load()) _mm_pause(); }
};
static Pool* pool; static int NT = 4;
template <class T> struct Al { typedef T value_type; Al() {} template <class U> Al(const Al<U>&) {} T* allocate(size_t n) { return (T*)aligned_alloc(64, (n * sizeof(T) + 127) & ~size_t(63)); } void deallocate(T* p, size_t) { free(p); } template <class U> void construct(U* p) { ::new ((void*)p) U; } template <class U, class... A> void construct(U* p, A&&... a) { ::new ((void*)p) U(std::forward<A>(a)...); } bool operator==(const Al&) const { return true; } bool operator!=(const Al&) const { return false; } };
template <class T> using AV = vector<T, Al<T>>;

// ---------------------------------------------------------------- scene data
struct PV { float px, py, pz, u, nx, ny, nz, v; };       // a point as modelled
struct VW { float px, py, pz, u, nx, ny, nz, v; };       // the same point in the world
struct EX { float r, g, b, a, x, y, z, rnd; };           // colour, baked light or hair direction
struct Geo { int nv = 0; vector<float> pos, nor, uv, col, sw, tan, aux, bake; vector<u16> si; int ver = 0; };
struct Cl { float c[3], r; int t0, t1; };                // a patch of neighbouring triangles
struct Piece { int gid = 0, ver = -1; bool skin = false, ext = false; vector<u32> raw, src, ix; AV<PV> v; AV<EX> ex; vector<u16> bi; vector<float> bw, aux; vector<Cl> cl; int seen = 0; };
struct Inst { int n = 0, ver = 0; bool hc = false, hb = false; vector<float> m, c, b; };
struct Stat { float m[16]; int pver = -1, iver = -1, pid = -1; AV<VW> vw; AV<EX> ex; vector<u32> ix; vector<Cl> cl; };
struct Draw { int id, piece, mat, skel, inst; u32 layers; float m[16]; bool neg; const VW* vw; const EX* ex; const u32* ix; const PV* obj; int nv, nt; const vector<Cl>* cl; float bc[3], br; float bias; };
struct Slot { int W = 0, H = 0; AV<u16> px; vector<u8> tt; AV<u16> dep; bool hasDep = false; };
struct View { int W, H, S, pass, slot; u32 layers, occ; float weight; bool clear, depth, mirror; float nearz; float vp[16]; ViewP vw; };

static inline void mulPt(const float* m, float x, float y, float z, float* o) { o[0] = m[0] * x + m[4] * y + m[8] * z + m[12]; o[1] = m[1] * x + m[5] * y + m[9] * z + m[13]; o[2] = m[2] * x + m[6] * y + m[10] * z + m[14]; }
static float maxScale(const float* m) { float a = m[0] * m[0] + m[1] * m[1] + m[2] * m[2], b = m[4] * m[4] + m[5] * m[5] + m[6] * m[6], c = m[8] * m[8] + m[9] * m[9] + m[10] * m[10]; return sqrtf(max(a, max(b, c))); }
static void cof(const float* m, float* o) { // turns surface directions correctly even when something is stretched
  o[0] = m[5] * m[10] - m[6] * m[9]; o[1] = m[6] * m[8] - m[4] * m[10]; o[2] = m[4] * m[9] - m[5] * m[8]; o[3] = m[2] * m[9] - m[1] * m[10]; o[4] = m[0] * m[10] - m[2] * m[8]; o[5] = m[1] * m[8] - m[0] * m[9]; o[6] = m[1] * m[6] - m[2] * m[5]; o[7] = m[2] * m[4] - m[0] * m[6]; o[8] = m[0] * m[5] - m[1] * m[4]; float d = m[0] * o[0] + m[1] * o[1] + m[2] * o[2]; if (d < 0) for (int i = 0; i < 9; i++) o[i] = -o[i];
}

struct Session {
  unordered_map<int, Geo> geo; unordered_map<int, Piece> piece; unordered_map<int, Tex> tex; unordered_map<int, Mat> mat; unordered_map<int, Inst> inst; unordered_map<int, Stat> stat; unordered_map<int, Slot> slot;
  Lens lens; AV<float> up; Glob g; Tex mir; int envId = 0; vector<vector<float>> skel; vector<Draw> draws; vector<AV<VW>> dvw; vector<AV<EX>> dex; AV<u16> keyMap, domeMap; int keyN = 2048, domeN = 384; bool hasKey = false, hasDome = false; map<string, double> prof;

  // keep only the points a detail level really uses, in the order they are used; group neighbours into patches
  void prep(Piece& p) {
    Geo& g = geo[p.gid]; if (p.ver == g.ver && !p.src.empty()) return; const bool first = p.src.empty(); int n = (int)p.raw.size(); if (first && !n) { p.raw.resize(g.nv - g.nv % 3); for (size_t i = 0; i < p.raw.size(); i++) p.raw[i] = (u32)i; n = (int)p.raw.size(); }
    if (first) {
      p.skin = !g.si.empty(); const bool dyn = p.skin; vector<u32> r = p.raw; int nt = n / 3;
      if (!dyn && nt > 256) { // sort by place so that patches are compact
        float lo[3] = { 1e30f, 1e30f, 1e30f }, hi[3] = { -1e30f, -1e30f, -1e30f }; vector<array<float, 3>> c(nt); for (int t = 0; t < nt; t++) for (int k = 0; k < 3; k++) { float s = 0; for (int e = 0; e < 3; e++) s += g.pos[r[t * 3 + e] * 3 + k]; c[t][k] = s / 3; lo[k] = min(lo[k], s / 3); hi[k] = max(hi[k], s / 3); }
        float sz = max(hi[0] - lo[0], max(hi[1] - lo[1], max(hi[2] - lo[2], 1e-9f))); vector<pair<uint64_t, int>> o(nt); for (int t = 0; t < nt; t++) { uint64_t m = 0; u32 q[3]; for (int k = 0; k < 3; k++) q[k] = (u32)min(65535.f, (c[t][k] - lo[k]) / sz * 65535.f); for (int b = 15; b >= 0; b--) for (int k = 0; k < 3; k++) m = m << 1 | ((q[k] >> b) & 1); o[t] = { m, t }; } sort(o.begin(), o.end()); vector<u32> r2(r.size()); for (int t = 0; t < nt; t++) for (int e = 0; e < 3; e++) r2[t * 3 + e] = r[o[t].second * 3 + e]; r.swap(r2); }
      vector<int> mp(g.nv, -1); p.ix.resize(nt * 3); for (int i = 0; i < nt * 3; i++) { int& k = mp[r[i]]; if (k < 0) { k = (int)p.src.size(); p.src.push_back(r[i]); } p.ix[i] = k; } p.raw.clear(); p.raw.shrink_to_fit();
    }
    int nv = (int)p.src.size(); p.v.resize(nv); for (int i = 0; i < nv; i++) { u32 s = p.src[i]; PV& v = p.v[i]; v.px = g.pos[s * 3]; v.py = g.pos[s * 3 + 1]; v.pz = g.pos[s * 3 + 2]; if (!g.nor.empty()) { v.nx = g.nor[s * 3]; v.ny = g.nor[s * 3 + 1]; v.nz = g.nor[s * 3 + 2]; } else { v.nx = v.nz = 0; v.ny = 1; } if (!g.uv.empty()) { v.u = g.uv[s * 2]; v.v = g.uv[s * 2 + 1]; } else v.u = v.v = 0; }
    p.ext = !g.col.empty() || !g.tan.empty() || !g.bake.empty(); if (p.ext) { p.ex.resize(nv); for (int i = 0; i < nv; i++) { u32 s = p.src[i]; EX& e = p.ex[i]; if (!g.col.empty()) { e.r = g.col[s * 4]; e.g = g.col[s * 4 + 1]; e.b = g.col[s * 4 + 2]; e.a = g.col[s * 4 + 3]; } else e.r = e.g = e.b = e.a = 1; const float* q = !g.tan.empty() ? &g.tan[s * 3] : !g.bake.empty() ? &g.bake[s * 3] : nullptr; if (q) { e.x = q[0]; e.y = q[1]; e.z = q[2]; } else e.x = e.y = e.z = 0; e.rnd = g.aux.empty() ? 0 : g.aux[s * 3 + 2]; } }
    if (p.skin && first) { p.bi.resize(nv * 4); p.bw.resize(nv * 4); for (int i = 0; i < nv; i++) { float t = 0; for (int k = 0; k < 4; k++) { p.bi[i * 4 + k] = g.si[p.src[i] * 4 + k]; p.bw[i * 4 + k] = g.sw[p.src[i] * 4 + k]; t += p.bw[i * 4 + k]; } if (t > 0) for (int k = 0; k < 4; k++) p.bw[i * 4 + k] /= t; } }
    if (!g.aux.empty()) { p.aux.resize(nv * 2); for (int i = 0; i < nv; i++) { p.aux[i * 2] = g.aux[p.src[i] * 3]; p.aux[i * 2 + 1] = g.aux[p.src[i] * 3 + 1]; } }
    p.cl.clear(); if (!p.skin) { int nt = (int)p.ix.size() / 3, st = nt > 256 ? 128 : max(1, nt); for (int t = 0; t < nt; t += st) { Cl c; c.t0 = t; c.t1 = min(nt, t + st); float lo[3] = { 1e30f, 1e30f, 1e30f }, hi[3] = { -1e30f, -1e30f, -1e30f }; for (int i = t * 3; i < c.t1 * 3; i++) { const float* q = &p.v[p.ix[i]].px; for (int k = 0; k < 3; k++) { lo[k] = min(lo[k], q[k]); hi[k] = max(hi[k], q[k]); } } float r = 0; for (int k = 0; k < 3; k++) { c.c[k] = (lo[k] + hi[k]) * 0.5f; r += (hi[k] - c.c[k]) * (hi[k] - c.c[k]); } c.r = sqrtf(r); p.cl.push_back(c); } }
    p.ver = g.ver;
  }
  static void rigid(const PV* s, VW* d, int n, const float* m) {
    float N[9]; cof(m, N); __m256 c0 = _mm256_setr_ps(m[0], m[1], m[2], 0, N[0], N[1], N[2], 0), c1 = _mm256_setr_ps(m[4], m[5], m[6], 0, N[3], N[4], N[5], 0), c2 = _mm256_setr_ps(m[8], m[9], m[10], 0, N[6], N[7], N[8], 0), c3 = _mm256_setr_ps(m[12], m[13], m[14], 0, 0, 0, 0, 0);
    for (int i = 0; i < n; i++) { __m256 v = _mm256_load_ps(&s[i].px), r = _mm256_fmadd_ps(_mm256_permute_ps(v, 0x00), c0, _mm256_fmadd_ps(_mm256_permute_ps(v, 0x55), c1, _mm256_fmadd_ps(_mm256_permute_ps(v, 0xAA), c2, c3))); _mm256_store_ps(&d[i].px, _mm256_blend_ps(r, v, 0x88)); }
  }
  void posed(vector<int>& need) { // put every point of every visible thing into the world
    double t0 = now(); dvw.resize(max(dvw.size(), draws.size())); dex.resize(max(dex.size(), draws.size())); for (Draw& d : draws) { Piece& p = piece[d.piece]; prep(p); }
    struct Job { int d, a, b; }; vector<Job> jobs; for (size_t k = 0; k < draws.size(); k++) { Draw& d = draws[k]; Piece& p = piece[d.piece]; const Mat& mt = mat[d.mat]; const int nv = (int)p.src.size(); d.obj = p.v.data(); d.bias = 1.f - mt.poly * 0.0006f;
      const bool hair = mt.flags & HAIR; if (!p.skin && !hair) {
        Stat& s = stat[d.id]; Inst* in = d.inst >= 0 ? &inst[d.inst] : nullptr; if (s.pid != d.piece || s.pver != p.ver || s.iver != (in ? in->ver : -1) || memcmp(s.m, d.m, 64)) {
          const bool shape = s.pid != d.piece || s.pver != p.ver || s.iver != (in ? in->ver : -1); s.pid = d.piece; s.pver = p.ver; s.iver = in ? in->ver : -1; memcpy(s.m, d.m, 64);
          if (!in) { s.vw.resize(nv); const int ch = 16384; if (nv > ch * 2) pool->run((nv + ch - 1) / ch, [&](int j, int) { int a = j * ch; rigid(&p.v[a], &s.vw[a], min(ch, nv - a), d.m); }); else rigid(p.v.data(), s.vw.data(), nv, d.m); s.cl = p.cl; float sc = maxScale(d.m); for (Cl& c : s.cl) { float o[3]; mulPt(d.m, c.c[0], c.c[1], c.c[2], o); memcpy(c.c, o, 12); c.r *= sc; } if (shape) { s.ix.clear(); s.ex.clear(); } }
          else { const int nt = (int)p.ix.size() / 3, N = in->n; s.vw.resize((size_t)nv * N); s.ex.resize((size_t)nv * N); s.ix.resize((size_t)nt * 3 * N); s.cl.assign((size_t)N * p.cl.size(), Cl());
            pool->run((N + 63) / 64, [&](int j, int) { for (int i = j * 64; i < min(N, j * 64 + 64); i++) { float m[16]; const float *a = d.m, *b = &in->m[i * 16]; for (int c = 0; c < 4; c++) for (int r = 0; r < 4; r++) m[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; size_t o = (size_t)i * nv; rigid(p.v.data(), &s.vw[o], nv, m); for (int q = 0; q < nv; q++) { EX e = p.ext ? p.ex[q] : EX{ 1, 1, 1, 1, 0, 0, 0, 0 }; if (in->hc) { e.r *= in->c[i * 3]; e.g *= in->c[i * 3 + 1]; e.b *= in->c[i * 3 + 2]; } if (in->hb) { e.x = in->b[i * 3]; e.y = in->b[i * 3 + 1]; e.z = in->b[i * 3 + 2]; } s.ex[o + q] = e; } for (int q = 0; q < nt * 3; q++) s.ix[(size_t)i * nt * 3 + q] = (u32)(p.ix[q] + o); float sc = maxScale(m); for (size_t q = 0; q < p.cl.size(); q++) { Cl c = p.cl[q]; float w[3]; mulPt(m, c.c[0], c.c[1], c.c[2], w); memcpy(c.c, w, 12); c.r *= sc; c.t0 += i * nt; c.t1 += i * nt; s.cl[(size_t)i * p.cl.size() + q] = c; } } }); }
        }
        d.vw = s.vw.data(); d.ex = in ? s.ex.data() : p.ext ? p.ex.data() : nullptr; d.ix = in ? s.ix.data() : p.ix.data(); d.nv = (int)s.vw.size(); d.nt = (int)((in ? s.ix.size() : p.ix.size()) / 3); d.cl = &s.cl; if (in) d.obj = nullptr; continue;
      }
      dvw[k].resize(nv); d.vw = dvw[k].data(); if (hair) { dex[k].resize(nv); d.ex = dex[k].data(); } else d.ex = p.ext ? p.ex.data() : nullptr; d.ix = p.ix.data(); d.nv = nv; d.nt = (int)p.ix.size() / 3; d.cl = nullptr; for (int a = 0; a < nv; a += 4096) jobs.push_back({ (int)k, a, min(nv, a + 4096) });
    }
    pool->run((int)jobs.size(), [&](int j, int) {
      Job& J = jobs[j]; Draw& d = draws[J.d]; Piece& p = piece[d.piece]; const Mat& mt = mat[d.mat]; VW* o = (VW*)d.vw;
      if (p.skin) { const float* B = skel[d.skel].data(); const __m512i pm = _mm512_setr_epi32(0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3); for (int i = J.a; i < J.b; i++) { const PV& s = p.v[i]; const u16* b = &p.bi[i * 4]; const float* w = &p.bw[i * 4]; __m512 m = _mm512_mul_ps(_mm512_loadu_ps(B + b[0] * 16), _mm512_set1_ps(w[0])); for (int q = 1; q < 4 && w[q] > 0; q++) m = _mm512_fmadd_ps(_mm512_loadu_ps(B + b[q] * 16), _mm512_set1_ps(w[q]), m); auto ap = [&](__m128 v) { __m512 r = _mm512_mul_ps(m, _mm512_permutexvar_ps(pm, _mm512_castps128_ps512(v))); __m256 h = _mm256_add_ps(_mm512_castps512_ps256(r), _mm512_extractf32x8_ps(r, 1)); return _mm_add_ps(_mm256_castps256_ps128(h), _mm256_extractf128_ps(h, 1)); }; __m128 P = ap(_mm_setr_ps(s.px, s.py, s.pz, 1)), N = ap(_mm_setr_ps(s.nx, s.ny, s.nz, 0)); _mm_store_ps(&o[i].px, P); _mm_store_ps(&o[i].nx, N); o[i].u = s.u; o[i].v = s.v; } }
      else { // hair: loose ends sway
        const float* q = mt.p; const float sx = q[24], sy = q[25], sz = q[26], T = q[27], W = q[28]; EX* e = (EX*)d.ex; float N[9]; cof(d.m, N); const float* m = d.m; for (int i = J.a; i < J.b; i++) { PV s = p.v[i]; const EX& x = p.ex[i]; float a = p.aux[i * 2], ph = p.aux[i * 2 + 1], fx = a * a + a * 0.25f; if (fx > 0) { s.px += sx * fx + sinf(T * 1.7f + ph) * W * fx; s.py += sy * fx + 0.35f * sinf(T * 2.3f + ph * 1.7f) * W * fx; s.pz += sz * fx + cosf(T * 1.3f + ph * 2.1f) * W * fx; } VW v; mulPt(m, s.px, s.py, s.pz, &v.px); v.u = s.u; v.v = s.v; v.nx = N[0] * s.nx + N[3] * s.ny + N[6] * s.nz; v.ny = N[1] * s.nx + N[4] * s.ny + N[7] * s.nz; v.nz = N[2] * s.nx + N[5] * s.ny + N[8] * s.nz; o[i] = v; EX y = x; y.x = m[0] * x.x + m[4] * x.y + m[8] * x.z; y.y = m[1] * x.x + m[5] * x.y + m[9] * x.z; y.z = m[2] * x.x + m[6] * x.y + m[10] * x.z; e[i] = y; } } });
    for (Draw& d : draws) if (!d.cl) { float lo[3] = { 1e30f, 1e30f, 1e30f }, hi[3] = { -1e30f, -1e30f, -1e30f }; for (int i = 0; i < d.nv; i += 3) { const float* q = &d.vw[i].px; for (int k = 0; k < 3; k++) { lo[k] = min(lo[k], q[k]); hi[k] = max(hi[k], q[k]); } } float r = 0; for (int k = 0; k < 3; k++) { d.bc[k] = (lo[k] + hi[k]) * 0.5f; r += (hi[k] - d.bc[k]) * (hi[k] - d.bc[k]); } d.br = sqrtf(r) * 1.05f + 0.01f; }
    (void)need; prof["points"] += now() - t0;
  }

  // ---------------------------------------------------------------- shadows
  void shadowOne(const float* m, int N, u16* map, u32 layer, int y0, int y1) { // rows y0..y1 of one shadow picture
    thread_local AV<float> V; memset(map + (size_t)y0 * N, 0xff, (size_t)(y1 - y0) * N * 2); const float fn = (float)N;
    for (Draw& d : draws) { if (!(d.layers & layer)) continue; if (d.cl) { bool any = false; for (const Cl& c : *d.cl) { float o[3]; mulPt(m, c.c[0], c.c[1], c.c[2], o); float r = c.r * maxScale(m) * 1.8f; if (o[0] + r > 0 && o[0] - r < 1 && o[1] + r > 0 && o[1] - r < 1) { any = true; break; } } if (!any) continue; }
      V.resize((size_t)d.nv * 4); const __m128 c0 = _mm_setr_ps(m[0] * fn, m[1] * fn, m[2], 0), c1 = _mm_setr_ps(m[4] * fn, m[5] * fn, m[6], 0), c2 = _mm_setr_ps(m[8] * fn, m[9] * fn, m[10], 0), c3 = _mm_setr_ps(m[12] * fn, m[13] * fn, m[14], 0); for (int i = 0; i < d.nv; i++) { __m128 v = _mm_load_ps(&d.vw[i].px); _mm_store_ps(&V[i * 4], _mm_fmadd_ps(_mm_shuffle_ps(v, v, 0x00), c0, _mm_fmadd_ps(_mm_shuffle_ps(v, v, 0x55), c1, _mm_fmadd_ps(_mm_shuffle_ps(v, v, 0xAA), c2, c3)))); }
      for (int t = 0; t < d.nt; t++) { const float *a = &V[d.ix[t * 3] * 4], *b = &V[d.ix[t * 3 + 1] * 4], *c = &V[d.ix[t * 3 + 2] * 4]; float ar = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (fabsf(ar) < 1e-9f) continue; if (ar < 0) { swap(b, c); ar = -ar; }
        float mnx = min(a[0], min(b[0], c[0])), mxx = max(a[0], max(b[0], c[0])), mny = min(a[1], min(b[1], c[1])), mxy = max(a[1], max(b[1], c[1])); int ix0 = max(0, (int)ceilf(mnx - 0.5f)), ix1 = min(N - 1, (int)floorf(mxx - 0.5f)), iy0 = max(y0, (int)ceilf(mny - 0.5f)), iy1 = min(y1 - 1, (int)floorf(mxy - 0.5f)); if (ix0 > ix1 || iy0 > iy1) continue;
        float i = 1.f / ar, A0 = (b[1] - c[1]) * i, B0 = (c[0] - b[0]) * i, A1 = (c[1] - a[1]) * i, B1 = (a[0] - c[0]) * i, A2 = -A0 - A1, B2 = -B0 - B1; float zx = A0 * a[2] + A1 * b[2] + A2 * c[2], zy = B0 * a[2] + B1 * b[2] + B2 * c[2]; const F st = _mm512_setr_ps(0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15), e = s1(-1e-5f);
        for (int y = iy0; y <= iy1; y++) { float py = y + 0.5f, px = ix0 + 0.5f, w0 = A0 * (px - b[0]) + B0 * (py - b[1]), w1 = A1 * (px - c[0]) + B1 * (py - c[1]), w2 = A2 * (px - a[0]) + B2 * (py - a[1]), z = a[2] + zx * (px - a[0]) + zy * (py - a[1]); u16* row = map + (size_t)y * N; for (int x = ix0; x <= ix1; x += 16) { F f = st + s1((float)(x - ix0)); M k = gt(s1(w0) + s1(A0) * f, e) & gt(s1(w1) + s1(A1) * f, e) & gt(s1(w2) + s1(A2) * f, e); int rem = ix1 - x + 1; if (rem < 16) k &= (M)((1u << rem) - 1); if (!k) continue; __m256i q = _mm512_cvtepi32_epi16(_mm512_cvtps_epi32(vmin(vmax(s1(z) + s1(zx) * f, s1(0.f)), s1(1.f)) * s1(65535.f))); __m256i o = _mm256_maskz_loadu_epi16(k, row + x); _mm256_mask_storeu_epi16(row + x, k, _mm256_min_epu16(o, q)); } } } }
  }
  void shadows(u32 keyL, u32 domeL, bool key) { double t0 = now(); keyMap.resize((size_t)keyN * keyN); int nd = (int)g.nDome; domeMap.resize((size_t)domeN * domeN * max(1, nd)); hasKey = key; hasDome = nd > 0; const int bands = key ? 8 : 0; pool->run(bands + nd, [&](int j, int) { if (j < bands) shadowOne(g.keyMat, keyN, keyMap.data(), keyL, keyN / 8 * j, keyN / 8 * (j + 1)); else { int i = j - bands; shadowOne(g.domeMat[i], domeN, domeMap.data() + (size_t)i * domeN * domeN, domeL, 0, domeN); } }); prof["shadow"] += now() - t0; }

  // ---------------------------------------------------------------- picture
  struct CV { float X, Y, W; u32 code; float sx, sy, a, b; };
  struct Bin { u32 d, t; };
  struct Set { float A[3], B[3], C[3]; u32 i[3]; int d; bool occ; };
  struct Fr { u32 s; u16 px; u8 n, m; };
  struct Ctx { alignas(64) float dep[64 * 64 * 8]; alignas(64) u32 id[64 * 64 * 8]; alignas(64) float col[64 * 64 * 4]; vector<Set> set; unordered_map<int, int> mi; vector<vector<Fr>> q; vector<int> qm; vector<vector<Bin>> bins; };
  vector<unique_ptr<Ctx>> ctx; vector<AV<CV>> cvs;
  static constexpr float SX8[8] = { 1, -1, 5, -3, -5, -7, 3, 7 }, SY8[8] = { -3, 3, 1, -5, 5, -1, 7, -7 };

  void render(View& V) {
    double t0 = now(); const int W = V.W, H = V.H, TX = (W + 63) / 64, TY = (H + 63) / 64, NTL = TX * TY; Slot& out = slot[V.slot]; if (out.W != W || out.H != H) { out.W = W; out.H = H; out.px.assign((size_t)W * H * 4, 0); out.tt.assign(NTL, 0); } if (V.clear) fill(out.tt.begin(), out.tt.end(), 0); out.hasDep = V.depth; if (V.depth) out.dep.assign((size_t)W * H, 0);
    if (ctx.empty()) for (int i = 0; i < NT; i++) ctx.push_back(make_unique<Ctx>()); for (auto& c : ctx) { c->bins.resize(NTL); for (auto& b : c->bins) b.clear(); }
    float R[4][4]; for (int c = 0; c < 4; c++) { R[c][0] = (V.vp[c * 4] + V.vp[c * 4 + 3]) * 0.5f * W; R[c][1] = (V.vp[c * 4 + 1] + V.vp[c * 4 + 3]) * 0.5f * H; R[c][2] = V.vp[c * 4 + 3]; R[c][3] = 0; }
    // view volume for skipping what is off screen
    float pl[5][4]; for (int c = 0; c < 4; c++) { float x = V.vp[c * 4], y = V.vp[c * 4 + 1], w = V.vp[c * 4 + 3]; pl[0][c] = w + x; pl[1][c] = w - x; pl[2][c] = w + y; pl[3][c] = w - y; pl[4][c] = w; } pl[4][3] -= V.nearz; for (auto& p : pl) { float l = 1.f / sqrtf(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]); for (int k = 0; k < 4; k++) p[k] *= l; }
    auto out_ = [&](const float* c, float r) { for (auto& p : pl) if (p[0] * c[0] + p[1] * c[1] + p[2] * c[2] + p[3] < -r) return true; return false; };
    struct Job { int d, a, b; }; vector<Job> vj, tj; cvs.resize(max(cvs.size(), draws.size())); const u32 want = V.layers | V.occ;
    for (size_t k = 0; k < draws.size(); k++) { Draw& d = draws[k]; if (!(d.layers & want)) continue; size_t n0 = tj.size(); if (d.cl) { int a = -1, b = -1; for (const Cl& c : *d.cl) { if (out_(c.c, c.r)) continue; if (a >= 0 && c.t0 == b && c.t1 - a <= 2048) b = c.t1; else { if (a >= 0) tj.push_back({ (int)k, a, b }); a = c.t0; b = c.t1; } } if (a >= 0) tj.push_back({ (int)k, a, b }); } else if (!out_(d.bc, d.br)) for (int a = 0; a < d.nt; a += 2048) tj.push_back({ (int)k, a, min(d.nt, a + 2048) }); if (tj.size() == n0) continue; cvs[k].resize(d.nv); for (int a = 0; a < d.nv; a += 8192) vj.push_back({ (int)k, a, min(d.nv, a + 8192) }); }
    pool->run((int)vj.size(), [&](int j, int) { Job& J = vj[j]; Draw& d = draws[J.d]; CV* o = cvs[J.d].data(); __m128 c0 = _mm_loadu_ps(R[0]), c1 = _mm_loadu_ps(R[1]), c2 = _mm_loadu_ps(R[2]), c3 = _mm_loadu_ps(R[3]); const float fw = (float)W, fh = (float)H, nz = V.nearz; for (int i = J.a; i < J.b; i++) { __m128 v = _mm_load_ps(&d.vw[i].px), r = _mm_fmadd_ps(_mm_shuffle_ps(v, v, 0x00), c0, _mm_fmadd_ps(_mm_shuffle_ps(v, v, 0x55), c1, _mm_fmadd_ps(_mm_shuffle_ps(v, v, 0xAA), c2, c3))); CV& q = o[i]; _mm_store_ps(&q.X, r); float w = q.W; q.code = (q.X < 0) | (q.X > w * fw) << 1 | (q.Y < 0) << 2 | (q.Y > w * fh) << 3 | (w < nz) << 4; float iw = 1.f / w; q.sx = q.X * iw; q.sy = q.Y * iw; } });
    double t1 = now(); prof["project"] += t1 - t0;
    pool->run((int)tj.size(), [&](int j, int th) { Job& J = tj[j]; Draw& d = draws[J.d]; Ctx& C = *ctx[th]; const CV* o = cvs[J.d].data(); const Mat& mt = mat[d.mat]; const bool occ = !(d.layers & V.layers); int side = occ ? 2 : mt.side; float sg = ((d.neg != V.mirror) ? -1.f : 1.f) * (side == 1 ? -1.f : 1.f);
      for (int t = J.a; t < J.b; t++) { const CV &a = o[d.ix[t * 3]], &b = o[d.ix[t * 3 + 1]], &c = o[d.ix[t * 3 + 2]]; if (a.code & b.code & c.code) continue; float x0, x1, y0, y1; u32 any = a.code | b.code | c.code;
        if (!(any & 16)) { float ar = (b.sx - a.sx) * (c.sy - a.sy) - (c.sx - a.sx) * (b.sy - a.sy); if (side != 2 ? ar * sg <= 0 : ar == 0) continue; x0 = min(a.sx, min(b.sx, c.sx)); x1 = max(a.sx, max(b.sx, c.sx)); y0 = min(a.sy, min(b.sy, c.sy)); y1 = max(a.sy, max(b.sy, c.sy)); }
        else { double det = (double)a.X * ((double)b.Y * c.W - (double)b.W * c.Y) + (double)a.Y * ((double)b.W * c.X - (double)b.X * c.W) + (double)a.W * ((double)b.X * c.Y - (double)b.Y * c.X); if (side != 2 ? det * sg <= 0 : det == 0) continue; x0 = y0 = 1e30f; x1 = y1 = -1e30f; const CV* q[3] = { &a, &b, &c }; auto ad = [&](float x, float y) { x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y); }; for (int e = 0; e < 3; e++) { const CV &p = *q[e], &r = *q[(e + 1) % 3]; if (p.W >= V.nearz) ad(p.sx, p.sy); if ((p.W >= V.nearz) != (r.W >= V.nearz)) { float s = (V.nearz - p.W) / (r.W - p.W), iw = 1.f / V.nearz; ad((p.X + (r.X - p.X) * s) * iw, (p.Y + (r.Y - p.Y) * s) * iw); } } }
        if (x1 < 0 || y1 < 0 || x0 >= W || y0 >= H) continue; int ax = max(0, (int)x0) >> 6, bx = min(W - 1, (int)min(x1, 1e6f)) >> 6, ay = max(0, (int)y0) >> 6, by = min(H - 1, (int)min(y1, 1e6f)) >> 6; for (int y = ay; y <= by; y++) for (int x = ax; x <= bx; x++) C.bins[y * TX + x].push_back({ (u32)J.d, (u32)t }); } });
    double t2 = now(); prof["sort"] += t2 - t1; Lights L; L.g = &g; L.env = envId ? &tex[envId] : nullptr; L.mir = mir.w ? &mir : nullptr; L.key = hasKey ? keyMap.data() : nullptr; L.keyN = keyN; L.dome = hasDome ? domeMap.data() : nullptr; L.domeN = domeN;
    pool->run(NTL, [&](int k, int th) { tile(V, out, k % TX, k / TX, k, *ctx[th], L); }); prof["pixels"] += now() - t2;
  }

  void tile(const View& V, Slot& out, int tx, int ty, int k, Ctx& C, const Lights& L) {
    size_t nb = 0; for (auto& c : ctx) nb += c->bins[k].size(); if (!nb) return; const int S = 8, x00 = tx * 64, y00 = ty * 64, tw = min(64, V.W - x00), thh = min(64, V.H - y00); memset(C.dep, 0, sizeof C.dep); memset(C.id, 0, sizeof C.id); C.set.clear(); C.set.push_back({}); const float qmax = 1.f / V.nearz;
    alignas(64) float ox[16], oy[16]; for (int l = 0; l < 16; l++) { ox[l] = (l >> 3) + 0.5f + SX8[l & 7] / 16.f; oy[l] = 0.5f + SY8[l & 7] / 16.f; } const F OX = _mm512_load_ps(ox), OY = _mm512_load_ps(oy), Z = s1(0.f), QM = s1(qmax);
    for (auto& cc : ctx) for (const Bin& bn : cc->bins[k]) {
      const Draw& d = draws[bn.d]; const u32* ix = d.ix + (size_t)bn.t * 3; const CV* o = cvs[bn.d].data(); const CV &a = o[ix[0]], &b = o[ix[1]], &c = o[ix[2]]; double v[3][3] = { { a.X, a.Y, a.W }, { b.X, b.Y, b.W }, { c.X, c.Y, c.W } }, n[3][3]; for (int e = 0; e < 3; e++) { const double *p = v[(e + 1) % 3], *q = v[(e + 2) % 3]; n[e][0] = p[1] * q[2] - p[2] * q[1]; n[e][1] = p[2] * q[0] - p[0] * q[2]; n[e][2] = p[0] * q[1] - p[1] * q[0]; }
      double det = v[0][0] * n[0][0] + v[0][1] * n[0][1] + v[0][2] * n[0][2]; if (det == 0) continue; double id = 1.0 / det; Set s; for (int e = 0; e < 3; e++) { s.A[e] = (float)(n[e][0] * id); s.B[e] = (float)(n[e][1] * id); s.C[e] = (float)((n[e][0] * x00 + n[e][1] * y00 + n[e][2]) * id); }
      int x0 = 0, x1 = tw - 1, y0 = 0, y1 = thh - 1; if (!((a.code | b.code | c.code) & 16)) { x0 = max(x0, (int)floorf(min(a.sx, min(b.sx, c.sx))) - x00); x1 = min(x1, (int)floorf(max(a.sx, max(b.sx, c.sx))) - x00); y0 = max(y0, (int)floorf(min(a.sy, min(b.sy, c.sy))) - y00); y1 = min(y1, (int)floorf(max(a.sy, max(b.sy, c.sy))) - y00); } if (x0 > x1 || y0 > y1) continue;
      const Mat& mt = mat[d.mat]; s.d = bn.d; s.occ = !(d.layers & V.layers); for (int e = 0; e < 3; e++) s.i[e] = ix[e]; const u32 sid = (u32)C.set.size(); bool hit = false, cut = (mt.flags & CUT) && d.obj; if (cut) { const PV *p = d.obj + ix[0], *q = d.obj + ix[1], *r = d.obj + ix[2]; cut = p->pz > 0.2f || q->pz > 0.2f || r->pz > 0.2f; }
      const F A0 = s1(s.A[0]), A1 = s1(s.A[1]), A2 = s1(s.A[2]), o0 = A0 * OX + s1(s.B[0]) * OY, o1 = A1 * OX + s1(s.B[1]) * OY, o2 = A2 * OX + s1(s.B[2]) * OY, bias = s1(d.bias); const __m512i SI = _mm512_set1_epi32((int)sid); const bool wide = x1 - x0 > 6;
      for (int y = y0; y <= y1; y++) { int xa = x0, xb = x1; float r0 = s.C[0] + s.B[0] * y, r1 = s.C[1] + s.B[1] * y, r2 = s.C[2] + s.B[2] * y; if (wide) { const float rr[3] = { r0, r1, r2 }; float lo = (float)xa, hi = (float)xb + 1; bool none = false; for (int e = 0; e < 3; e++) { float m = rr[e] + max(0.f, s.B[e]), A = s.A[e]; if (A > 0) lo = max(lo, -m / A); else if (A < 0) hi = min(hi, m / -A); else if (m < 0) none = true; } if (none || lo > hi) continue; xa = max(xa, (int)lo - 1); xb = min(xb, (int)hi + 1); }
        for (int x = xa & ~1; x <= xb; x += 2) { float fx = (float)x; F e0 = s1(r0 + s.A[0] * fx) + o0, e1 = s1(r1 + s.A[1] * fx) + o1, e2 = s1(r2 + s.A[2] * fx) + o2; M m = _mm512_cmp_ps_mask(e0, Z, _CMP_GE_OQ) & _mm512_cmp_ps_mask(e1, Z, _CMP_GE_OQ) & _mm512_cmp_ps_mask(e2, Z, _CMP_GE_OQ); if (!m) continue; if (x + 1 >= tw) m &= 0x00ff; F q = e0 + e1 + e2; m &= le(q, QM); q = q * bias; float* dp = C.dep + (y * 64 + x) * 8; m &= gt(q, _mm512_load_ps(dp)); if (!m) continue;
          if (cut) { alignas(64) float w0[16], w1[16], w2[16]; _mm512_store_ps(w0, e0); _mm512_store_ps(w1, e1); _mm512_store_ps(w2, e2); const PV *p = d.obj + ix[0], *g_ = d.obj + ix[1], *r = d.obj + ix[2]; for (u32 b = m; b; b &= b - 1) { int l = __builtin_ctz(b); float i = 1.f / (w0[l] + w1[l] + w2[l]), a0 = w0[l] * i, a1 = w1[l] * i, a2 = w2[l] * i, qx = p->px * a0 + g_->px * a1 + r->px * a2, qy = p->py * a0 + g_->py * a1 + r->py * a2, qz = p->pz * a0 + g_->pz * a1 + r->pz * a2; if (gone(mt.p, qx, qy, qz)) m &= ~(1u << l); } if (!m) continue; }
          _mm512_mask_store_ps(dp, m, q); _mm512_mask_store_epi32(C.id + (y * 64 + x) * 8, m, SI); hit = true; } }
      if (hit) C.set.push_back(s);
    }
    if (C.set.size() == 1) return;
    // which surface does each pixel see, and how much of it
    static float cen[256][2]; static once_flag once; call_once(once, [] { for (int m = 1; m < 256; m++) { float x = 0, y = 0; int n = 0; for (int s = 0; s < 8; s++) if (m >> s & 1) { x += SX8[s] / 16.f + 0.5f; y += SY8[s] / 16.f + 0.5f; n++; } cen[m][0] = x / n; cen[m][1] = y / n; } });
    auto push = [&](const Fr& f) { int m = draws[C.set[f.s].d].mat; auto it = C.mi.find(m); int i; if (it == C.mi.end()) { i = (int)C.q.size(); C.q.emplace_back(); C.mi[m] = i; } else i = it->second; if (C.q[i].empty()) C.qm.push_back(m); C.q[i].push_back(f); }; int lm = -1, li = 0; (void)lm; (void)li;
    for (int y = 0; y < thh; y++) for (int x = 0; x < tw; x += 2) { const u32* I0 = C.id + (y * 64 + x) * 8; __m512i two = _mm512_load_si512(I0); if (!_mm512_test_epi32_mask(two, two)) continue;
      for (int h = 0; h < 2 && x + h < tw; h++) { const u32* id = I0 + h * 8; __m256i v = _mm256_load_si256((const __m256i*)id); int eq = _mm256_cmpeq_epi32_mask(v, _mm256_set1_epi32((int)id[0])); u16 px = (u16)(y * 64 + x + h); if (eq == 255) { if (id[0] && !C.set[id[0]].occ) push({ id[0], px, 8, 255 }); continue; }
        struct { u32 id; int d; float q; int n, best, m; } l[8]; int nl = 0; int rem = _mm256_test_epi32_mask(v, v); const float* dp = C.dep + (y * 64 + x + h) * 8; while (rem) { int s = __builtin_ctz(rem); u32 i = id[s]; int m = _mm256_cmpeq_epi32_mask(v, _mm256_set1_epi32((int)i)) & rem; rem &= ~m; const Set& t = C.set[i]; if (t.occ) continue; int n = __builtin_popcount(m); float q = dp[s]; int j = 0; for (; j < nl; j++) if (l[j].d == t.d && fabsf(q - l[j].q) < 0.012f * q) break; if (j < nl) { l[j].n += n; if (n > l[j].best) { l[j].best = n; l[j].id = i; l[j].m = m; } } else l[nl++] = { i, t.d, q, n, n, m }; }
        for (int j = 0; j < nl; j++) push({ l[j].id, px, (u8)l[j].n, (u8)l[j].m }); } }
    if (V.depth) for (int y = 0; y < thh; y++) { u16* o = &out.dep[(size_t)(y00 + y) * V.W + x00]; for (int x = 0; x < tw; x++) { const float* dp = C.dep + (y * 64 + x) * 8; float q = _mm256_reduce_max_ps_(_mm256_load_ps(dp)); o[x] = q > 0 ? _cvtss_sh(min(1.f / q, 60000.f), 0) : 0; } }
    if (C.qm.empty()) return; memset(C.col, 0, sizeof C.col); alignas(64) float v0[16][8], vx[16][8], vy[16][8], ve[16][8], xx[16], yy[16], w[16];
    for (int m : C.qm) { auto& q = C.q[C.mi[m]]; const Mat& mt = mat[m]; const bool dv = mt.flags & (MAP | NMAP | OMAP | EMAP), ne = mt.flags & (VCOL | SET | HAIR); const int n = (int)q.size();
      for (int b = 0; b < n; b += 16) { const int c = min(16, n - b); u32 back = 0; for (int i = 0; i < c; i++) { const Fr& f = q[b + i]; const Set& t = C.set[f.s]; const Draw& d = draws[t.d]; float x = (f.px & 63) + cen[f.m][0], y = (f.px >> 6) + cen[f.m][1]; float e0 = t.A[0] * x + t.B[0] * y + t.C[0], e1 = t.A[1] * x + t.B[1] * y + t.C[1], e2 = t.A[2] * x + t.B[2] * y + t.C[2], in = 1.f / (e0 + e1 + e2); __m256 p0 = _mm256_load_ps(&d.vw[t.i[0]].px), p1 = _mm256_load_ps(&d.vw[t.i[1]].px), p2 = _mm256_load_ps(&d.vw[t.i[2]].px); __m256 b0 = _mm256_set1_ps(e0 * in), b1 = _mm256_set1_ps(e1 * in), b2 = _mm256_set1_ps(e2 * in), r = _mm256_fmadd_ps(p0, b0, _mm256_fmadd_ps(p1, b1, _mm256_mul_ps(p2, b2))); _mm256_store_ps(v0[i], r);
          if (dv) { __m256 sA = _mm256_set1_ps(t.A[0] + t.A[1] + t.A[2]), sB = _mm256_set1_ps(t.B[0] + t.B[1] + t.B[2]), iv = _mm256_set1_ps(in); auto D = [&](const float* a, __m256 s) { return _mm256_mul_ps(_mm256_fnmadd_ps(r, s, _mm256_fmadd_ps(p0, _mm256_set1_ps(a[0]), _mm256_fmadd_ps(p1, _mm256_set1_ps(a[1]), _mm256_mul_ps(p2, _mm256_set1_ps(a[2]))))), iv); }; _mm256_store_ps(vx[i], D(t.A, sA)); _mm256_store_ps(vy[i], D(t.B, sB)); }
          if (ne) { if (d.ex) { __m256 q0 = _mm256_load_ps(&d.ex[t.i[0]].r), q1 = _mm256_load_ps(&d.ex[t.i[1]].r), q2 = _mm256_load_ps(&d.ex[t.i[2]].r); _mm256_store_ps(ve[i], _mm256_fmadd_ps(q0, b0, _mm256_fmadd_ps(q1, b1, _mm256_mul_ps(q2, b2)))); } else _mm256_store_ps(ve[i], _mm256_setr_ps(1, 1, 1, 1, 0, 0, 0, 0)); }
          // which side of the surface is this
          if (mt.flags & TWOSIDE) { const CV* o = cvs[t.d].data(); const CV &A = o[t.i[0]], &B = o[t.i[1]], &D = o[t.i[2]]; float ar; if (!((A.code | B.code | D.code) & 16)) ar = (B.sx - A.sx) * (D.sy - A.sy) - (D.sx - A.sx) * (B.sy - A.sy); else ar = (float)((double)A.X * ((double)B.Y * D.W - (double)B.W * D.Y) + (double)A.Y * ((double)B.W * D.X - (double)B.X * D.W) + (double)A.W * ((double)B.X * D.Y - (double)B.Y * D.X)); if ((ar < 0) != (d.neg != V.mirror)) back |= 1u << i; }
          xx[i] = x + x00; yy[i] = y + y00; w[i] = f.n * 0.125f; }
        for (int i = c; i < 16; i++) { memcpy(v0[i], v0[0], 32); if (dv) { memcpy(vx[i], vx[0], 32); memcpy(vy[i], vy[0], 32); } if (ne) memcpy(ve[i], ve[0], 32); xx[i] = xx[0]; yy[i] = yy[0]; w[i] = 0; }
        F a[8]; In in; tr(v0, a); in.P = { a[0], a[1], a[2] }; in.u = a[3]; in.N = { a[4], a[5], a[6] }; in.v = a[7]; if (dv) { tr(vx, a); in.dPx = { a[0], a[1], a[2] }; in.dux = a[3]; in.dvx = a[7]; tr(vy, a); in.dPy = { a[0], a[1], a[2] }; in.duy = a[3]; in.dvy = a[7]; } if (ne) { tr(ve, a); in.col = { a[0], a[1], a[2] }; in.ex = { a[4], a[5], a[6] }; in.rnd = a[7]; } in.fx = _mm512_load_ps(xx); in.fy = _mm512_load_ps(yy); in.act = (M)((1u << c) - 1); in.back = (M)back;
        V3 rgb; F vz; shade16(mt, L, V.vw, in, rgb, vz); alignas(64) float R_[16], G_[16], B_[16], A_[16]; F W_ = _mm512_load_ps(w); _mm512_store_ps(R_, rgb.x * W_); _mm512_store_ps(G_, rgb.y * W_); _mm512_store_ps(B_, rgb.z * W_); _mm512_store_ps(A_, V.pass ? vz * s1(0.01f) * W_ : W_); for (int i = 0; i < c; i++) { float* o = C.col + q[b + i].px * 4; o[0] += R_[i]; o[1] += G_[i]; o[2] += B_[i]; o[3] += A_[i]; } }
      q.clear(); } C.qm.clear();
    // add this moment of the open shutter to the picture
    const F wt = s1(V.weight); const bool fresh = !out.tt[k]; out.tt[k] = 1; for (int y = 0; y < thh; y++) { u16* o = &out.px[((size_t)(y00 + y) * V.W + x00) * 4]; const float* s = C.col + y * 256; for (int x = 0; x < tw * 4; x += 16) { int r = tw * 4 - x; __mmask16 m = r >= 16 ? 0xffff : (__mmask16)((1u << r) - 1); F c = _mm512_loadu_ps(s + x) * wt; if (!fresh) c = c + _mm512_cvtph_ps(_mm256_maskz_loadu_epi16(m, o + x)); _mm256_mask_storeu_epi16(o + x, m, _mm512_cvtps_ph(c, _MM_FROUND_TO_NEAREST_INT | _MM_FROUND_NO_EXC)); } }
  }
  static float _mm256_reduce_max_ps_(__m256 v) { __m128 a = _mm_max_ps(_mm256_castps256_ps128(v), _mm256_extractf128_ps(v, 1)); a = _mm_max_ps(a, _mm_movehl_ps(a, a)); return _mm_cvtss_f32(_mm_max_ss(a, _mm_shuffle_ps(a, a, 1))); }
  static bool gone(const float* p, float x, float y, float z) { // eye holes and the open mouth are cut out of the face
    if (z <= 0.2f) return false; for (int i = 0; i < 2; i++) { const float* h = p + 30 + i * 4; float a = (x - h[0]) / h[2], b = (y - h[1]) / h[3]; if (a * a + b * b < 1) return true; } const float *m = p + 38, *n = p + 42; float xx = x / m[0]; if (fabsf(xx) < 1) { float b = n[0] + m[3] * xx * xx + n[1] * xx, k = sqrtf(1 - xx * xx); if (y < b + m[1] * k && y > b - m[2] * powf(k, 1.15f)) return true; } return false; }
  static void tr(const float (*a)[8], F* o) { // sixteen rows of eight into eight columns of sixteen
    __m512 r[8], t[8]; for (int i = 0; i < 8; i++) r[i] = _mm512_insertf32x8(_mm512_castps256_ps512(_mm256_load_ps(a[i])), _mm256_load_ps(a[i + 8]), 1); for (int i = 0; i < 4; i++) { t[i * 2] = _mm512_unpacklo_ps(r[i * 2], r[i * 2 + 1]); t[i * 2 + 1] = _mm512_unpackhi_ps(r[i * 2], r[i * 2 + 1]); }
    __m512 s[8]; for (int i = 0; i < 2; i++) { int q = i * 4; s[q] = _mm512_shuffle_ps(t[q], t[q + 2], 0x44); s[q + 1] = _mm512_shuffle_ps(t[q], t[q + 2], 0xEE); s[q + 2] = _mm512_shuffle_ps(t[q + 1], t[q + 3], 0x44); s[q + 3] = _mm512_shuffle_ps(t[q + 1], t[q + 3], 0xEE); }
    const __m512i lo = _mm512_setr_epi64(0, 1, 8, 9, 4, 5, 12, 13), hi = _mm512_setr_epi64(2, 3, 10, 11, 6, 7, 14, 15); for (int i = 0; i < 4; i++) { o[i] = _mm512_castpd_ps(_mm512_permutex2var_pd(_mm512_castps_pd(s[i]), lo, _mm512_castps_pd(s[i + 4]))); o[i + 4] = _mm512_castpd_ps(_mm512_permutex2var_pd(_mm512_castps_pd(s[i]), hi, _mm512_castps_pd(s[i + 4]))); } }
  void finish(Slot& s) { const int TX = (s.W + 63) / 64; for (size_t k = 0; k < s.tt.size(); k++) if (!s.tt[k]) { int x = (int)(k % TX) * 64, y = (int)(k / TX) * 64; for (int j = y; j < min(s.H, y + 64); j++) memset(&s.px[((size_t)j * s.W + x) * 4], 0, min(64, s.W - x) * 8); s.tt[k] = 1; } }
  void mirror(int id) { Slot& s = slot[id]; finish(s); mir.w = s.W; mir.h = s.H; mir.fmt = 1; mir.clS = mir.clT = true; mir.d.resize((size_t)s.W * s.H); for (size_t i = 0; i < (size_t)s.W * s.H; i++) { float o[4]; _mm_storeu_ps(o, _mm_cvtph_ps(_mm_loadl_epi64((const __m128i*)&s.px[i * 4]))); mir.d[i] = packE5(o[0], o[1], o[2]); } buildMips(mir); }

  // ---------------------------------------------------------------- video encoder (ffmpeg reads the pictures from us)
  FILE* vid = nullptr; void closeVideo() { if (vid) { int e = pclose(vid); if (e) fprintf(stderr, "video encoder ended with %d\n", e); vid = nullptr; } }
  void video(const string& cmd) { closeVideo(); vid = popen(cmd.c_str(), "w"); if (!vid) throw runtime_error("no video encoder"); }
  void toVideo(const vector<u8>& f) { if (!vid || fwrite(f.data(), 1, f.size(), vid) != f.size()) throw runtime_error("video encoder stopped"); }
  ~Session() { closeVideo(); }
  // ---------------------------------------------------------------- orders from the film page
  void run(const u8* p, const u8* end, vector<u8>& out) {
    vector<int> need; while (p + 8 <= end) { u32 op = ((const u32*)p)[0], len = ((const u32*)p)[1]; const u32* a = (const u32*)(p + 8); const float* f = (const float*)a; p += 8 + len; switch (op) {
      case 1: { Geo& g = geo[a[0]]; g.nv = a[1]; u32 bits = a[2]; const u32* q = a + 3; auto rd = [&](int b, vector<float>& v, int n) { if (bits >> b & 1) { v.assign((const float*)q, (const float*)q + (size_t)g.nv * n); q += (size_t)g.nv * n; } }; rd(0, g.pos, 3); rd(1, g.nor, 3); rd(2, g.uv, 2); rd(3, g.col, 4); if (bits >> 4 & 1) { g.si.assign((const u16*)q, (const u16*)q + (size_t)g.nv * 4); q += (size_t)g.nv * 2; } rd(5, g.sw, 4); rd(6, g.tan, 3); rd(7, g.aux, 3); rd(8, g.bake, 3); g.ver++; break; }
      case 2: { Piece& k = piece[a[0]]; k = Piece(); k.gid = a[1]; k.raw.assign(a + 3, a + 3 + a[2]); break; }
      case 3: { Tex& t = tex[a[0]]; t = Tex(); t.w = a[1]; t.h = a[2]; t.fmt = a[3]; u32 fl = a[4]; t.srgb = fl & 1; t.clS = fl & 2; t.clT = fl & 4; t.aniso = a[5]; int nl = a[6]; if (t.fmt == 0) { const u8* s = (const u8*)(a + 7); size_t n = (size_t)t.w * t.h; t.d.resize(n); u32 lut[256]; for (int i = 0; i < 256; i++) { float v = i / 255.f; if (t.srgb) v = sqrtf(v <= 0.04045f ? v / 12.92f : powf((v + 0.055f) / 1.055f, 2.4f)); lut[i] = (u32)(v * 1023.f + 0.5f); } for (size_t i = 0; i < n; i++) t.d[i] = lut[s[i * 4]] | lut[s[i * 4 + 1]] << 10 | lut[s[i * 4 + 2]] << 20; if (fl & 8) buildMips(t); else { t.nl = 1; t.off[0] = 0; } } else { const u16* s = (const u16*)(a + 7); t.nl = nl; size_t o = 0; for (int l = 0; l < nl; l++) { t.off[l] = (int)o; o += (size_t)max(1, t.w >> l) * max(1, t.h >> l); } t.d.resize(o); for (size_t i = 0; i < o; i++) { float c[4]; _mm_storeu_ps(c, _mm_cvtph_ps(_mm_loadl_epi64((const __m128i*)(s + i * 4)))); t.d[i] = packE5(c[0], c[1], c[2]); } } break; }
      case 4: { const u32 n = a[0]; const u32* q = a + 1; for (u32 i = 0; i < n; i++, q += 72) { Mat& m = mat[q[0]]; m.flags = q[1]; m.side = q[2]; auto tx = [&](u32 id) -> const Tex* { if (!id) return nullptr; auto it = tex.find(id); return it == tex.end() ? nullptr : &it->second; }; m.map = tx(q[3]); m.nor = tx(q[4]); m.orm = tx(q[5]); m.emi = tx(q[6]); m.poly = ((const float*)q)[7]; if (!m.map) m.flags &= ~MAP; if (!m.nor) m.flags &= ~NMAP; if (!m.orm) m.flags &= ~OMAP; if (!m.emi) m.flags &= ~EMAP; memcpy(m.p, q + 8, 256); } break; }
      case 5: { Inst& i = inst[a[0]]; i.n = a[1]; i.hc = a[2] & 1; i.hb = a[2] & 2; const float* q = f + 3; i.m.assign(q, q + i.n * 16); q += i.n * 16; if (i.hc) { i.c.assign(q, q + i.n * 3); q += i.n * 3; } if (i.hb) i.b.assign(q, q + i.n * 3); i.ver++; break; }
      case 10: { envId = a[0]; memcpy(&g, a + 1, sizeof(Glob)); break; }
      case 11: { u32 n = a[0]; const u32* q = a + 1; if (skel.size() < n) skel.resize(n); for (u32 i = 0; i < n; i++) { u32 k = *q++; skel[i].assign((const float*)q, (const float*)q + k * 16); q += k * 16; } break; }
      case 12: { u32 n = a[0]; draws.resize(n); const u32* q = a + 1; for (u32 i = 0; i < n; i++, q += 23) { Draw& d = draws[i]; d.id = q[0]; d.piece = q[1]; d.mat = q[2]; d.skel = (int)q[3]; d.inst = (int)q[4]; d.layers = q[5]; d.neg = q[6]; memcpy(d.m, q + 7, 64); d.vw = nullptr; d.cl = nullptr; } posed(need); break; }
      case 13: shadows(a[0], a[1], a[2]); break;
      case 14: { View v; v.slot = a[0]; v.W = a[1]; v.H = a[2]; v.layers = a[3]; v.occ = a[4]; v.pass = a[5]; v.clear = a[6]; v.depth = a[7]; v.mirror = a[8]; v.weight = f[9]; v.nearz = f[10]; memcpy(v.vp, f + 11, 64); memcpy(v.vw.cam, f + 27, 12); memcpy(v.vw.vrow, f + 30, 16); v.vw.W = v.W; v.vw.H = v.H; v.S = 8; render(v); break; }
      case 15: mirror(a[0]); break;
      case 16: { Slot& s = slot[a[0]]; finish(s); size_t o = out.size(), n = (size_t)s.W * s.H * 8; out.resize(o + n); memcpy(out.data() + o, s.px.data(), n); break; }
      case 17: { // how far away things are, at any size (nearest of the pixels underneath)
        Slot& s = slot[a[0]]; const int w = a[1], h = a[2], fx = max(1, s.W / w), fy = max(1, s.H / h); size_t o = out.size(); out.resize(o + (size_t)w * h * 2); u16* q = (u16*)(out.data() + o); for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { u16 b = 0; for (int j = 0; j < fy; j++) for (int i = 0; i < fx; i++) { u16 v = s.dep[(size_t)(y * fy + j) * s.W + x * fx + i]; if (v && (!b || v > b)) b = v; else if (!v) { b = 0; i = fx; j = fy; } } q[(size_t)y * w + x] = b; } break; }
      case 19: { // glows and glass drawn by the browser go on top of a layer (they may be half the size)
        Slot& s = slot[a[0]]; finish(s); const bool pre = a[1]; const int w = a[2], h = a[3]; const u16* q = (const u16*)(a + 4); const bool half = w != s.W; if (half) { up.resize((size_t)(w + 2) * (h + 2) * 4); pool->run((h + 2 + 31) / 32, [&](int j, int) { for (int y = j * 32; y < min(h + 2, j * 32 + 32); y++) { const u16* r = q + (size_t)min(h - 1, max(0, y - 1)) * w * 4; float* d = &up[(size_t)y * (w + 2) * 4]; for (int x = 0; x < w; x += 4) _mm512_storeu_ps(d + 4 + x * 4, _mm512_cvtph_ps(_mm256_loadu_si256((const __m256i*)(r + x * 4)))); memcpy(d, d + 4, 16); memcpy(d + (w + 1) * 4, d + w * 4, 16); } }); }
        pool->run((s.H + 15) / 16, [&](int j, int) { const __m512 f0 = _mm512_setr_ps(.75f, .75f, .75f, .75f, .25f, .25f, .25f, .25f, .75f, .75f, .75f, .75f, .25f, .25f, .25f, .25f); const __m512i i0 = _mm512_setr_epi32(0, 1, 2, 3, 4, 5, 6, 7, 4, 5, 6, 7, 8, 9, 10, 11), i1_ = _mm512_setr_epi32(4, 5, 6, 7, 0, 1, 2, 3, 8, 9, 10, 11, 4, 5, 6, 7); (void)i1_; for (int y = j * 16; y < min(s.H, j * 16 + 16); y++) for (int x = 0; x < s.W; x += 4) { u16* o = &s.px[((size_t)y * s.W + x) * 4]; int r = min(4, s.W - x) * 4; __mmask16 m = r >= 16 ? 0xffff : (__mmask16)((1u << r) - 1); __m512 c; if (half) { float fy = (y + 0.5f) * 0.5f - 0.5f + 1.f; int y0 = (int)fy; fy -= y0; const float *p = &up[((size_t)y0 * (w + 2) + x / 2) * 4], *p1 = p + (size_t)(w + 2) * 4; __m512 v = _mm512_add_ps(_mm512_mul_ps(_mm512_loadu_ps(p), _mm512_set1_ps(1 - fy)), _mm512_mul_ps(_mm512_loadu_ps(p1), _mm512_set1_ps(fy))); // columns x/2-1 .. x/2+2
              const __m512 a_ = _mm512_shuffle_f32x4(v, v, _MM_SHUFFLE(2, 1, 1, 0)), b_ = _mm512_shuffle_f32x4(v, v, _MM_SHUFFLE(3, 2, 2, 1)); const __m512 g = _mm512_setr_ps(.75f, .75f, .75f, .75f, .25f, .25f, .25f, .25f, .75f, .75f, .75f, .75f, .25f, .25f, .25f, .25f); c = _mm512_add_ps(a_, _mm512_mul_ps(_mm512_sub_ps(b_, a_), g)); (void)f0; (void)i0; } else c = _mm512_cvtph_ps(_mm256_maskz_loadu_epi16(m, q + ((size_t)y * s.W + x) * 4)); if (!_mm512_test_epi32_mask(_mm512_castps_si512(c), _mm512_castps_si512(c))) continue; __m512 d = _mm512_cvtph_ps(_mm256_maskz_loadu_epi16(m, o)), al = _mm512_permute_ps(c, 0xFF), i = _mm512_sub_ps(_mm512_set1_ps(1.f), al), e = _mm512_fmadd_ps(d, i, c); if (!pre) e = _mm512_mask_blend_ps(0x8888, e, d); _mm256_mask_storeu_epi16(o, m, _mm512_cvtps_ph(e, _MM_FROUND_TO_NEAREST_INT | _MM_FROUND_NO_EXC)); } }); break; }
      case 20: { // lens and film look; answers with the picture and/or passes it to the video encoder
        double t0 = now(); LensP P; memcpy(&P, a + 4, sizeof P); auto ly = [&](int k) -> Layer { Slot& s = slot[k]; finish(s); return { s.px.data(), s.W, s.H }; }; Layer none{ nullptr, 0, 0 }; u32 fl = a[0]; const int W = a[1], H = a[2]; lens.run(P, ly(0), fl & 1 ? ly(1) : none, fl & 2 ? ly(2) : none, W, H, fl & 4, fl & 8, [&](int n, const function<void(int, int)>& f) { pool->run(n, f); }); if (fl & 4) out.insert(out.end(), lens.rgba.begin(), lens.rgba.end()); if (fl & 8) toVideo(lens.yuv); prof["lens"] += now() - t0; break; }
      case 21: { video(string((const char*)(a + 1), a[0])); break; }
      case 22: { toVideo(vector<u8>((const u8*)(a + 1), (const u8*)(a + 1) + a[0])); break; }
      case 23: { closeVideo(); break; }
      case 18: { string s; for (auto& k : prof) { char b[64]; snprintf(b, 64, "%s %.0f, ", k.first.c_str(), k.second); s += b; } prof.clear(); out.insert(out.end(), s.begin(), s.end()); break; }
      default: fprintf(stderr, "unknown order %u\n", op); return; } }
  }
};

// ---------------------------------------------------------------- local connection to the film page
static mutex busy; static map<string, unique_ptr<Session>> sessions;
static bool readAll(int s, u8* p, size_t n) { while (n) { ssize_t k = recv(s, p, n, 0); if (k <= 0) return false; p += k; n -= k; } return true; }
static bool sendAll(int s, const u8* p, size_t n) { while (n) { ssize_t k = send(s, p, n, MSG_NOSIGNAL); if (k <= 0) return false; p += k; n -= k; } return true; }
static void serve(int s) {
  int one = 1; setsockopt(s, IPPROTO_TCP, TCP_NODELAY, &one, sizeof one); int bz = 8 << 20; setsockopt(s, SOL_SOCKET, SO_SNDBUF, &bz, sizeof bz); setsockopt(s, SOL_SOCKET, SO_RCVBUF, &bz, sizeof bz); AV<u8> body; vector<u8> out; string h; char b[8192];
  for (;;) { h.clear(); size_t e; while ((e = h.find("\r\n\r\n")) == string::npos) { ssize_t k = recv(s, b, sizeof b, 0); if (k <= 0) { close(s); return; } h.append(b, k); if (h.size() > 1 << 20) { close(s); return; } }
    size_t len = 0; { string l = h.substr(0, e); for (auto& c : l) c = (char)tolower(c); size_t q = l.find("content-length:"); if (q != string::npos) len = strtoull(l.c_str() + q + 15, nullptr, 10); } body.resize(len); size_t have = min(len, h.size() - e - 4); memcpy(body.data(), h.data() + e + 4, have); if (!readAll(s, body.data() + have, len - have)) { close(s); return; }
    size_t p0 = h.find(' '), p1 = h.find(' ', p0 + 1); string path = h.substr(p0 + 1, p1 - p0 - 1); out.clear(); { lock_guard<mutex> l(busy); if (path.rfind("/bye/", 0) == 0) sessions.erase(path.substr(5)); else { auto& q = sessions[path]; if (!q) q = make_unique<Session>(); try { q->run(body.data(), body.data() + len, out); } catch (exception& x) { fprintf(stderr, "failed: %s\n", x.what()); } } }
    char hd[256]; int n = snprintf(hd, sizeof hd, "HTTP/1.1 200 OK\r\nAccess-Control-Allow-Origin: *\r\nContent-Type: application/octet-stream\r\nContent-Length: %zu\r\nCache-Control: no-store\r\n\r\n", out.size()); if (!sendAll(s, (u8*)hd, n) || !sendAll(s, out.data(), out.size())) { close(s); return; } }
}
int main(int argc, char** argv) {
  signal(SIGPIPE, SIG_IGN); int port = argc > 1 ? atoi(argv[1]) : 0; NT = argc > 2 ? atoi(argv[2]) : (int)thread::hardware_concurrency(); _mm_setcsr(_mm_getcsr() | 0x8040); pool = new Pool(NT);
  int l = socket(AF_INET, SOCK_STREAM, 0), one = 1; setsockopt(l, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one); sockaddr_in a{}; a.sin_family = AF_INET; a.sin_addr.s_addr = htonl(INADDR_LOOPBACK); a.sin_port = htons((u16)port); if (::bind(l, (sockaddr*)&a, sizeof a) || listen(l, 16)) { perror("listen"); return 1; } socklen_t n = sizeof a; getsockname(l, (sockaddr*)&a, &n); printf("PORT %d\n", ntohs(a.sin_port)); fflush(stdout);
  thread([] { char c; while (read(0, &c, 1) > 0) {} _exit(0); }).detach(); // ends together with the program that started it
  for (;;) { int s = accept(l, nullptr, nullptr); if (s < 0) continue; thread(serve, s).detach(); }
}
