// Sixteen numbers at a time (AVX-512).
#pragma once
#include <immintrin.h>
#include <cstdint>
#include <cmath>
#include <vector>
typedef __m512 F; typedef __m512i I; typedef __mmask16 M;
#define FI static inline __attribute__((always_inline))
FI F s1(float x) { return _mm512_set1_ps(x); }
FI I i1(int x) { return _mm512_set1_epi32(x); }
FI F vmin(F a, F b) { return _mm512_min_ps(a, b); }
FI F vmax(F a, F b) { return _mm512_max_ps(a, b); }
FI F sel(M m, F a, F b) { return _mm512_mask_blend_ps(m, b, a); } // m ? a : b
FI F sat(F x) { return vmin(vmax(x, s1(0.f)), s1(1.f)); }
FI F mixf(F a, F b, F t) { return a + (b - a) * t; }
FI F vfloor(F x) { return _mm512_roundscale_ps(x, 0x09); }
FI F vsqrt(F x) { return _mm512_sqrt_ps(vmax(x, s1(0.f))); }
FI F rsq(F x) { x = vmax(x, s1(1e-20f)); F y = _mm512_rsqrt14_ps(x); return y * (s1(1.5f) - s1(0.5f) * x * y * y); }
FI M lt(F a, F b) { return _mm512_cmp_ps_mask(a, b, _CMP_LT_OQ); }
FI M le(F a, F b) { return _mm512_cmp_ps_mask(a, b, _CMP_LE_OQ); }
FI M gt(F a, F b) { return _mm512_cmp_ps_mask(a, b, _CMP_GT_OQ); }
FI F absf(F x) { return _mm512_abs_ps(x); }
FI F smooth(float a, float b, F x) { F t = sat((x - s1(a)) * s1(1.f / (b - a))); return t * t * (s1(3.f) - s1(2.f) * t); }
FI F vlog2(F x) { x = vmax(x, s1(1e-30f)); F e = _mm512_getexp_ps(x), m = _mm512_getmant_ps(x, _MM_MANT_NORM_1_2, _MM_MANT_SIGN_zero), s = (m - s1(1.f)) / (m + s1(1.f)), q = s * s; return e + s1(2.88539008f) * s * (s1(1.f) + q * (s1(0.333333333f) + q * (s1(0.2f) + q * (s1(0.142857143f) + q * s1(0.111111f))))); }
FI F vexp2(F x) { x = vmin(vmax(x, s1(-120.f)), s1(120.f)); F f = vfloor(x), t = x - f; F p = s1(1.f) + t * (s1(0.693147181f) + t * (s1(0.240226507f) + t * (s1(0.0555041087f) + t * (s1(0.00961812911f) + t * (s1(0.00133335581f) + t * s1(0.000154035f)))))); return _mm512_scalef_ps(p, f); }
FI F vpow(F x, float k) { return vexp2(vlog2(x) * s1(k)); }
FI F vexp(F x) { return vexp2(x * s1(1.44269504f)); }
FI F vasin(F x) { F a = absf(x), r = vsqrt(s1(1.f) - a) * (s1(1.5707288f) + a * (s1(-0.2121144f) + a * (s1(0.0742610f) + a * s1(-0.0187293f)))); r = s1(1.57079633f) - r; return sel(lt(x, s1(0.f)), -r, r); }
FI F vatan2(F y, F x) { F ax = absf(x), ay = absf(y), mx = vmax(ax, ay), mn = vmin(ax, ay), a = mn / vmax(mx, s1(1e-20f)), s = a * a; F r = ((s1(-0.0464964749f) * s + s1(0.15931422f)) * s - s1(0.327622764f)) * s * a + a; r = sel(gt(ay, ax), s1(1.57079637f) - r, r); r = sel(lt(x, s1(0.f)), s1(3.14159274f) - r, r); return sel(lt(y, s1(0.f)), -r, r); }

FI F vsin_(F a) { F k = _mm512_roundscale_ps(a * s1(0.318309886f), 0x08), x = a - k * s1(3.14159265f), q = x * x; F r = x * (s1(1.f) + q * (s1(-0.16666667f) + q * (s1(0.0083333310f) + q * (s1(-0.00019840874f) + q * s1(2.7525562e-6f))))); I o = _mm512_slli_epi32(_mm512_cvtps_epi32(k), 31); return _mm512_castsi512_ps(_mm512_xor_si512(_mm512_castps_si512(r), o)); }
FI F vcos_(F a) { return vsin_(a + s1(1.57079633f)); }

struct V3 { F x, y, z; };
FI V3 v3(float a, float b, float c) { return { s1(a), s1(b), s1(c) }; }
FI V3 v3(const float* p) { return v3(p[0], p[1], p[2]); }
FI V3 operator+(V3 a, V3 b) { return { a.x + b.x, a.y + b.y, a.z + b.z }; }
FI V3 operator-(V3 a, V3 b) { return { a.x - b.x, a.y - b.y, a.z - b.z }; }
FI V3 operator*(V3 a, V3 b) { return { a.x * b.x, a.y * b.y, a.z * b.z }; }
FI V3 operator*(V3 a, F b) { return { a.x * b, a.y * b, a.z * b }; }
FI V3& operator+=(V3& a, V3 b) { a = a + b; return a; }
FI F dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
FI V3 cross(V3 a, V3 b) { return { a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x }; }
FI V3 norm(V3 a) { return a * rsq(dot(a, a)); }
FI V3 mix3(V3 a, V3 b, F t) { return { mixf(a.x, b.x, t), mixf(a.y, b.y, t), mixf(a.z, b.z, t) }; }
FI V3 sel3(M m, V3 a, V3 b) { return { sel(m, a.x, b.x), sel(m, a.y, b.y), sel(m, a.z, b.z) }; }

// ---------------------------------------------------------------- shared data
enum { MAP = 1, NMAP = 2, OMAP = 4, EMAP = 8, SHEEN = 16, COAT = 32, SET = 64, SKIN = 128, HAIR = 256, CUT = 512, UNLIT = 1024, NOFOG = 2048, TWOSIDE = 4096, MIRROR = 8192, VCOL = 16384, BLEND = 32768, ADDB = 65536, AMAP = 131072 };
struct Tex { int w = 0, h = 0, nl = 0, fmt = 0, aniso = 1; bool srgb = false, clS = false, clT = false; alignas(64) int off[16] = {0}; std::vector<uint32_t> d; };
struct Mat { uint32_t flags = 0; int side = 0; const Tex *map = nullptr, *nor = nullptr, *orm = nullptr, *emi = nullptr, *alp = nullptr; int fx = 0; float poly = 0; float p[64] = {0}; };
struct Glob { // same order as written by native.js
  float keyDir[3], keyCol[3], keyMat[16], keyB[3], keySet; float rimDir[2][3], rimCol[2][3], fillDir[3], fillCol[3]; float sh[9][3]; float envI, ambU[3], ambD[3]; float domeC[4]; float aoSet, aoChar; float npl, pl[5][4], pc[5][3]; float fogC[3], fogP[3]; float bakeI, setTint[3], mirI, time, keyTaps; float nDome, domeDir[16][3], domeMat[16][16];
};
struct Lights { const Glob* g; const Tex *env, *mir; const uint16_t* key; int keyN; const uint16_t* dome; int domeN; };
struct ViewP { float cam[3], vrow[4]; int W, H; };
struct In { V3 P, N; F u, v; V3 dPx, dPy; F dux, dvx, duy, dvy; V3 col, ex; F rnd, fx, fy; M act, back; };
void shade16(const Mat&, const Lights&, const ViewP&, const In&, V3& out, F& vz);
void shadeGlass(const Mat&, const Lights&, const ViewP&, const In&, V3& out, F& a); // see-through things: light added, share of the background hidden
void buildMips(Tex& t);
uint32_t packE5(float r, float g, float b);
