// The camera lens and the film look: depth blur, bloom, streaks, light shafts, colour grade, grain.
#pragma once
#include "simd.h"
#include <functional>
struct LensP { // same order as written by engine.js
  float half, dof, zf, ap, mx, near, nmx, th, streak, rays, rcx, rcy, rlen, rdec; float ex, bk, fr, wh, bl, sat, con, vg, gr; float tint[3], lift[3], gam[3], stc[3];
};
struct Layer { const uint16_t* px; int w, h; };
struct Lens { struct Im; std::vector<Im*> im; Im& get(int i, int w, int h, int c, int p); struct Over { std::vector<uint8_t> px; int x = 0, y = 0, w = 0, h = 0; } over; std::vector<uint8_t> rgba; std::vector<uint8_t> yuv; void run(const LensP& P, Layer bg, Layer fg, Layer nr, int W, int H, bool wantRGBA, bool wantYUV, const std::function<void(int, const std::function<void(int, int)>&)>& par); };
