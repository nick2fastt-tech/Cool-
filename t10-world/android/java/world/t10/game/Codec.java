package world.t10.game;

import java.util.Arrays;

/**
 * Packs shapes, movements, maps and words very small, so the whole game fits into a tiny app.
 * Writing and reading are the same steps: every number goes through the coder below, which guesses it from what it has seen so far
 * and only stores the surprise. Only whole numbers and plain + - * / are used, so every phone gets exactly the same result.
 */
class Codec {
    final boolean enc; byte[] b; int n; private int x1 = 0, x2 = -1, x; int lim = 180;
    private static final int[] SQ = new int[4097], ST = new int[4096], DT = new int[1024];
    static {
        int[] t = {1, 2, 3, 6, 10, 16, 27, 45, 73, 120, 194, 310, 488, 747, 1101, 1546, 2047, 2549, 2994, 3348, 3607, 3785, 3901, 3975, 4022, 4050, 4068, 4079, 4085, 4089, 4092, 4093, 4094, 4094};
        for (int i = 0; i <= 4096; i++) { int d = i - 2048, w = d & 127, k = (d >> 7) + 16; SQ[i] = t[k] * (128 - w) + t[k + 1] * w + 64 >> 7; }
        int p = 0; for (int i = -2047; i <= 2047; i++) for (int v = SQ[i + 2048]; p <= v; p++) ST[p] = i;
        while (p < 4096) ST[p++] = 2047;
        for (int i = 0; i < 1024; i++) DT[i] = 16384 / (i + i + 3);
    }

    static int stretch(int p) { return ST[p]; }
    static int squash(int d) { return SQ[Math.max(0, Math.min(4096, d + 2048))]; }
    /** for writing */
    Codec() { enc = true; b = new byte[1 << 16]; }
    /** for reading */
    Codec(byte[] in, int at) { enc = false; b = in; n = at; for (int i = 0; i < 4; i++) x = x << 8 | next(); }
    private int next() { return n < b.length ? b[n++] & 255 : 0; }
    byte[] done() { for (int i = 0; i < 4; i++) { put(x1 >>> 24); x1 <<= 8; } return Arrays.copyOf(b, n); }
    private void put(int v) { if (n == b.length) b = Arrays.copyOf(b, n * 2); b[n++] = (byte) v; }

    /** only for finding out what takes how much room */
    double[] cost; int cat, base;
    /** one yes or no with a known chance p of 4096 */
    final int code(int y, int p) {
        int m = x1 + (x2 - x1 >>> 12) * p;
        if (cost != null) cost[base + cat] += -Math.log((y == 1 ? p : 4096 - p) / 4096.) / Math.log(2) / 8;
        if (!enc) y = x + Integer.MIN_VALUE <= m + Integer.MIN_VALUE ? 1 : 0;
        if (y == 1) x2 = m; else x1 = m + 1;
        while (((x1 ^ x2) & 0xff000000) == 0) { if (enc) put(x2 >>> 24); else x = x << 8 | next(); x1 <<= 8; x2 = x2 << 8 | 255; }
        return y;
    }
    /** one yes or no, guessed from three experiences in T that are weighed by W */
    final int bit(int y, int[] T, int a, int q, int c, int[] W, int w) {
        int ta = T[a], tb = T[q], tc = T[c], sa = ST[ta >>> 20], sb = ST[tb >>> 20], sc = ST[tc >>> 20];
        int d = (int) ((long) W[w] * sa + (long) W[w + 1] * sb + (long) W[w + 2] * sc >> 16); if (d > 2047) d = 2047; else if (d < -2047) d = -2047;
        int p = SQ[d + 2048]; y = code(y, p); int e = (y << 12) - p;
        W[w] += sa * e + 2048 >> 12; W[w + 1] += sb * e + 2048 >> 12; W[w + 2] += sc * e + 2048 >> 12;
        int g = y << 22; T[a] = learn(ta, g); T[q] = learn(tb, g); T[c] = learn(tc, g); return y;
    }
    private int learn(int t, int g) { int k = t & 1023, p = t >>> 10; if (k < lim) t++; return t + ((g - p >> 3) * DT[k] & 0xfffffc00); }
    final int raw(int v, int bits) { int r = 0; for (int i = bits - 1; i >= 0; i--) r = r * 2 + code(v >> i & 1, 2048); return r; }
    /** one of a few kinds, asked bit by bit */
    final int tree(int v, int bits, Flag F, int a, int q, int c) { int m = 1; for (int i = bits - 1; i >= 0; i--) m = m * 2 + F.go(v >> i & 1, m, a, q, c); return m - (1 << bits); }
    static int lg(int v) { return 32 - Integer.numberOfLeadingZeros(v < 0 ? -v : v); }
    static int lg(long v) { return 64 - Long.numberOfLeadingZeros(v < 0 ? -v : v); }
    static int div(int v, int d) { return v >= 0 ? (v + (d >> 1)) / d : -((-v + (d >> 1)) / d); }

    /** yes or no questions of k kinds */
    final class Flag {
        final int[] T, W; final int A, B, K;
        Flag(int k, int na, int nb, int nc) { K = k; A = na * k; B = (na + nb) * k; T = new int[(na + nb + nc) * k]; Arrays.fill(T, 1 << 31); W = new int[k * 3]; Arrays.fill(W, 26000); }
        int go(int y, int k, int a, int q, int c) { return bit(y, T, a * K + k, A + q * K + k, B + c * K + k, W, k * 3); }
        boolean is(boolean y, int k, int a, int q, int c) { return go(y ? 1 : 0, k, a, q, c) == 1; }
    }
    /** whole numbers around zero */
    final class Num {
        final int[] T, W; final int A, B;
        Num(int na, int nb, int nc) { A = na * 48; B = (na + nb) * 48; T = new int[(na + nb + nc) * 48]; Arrays.fill(T, 1 << 31); W = new int[144]; Arrays.fill(W, 26000); }
        int go(int v, int a, int q, int c) {
            a *= 48; q = q * 48 + A; c = c * 48 + B; if (bit(v == 0 ? 1 : 0, T, a, q, c, W, 0) == 1) return 0;
            int s = bit(v < 0 ? 1 : 0, T, a + 1, q + 1, c + 1, W, 3), m = v < 0 ? -v : v, e = 0, r = 1;
            for (; e < 30; e++) { int k = 2 + (e > 14 ? 14 : e); if (bit(m >> e > 1 ? 1 : 0, T, a + k, q + k, c + k, W, k * 3) == 0) break; }
            for (int i = e - 1; i >= 0; i--) { int y = m >> i & 1, j = e - 1 - i, k = j == 0 ? 17 + (e > 14 ? 14 : e) : 32 + (e > 9 ? 7 : e - 2) * 2 + (r & 1); r = r * 2 + (j < 2 ? bit(y, T, a + k, q + k, c + k, W, k * 3) : code(y, 2048)); }
            return s == 1 ? -r : r;
        }
        int go(int v) { return go(v, 0, 0, 0); }
    }

    // ------------------------------------------------------------------------------------------------ files that are being put together
    /** a file that grows, and the list of numbers its table of contents needs */
    static class Out {
        byte[] b = new byte[1 << 16]; int n;
        void room(int k) { if (n + k > b.length) b = Arrays.copyOf(b, Math.max(n + k, b.length * 2)); }
        int even() { while ((n & 3) != 0) { room(1); b[n++] = 0; } return n; }
        void u8(int v) { room(1); b[n++] = (byte) v; }
        void u16(int v) { room(2); b[n++] = (byte) v; b[n++] = (byte) (v >> 8); }
        void u32(int v) { u16(v); u16(v >> 16); }
        /** kind: 1 one byte, 2 two bytes, 4 four bytes, 5 a fraction stored as 4096ths */
        void put(int kind, int v) { if (kind == 1) u8(v); else if (kind == 2) u16(v); else if (kind == 4) u32(v); else u32(Float.floatToIntBits(v / 4096f)); }
    }
    StringBuilder log = new StringBuilder();
    /** the table of contents the game reads, written while the numbers become known */
    StringBuilder js = new StringBuilder();
    void say(double v) { String t = v == Math.rint(v) ? Long.toString((long) v) : Double.toString(v); log.append(t).append(' '); js.append(t); }
    void j(String t) { js.append(t); }

    // ------------------------------------------------------------------------------------------------ shapes
    private Flag fSym, fSeam, fMore, fIn, fSame, fStep; private Num nPos, nSeed, nUv, nUv0, nRank; int style;
    private long[] hk; private int[] hx, hy;
    /** contexts are kept from one shape to the next one, so similar shapes profit from each other */
    void shapes() { hk = new long[1 << 16]; hx = new int[1 << 16]; hy = new int[1 << 16]; fSym = new Flag(5, 72, 90, 72); fSeam = new Flag(8, 12, 12, 12); fMore = new Flag(8, 4, 8, 8); fIn = new Flag(2, 32, 64, 32); fSame = new Flag(3, 36, 36, 8); fStep = new Flag(8, 9, 81, 1); nPos = new Num(60, 60, 120); nSeed = new Num(12, 12, 12); nUv = new Num(40, 40, 80); nUv0 = new Num(4, 4, 4); nRank = new Num(8, 8, 8); }

    final class Shape {
        int np, nw; int[] P = new int[192], PA = new int[192], WP = new int[64], WN = new int[64], WL = new int[64], WA = new int[64], WB = new int[64], UV; int[][] L; boolean uv;
        int[] LV; /* in which lists a point is used, one bit each */ int[] val = new int[64];
        // only while writing: the shape as it was, and the new number of everything
        int[] oP, oW, oUV; int[][] oL; int[] pn, wn, po = new int[64], wo = new int[64];
        private int[] eu = new int[256], ev = new int[256], ea = new int[256], eb = new int[256], eo = new int[256], en = new int[256], ep = new int[256], es = new int[256]; private int head, tail, last, avg = 64, uavg = 64, ea0 = 64, ea1 = 64, turn = 1;
        private int[] ord, pos; private int no; private boolean[] used, in; private final int[] sd = new int[9]; private int[] tri; private int nt;

        /** lists of triangles, finest first. while writing, everything comes in as int arrays: points, the point of every corner, picture places, triangle lists */
        void go(int lists, int gridP, int gridUv, boolean withUv) {
            uv = withUv; if (uv) UV = new int[128]; L = new int[lists][]; LV = new int[64];
            if (enc) { pn = new int[oP.length / 3]; Arrays.fill(pn, -1); wn = new int[oW.length]; Arrays.fill(wn, -1); }
            for (int l = 0; l < lists; l++) walk(l); for (int i = 0; i < np * 3; i++) P[i] *= gridP; if (uv) for (int i = 0; i < nw * 2; i++) UV[i] *= gridUv;
        }
        private int[] fit(int[] a, int n) { return n > a.length ? Arrays.copyOf(a, Math.max(n, a.length * 2)) : a; }
        private int point(int old) { P = fit(P, np * 3 + 3); PA = fit(PA, np * 3 + 3); WL = fit(WL, np + 1); LV = fit(LV, np + 1); val = fit(val, np + 1); WL[np] = -1; LV[np] = 0; val[np] = 0; if (enc) { po = fit(po, np + 1); po[np] = old; pn[old] = np; } return np++; }
        private int corner(int p, int old, int a, int q) { WP = fit(WP, nw + 1); WN = fit(WN, nw + 1); WA = fit(WA, nw + 1); WB = fit(WB, nw + 1); if (uv) UV = fit(UV, nw * 2 + 2); WP[nw] = p; WN[nw] = WL[p]; WL[p] = nw; WA[nw] = a; WB[nw] = q; if (enc) { wo = fit(wo, nw + 1); wo[nw] = old; wn[old] = nw; } return nw++; }
        private int edge(int u, int v, int a, int q, int o) { if (tail == eu.length) { int k = tail * 2; eu = Arrays.copyOf(eu, k); ev = Arrays.copyOf(ev, k); ea = Arrays.copyOf(ea, k); eb = Arrays.copyOf(eb, k); eo = Arrays.copyOf(eo, k); en = Arrays.copyOf(en, k); ep = Arrays.copyOf(ep, k); es = Arrays.copyOf(es, k); } eu[tail] = u; ev[tail] = v; ea[tail] = a; eb[tail] = q; eo[tail] = o; es[tail] = 1; return tail++; }
        private void link(int a, int q) { en[a] = q; ep[q] = a; }
        private void add(int a, int q, int c) { tri = fit(tri, nt * 3 + 3); tri[nt * 3] = a; tri[nt * 3 + 1] = q; tri[nt * 3 + 2] = c; nt++; val[WP[a]]++; val[WP[q]]++; val[WP[c]]++; }
        private long d2(int p, int x, int y, int z) { long a = P[p * 3] - x, q = P[p * 3 + 1] - y, c = P[p * 3 + 2] - z; return a * a + q * q + c * c; }

        // ---- finding one of the points that are still to come, from where it should be
        private void ready(int known) { // the points of this list that are known already, from left to right
            long[] k = new long[known]; no = 0; for (int i = 0; i < known; i++) if (in[i]) k[no++] = (long) P[i * 3] << 32 | i; Arrays.sort(k, 0, no); ord = new int[no]; for (int i = 0; i < no; i++) ord[i] = (int) k[i]; }
        private int start(int x) { int a = 0, q = no; while (a < q) { int m = a + q >>> 1; if (P[ord[m] * 3] < x) a = m + 1; else q = m; } return a; }
        private int rank(int t, int x, int y, int z) { long D = d2(t, x, y, z); int r = 0, s = start(x); for (int g = -1; g < 2; g += 2) for (int i = g < 0 ? s - 1 : s; i >= 0 && i < no; i += g) { int p = ord[i]; long a = P[p * 3] - x; if (a * a > D) break; if (used[p] || p == t) continue; long d = d2(p, x, y, z); if (d < D || d == D && p < t) r++; } return r; }
        private int pick(int r, int x, int y, int z) {
            int[] bp = new int[r + 1]; long[] bd = new long[r + 1]; Arrays.fill(bd, Long.MAX_VALUE); Arrays.fill(bp, -1); int s = start(x), i = s - 1, j = s;
            while (i >= 0 || j < no) {
                long di = i >= 0 ? x - (long) P[ord[i] * 3] : Long.MAX_VALUE, dj = j < no ? P[ord[j] * 3] - (long) x : Long.MAX_VALUE, m = Math.min(di, dj); if (bd[r] != Long.MAX_VALUE && m * m > bd[r]) break; int p = di <= dj ? ord[i--] : ord[j++]; if (used[p]) continue; long d = d2(p, x, y, z); if (d > bd[r] || d == bd[r] && p > bp[r]) continue;
                int k = r; while (k > 0 && (bd[k - 1] > d || bd[k - 1] == d && bp[k - 1] > p)) { bd[k] = bd[k - 1]; bp[k] = bp[k - 1]; k--; } bd[k] = d; bp[k] = p;
            }
            return bp[r];
        }
        /** a point of this list that is known from a finer list, or a new one at x, y, z plus a small surprise. old: its number before (writing) */
        private int fresh(int old, int l, int x, int y, int z, int u, int v, int o, boolean seed, int size) {
            boolean kn = enc && pn[old] >= 0; int k = no == 0 ? 0 : seed ? 2 : 1; if (k > 0 && fMore.is(kn, 1, k, Math.min(l, 7), 0)) { int t = kn ? pn[old] : 0, r = nRank.go(kn ? rank(t, x, y, z) : 0, seed ? 1 : 0, Math.min(l, 7), Math.min(7, lg(last = Math.min(last, 99)))); last = r; if (!enc) t = pick(r, x, y, z); used[t] = true; return t; }
            int p = point(old); if (used.length <= p) used = Arrays.copyOf(used, p * 2 + 2); used[p] = true; P[p * 3] = x; P[p * 3 + 1] = y; P[p * 3 + 2] = z; PA[p * 3] = u; PA[p * 3 + 1] = v; PA[p * 3 + 2] = o; int s0 = 0, s1 = 0, sum = 0, a = Math.min(15, lg(avg)), e = Math.min(19, lg(size));
            if (near != null) { SP = fit(SP, np); int c = near.find(x, z), w = -1, f = (u >= 0 ? SP[u] >> 4 : 0) + (v >= 0 ? SP[v] >> 4 << 1 : 0) + (o >= 0 ? SP[o] >> 4 << 2 : 0); if (enc) for (int i = 0; i < c && w < 0; i++) if (near.x(i) == oP[old * 3] && near.y(i) == oP[old * 3 + 2]) w = i;
                if (c > 0 && fSame.is(w >= 0, 2, seed ? 8 + size : f, Math.min(c, 9), 0)) { w = nRank.go(w, 4 + (seed ? 1 : 0), Math.min(c, 7), 0); P[p * 3] = near.x(w); P[p * 3 + 2] = near.y(w); SP[p] = 16; step(p, old, u, v, o); return p; } SP[p] = 0; }
            int cc = cat; cat = seed ? 2 : 1; for (int i = 0; i < (ground == null ? 3 : 2); i++) { int j = i == 0 ? 0 : i == 1 ? hi : lo; int c0 = u >= 0 ? P[u * 3 + j] : 0, c1 = v >= 0 ? P[v * 3 + j] : c0; if (u >= 0) { int g = line == 0 ? 0 : (c0 % line == 0 ? 1 : 0) + (c1 % line == 0 ? 2 : 0), kk = (o >= 0 ? 0 : v >= 0 ? 1 : 2) * 3 + i, m = c0 == c1 ? 0 : P[p * 3 + j] == c0 ? 1 : P[p * 3 + j] == c1 ? 2 : 3, t = enc ? oP[old * 3 + j] : 0; if (fSame.is(t == c0, 0, kk * 4 + g, kk * 4 + m, eq)) { P[p * 3 + j] = c0; if (i == 0) s0 = 0; else s1 = 0; eq = eq * 2 + 1 & 7; continue; } if (c1 != c0 && fSame.is(t == c1, 1, kk * 4 + g, kk * 4 + m, eq)) { P[p * 3 + j] = c1; if (i == 0) s0 = 0; else s1 = 0; eq = eq * 2 + 1 & 7; continue; } eq = eq * 2 & 7; }
                int r = enc ? oP[old * 3 + j] - P[p * 3 + j] : 0; r = seed ? nSeed.go(r, j, Math.min(11, lg(size)), 0) : nPos.go(r, i * 20 + a, i * 20 + e, i == 0 ? Math.min(19, lg(uavg)) : i == 1 ? 20 + Math.min(9, lg(s0)) : 30 + Math.min(8, lg(s0)) * 9 + Math.min(8, lg(s1))); P[p * 3 + j] += r; sum += Math.abs(r); if (i == 0) s0 = r; else s1 = r; }
            if (ground != null) step(p, old, u, v, o);
            cat = cc; if (!seed) avg += (sum * 16 - avg) / 6; return p;
        }
        private void step(int p, int old, int u, int v, int o) { SP = fit(SP, np); if (near == null) SP[p] = 0; int t = tree(enc ? oS[old] : 0, 3, fStep, u >= 0 ? SP[u] & 7 : 8, (o >= 0 ? SP[o] & 7 : 8) * 9 + (v >= 0 ? SP[v] & 7 : 8), 0); SP[p] |= t; P[p * 3 + 1] = ground.at(P[p * 3], P[p * 3 + 2], t); }
        Spots near; int hi = 1, lo = 2, line, eq; Land ground; int[] SP = new int[64], oS; // streets: north before height, lines every few metres, and how far above the land each point is
        /** which corner of point p is meant: guess g, another known one, or a new one */
        private int seam(int old, int p, int g, int ctx, int a, int q) {
            if (g >= 0 && fSeam.is(enc && wn[old] == g, 0, ctx, WN[WL[p]] < 0 ? 0 : 1, Math.min(3, turn))) { turn = 1; return g; } if (g >= 0) turn = 2;
            for (int w = WL[p], i = 0; w >= 0; w = WN[w], i++) if (w != g && fSeam.is(enc && wn[old] == w, 1, Math.min(i, 3), g >= 0 ? 1 : 0, 0)) return w;
            return corner(p, old, a, q);
        }
        /** where the picture lies on a new corner: from the triangle next door (o) and from the shape of this one */
        private void place(int w, int old, int a, int q, int o) {
            if (!uv) return; int cc = cat; cat = 3; int x, y, k; int X = 0, Y = 0, x2 = 0, y2 = 0; boolean A = false;
            if (a < 0 || q < 0) { int g = a >= 0 ? a : q >= 0 ? q : w > 0 ? w - 1 : -1; x = g < 0 ? 0 : UV[g * 2]; y = g < 0 ? 0 : UV[g * 2 + 1]; k = 0; }
            else {
                int ax = UV[a * 2], ay = UV[a * 2 + 1], bx = UV[q * 2] - ax, by = UV[q * 2 + 1] - ay, i = WP[a] * 3, j = WP[q] * 3, c = WP[w] * 3; double vx = P[j] - P[i], vy = P[j + 1] - P[i + 1], vz = P[j + 2] - P[i + 2], cx = P[c] - P[i], cy = P[c + 1] - P[i + 1], cz = P[c + 2] - P[i + 2], m = vx * vx + vy * vy + vz * vz; if (m < 1) m = 1;
                double s = (cx * vx + cy * vy + cz * vz) / m, h = cx * cx + cy * cy + cz * cz - s * s * m; h = h <= 0 ? 0 : Math.sqrt(h / m); if (o >= 0) { int ox = UV[o * 2] - ax, oy = UV[o * 2 + 1] - ay; long cr = (long) bx * oy - (long) by * ox; if (cr != 0) flip = cr > 0 ? -1 : 1; x2 = bx - ox; y2 = by - oy; A = true; } // the new corner lies on the other side of the shared edge
                X = (int) Math.floor(ax + bx * s - by * h * flip + .5); Y = (int) Math.floor(ay + by * s + bx * h * flip + .5); if (Math.abs(X) > 200000 || Math.abs(Y) > 200000) { X = ax; Y = ay; }
                x = X; y = Y; if (A) { x2 += ax; y2 += ay; if (ea0 < ea1) { x = x2; y = y2; } else if (ea0 < ea1 * 2) { x = X + x2 >> 1; y = Y + y2 >> 1; } } k = A ? 2 : 1;
            }
            int hh = hash(a, q); if (hh >= 0) { boolean y1 = fSeam.is(enc && oUV[old * 2] == hx[hh] && oUV[old * 2 + 1] == hy[hh], 2, k * 3 + Math.min(2, hit), 0, 0); hit = y1 ? Math.min(hit + 1, 3) : 0; if (y1) { UV[w * 2] = hx[hh]; UV[w * 2 + 1] = hy[hh]; cat = cc; return; } }
            int e = Math.min(13, lg(uvAvg)), r, s0; Num N = k == 0 ? nUv0 : nUv; r = enc ? oUV[old * 2] - x : 0; s0 = r = k == 0 ? N.go(r, 0, 0, 0) : N.go(r, e, k, 0); UV[w * 2] = x + r; r = enc ? oUV[old * 2 + 1] - y : 0; r = k == 0 ? N.go(r, 1, 1, 1) : N.go(r, 20 + e, 20 + k, 20 + Math.min(15, lg(s0))); UV[w * 2 + 1] = y + r; hx[hs_] = UV[w * 2]; hy[hs_] = UV[w * 2 + 1]; hk[hs_] = hq;
            cat = cc; if (k > 0) uvAvg += ((Math.abs(s0) + Math.abs(r)) * 16 - uvAvg) / 6; if (A) { ea0 += (Math.min(9999, Math.abs(UV[w * 2] - x2) + Math.abs(UV[w * 2 + 1] - y2)) * 8 - ea0) / 8; ea1 += (Math.min(9999, Math.abs(UV[w * 2] - X) + Math.abs(UV[w * 2 + 1] - Y)) * 8 - ea1) / 8; }
        }
        private int flip = 1, uvAvg = 64, hit, hs_, sx, sy; private long hq;
        /** the same picture place was often seen before between the same two neighbours: leaves, windows, spokes */
        private int hash(int a, int q) { if (a < 0) { a = q; q = -1; } long k = a < 0 ? (long) sx << 32 ^ sy ^ 0x5555555555L : ((UV[a * 2] * 73856093L ^ UV[a * 2 + 1] * 19349663L) * 0x9E3779B97F4A7C15L) + (q < 0 ? 77 : UV[q * 2] * 83492791L ^ UV[q * 2 + 1] * 49979687L); k *= 0xBF58476D1CE4E5B9L; k ^= k >>> 29; hq = k | 1; hs_ = (int) (k >>> 40) & 0xffff; return hk[hs_] == hq ? hs_ : -1; }

        private int[] hs, hl, tn; private boolean[] seen; private int scan; // writing: which triangles start at a point
        private int mate(int v, int u) { for (int i = hs[v]; i < hs[v + 1]; i++) { int h = hl[i], t = h / 3; if (!seen[t] && oW[oT[t * 3 + (h + 1) % 3]] == u) return h; } return -1; }
        private int[] oT;

        private void walk(int l) {
            cat = l == 0 ? 0 : 4; int known = np; tri = new int[96]; nt = 0; no = 0; used = new boolean[Math.max(16, known)]; in = new boolean[known]; head = tail = 0; last = 0; Arrays.fill(val, 0); int T = 0;
            if (enc) { oT = oL[l]; T = oT.length / 3; seen = new boolean[T]; int q = oP.length / 3; hs = new int[q + 2]; for (int i : oT) hs[oW[i] + 2]++; for (int i = 0; i < q; i++) hs[i + 2] += hs[i + 1]; hl = new int[T * 3]; for (int i = 0; i < T * 3; i++) hl[hs[oW[oT[i]] + 1]++] = i; scan = 0;
                for (int t = 0; t < T; t++) if (oW[oT[t * 3]] == oW[oT[t * 3 + 1]] || oW[oT[t * 3 + 1]] == oW[oT[t * 3 + 2]] || oW[oT[t * 3]] == oW[oT[t * 3 + 2]]) seen[t] = true; } // triangles without an area are left out
            if (known > 0) { boolean[] on = null; if (enc) { on = new boolean[known]; for (int t = 0; t < T; t++) if (!seen[t]) for (int j = 0; j < 3; j++) { int p = pn[oW[oT[t * 3 + j]]]; if (p >= 0) on[p] = true; } } int run = 32;
                for (int i = 0; i < known; i++) { int f = 0, g = 0; for (int j = 0; j < 3; j++) { int p = PA[i * 3 + j]; if (p >= 0) { g++; if (in[p]) f++; } } in[i] = fIn.is(enc && on[i], 0, Math.min(7, LV[i] >> Math.max(0, l - 2) & 3 | (l > 1 ? 4 : 0)) * 4 + f, f * 16 + Math.min(15, val[i]), run >> 3); run += in[i] ? (255 - run) / 12 : -run / 12; }
                ready(known); }
            int sp = 0;
            for (;;) { // every connected piece
                while (sp < known && (!in[sp] || used[sp])) sp++; int t = -1, h = 0; boolean imp = sp < known;
                if (enc) { if (imp) { for (int i = hs[po[sp]]; i < hs[po[sp] + 1]; i++) if (!seen[hl[i] / 3]) { t = hl[i] / 3; h = hl[i] % 3; break; } } else { while (scan < T && seen[scan]) scan++; if (scan < T) t = scan; } }
                if (!imp && !fMore.is(t >= 0, 0, 0, l > 0 ? 1 : 0, 0)) break; if (enc) seen[t] = true; int[] c = new int[3], w = new int[3];
                for (int j = 0; j < 3; j++) {
                    int old = enc ? oT[t * 3 + (h + j) % 3] : 0, op = enc ? oW[old] : 0, p; boolean was = false; int q = j * 3; if (j == 0 && imp) { p = sp; used[p] = true; was = true; }
                    else if (np > 0 && fMore.is(enc && pn[op] >= 0 && used[pn[op]], 2, j, 0, l > 0 ? 1 : 0)) { p = raw(enc ? pn[op] : 0, 32 - Integer.numberOfLeadingZeros(np)); was = true; }
                    else { int x = j == 0 ? sd[0] : P[c[0] * 3] + sd[q] - sd[0], y = j == 0 ? sd[1] : P[c[0] * 3 + 1] + sd[q + 1] - sd[1], z = j == 0 ? sd[2] : P[c[0] * 3 + 2] + sd[q + 2] - sd[2], m = np; p = fresh(op, l, x, y, z, j > 0 ? c[0] : -1, j > 1 ? c[1] : -1, -1, true, j); was = p < m; }
                    c[j] = p; int m = nw, a = j > 0 ? w[0] : -1, k = j > 1 ? w[1] : -1; w[j] = was ? seam(old, p, -1, 0, a, k) : corner(p, old, a, k); if (nw > m) place(w[j], old, a, k, -1);
                }
                for (int j = 0; j < 9; j++) sd[j] = P[c[j / 3] * 3 + j % 3]; if (uv) { sx = UV[w[0] * 2]; sy = UV[w[0] * 2 + 1]; } add(w[0], w[1], w[2]); int e0 = edge(c[0], c[1], w[0], w[1], w[2]), e1 = edge(c[1], c[2], w[1], w[2], w[0]), e2 = edge(c[2], c[0], w[2], w[0], w[1]); link(e0, e1); link(e1, e2); link(e2, e0);
                while (head < tail) gate(l);
            }
            L[l] = Arrays.copyOf(tri, nt * 3); for (int w : L[l]) LV[WP[w]] |= 1 << l;
        }

        private void gate(int l) {
            int e = head++; if (es[e] != 1) return; int u = eu[e], v = ev[e], ow = eo[e], o = WP[ow], pv = ep[e], nx = en[e], lf = eu[pv], rg = ev[nx]; boolean lo_ = es[pv] == 1 && pv != e, ro = es[nx] == 1 && nx != e; int h = -1, old = 0, s = 0;
            int x = P[u * 3] + P[v * 3] - P[o * 3], y = P[u * 3 + 1] + P[v * 3 + 1] - P[o * 3 + 1], z = P[u * 3 + 2] + P[v * 3 + 2] - P[o * 3 + 2];
            if (enc) { h = mate(po[v], po[u]); if (h >= 0) { int t = h / 3; seen[t] = true; old = oT[t * 3 + (h + 2) % 3]; int c = pn[oW[old]]; s = c < 0 || !used[c] ? 1 : c == lf ? 2 : c == rg ? 3 : 4; } }
            long m = d2(u, P[v * 3], P[v * 3 + 1], P[v * 3 + 2]) + 1; int rl = lo_ ? Math.min(6, lg(d2(lf, x, y, z) * 8 / m)) : 7, rr = ro ? Math.min(6, lg(d2(rg, x, y, z) * 8 / m)) : 7, al = lo_ ? angle(u, lf, v) : 0, ar = ro ? angle(v, rg, u) : 0, A = rl * 8 + rr, B = (al * 4 + ar) * 5 + sym, C = Math.min(7, val[u]) * 8 + Math.min(7, val[v]);
            int S = fSym.is(s == 1, 0, A, B, C) ? 1 : fSym.is(s == 2, 1, A, B, C) ? 2 : fSym.is(s == 3, 2, A, B, C) ? 3 : fSym.is(s == 0, 3, A, B, C) ? 0 : 4; sym = S; if (S == 0) { es[e] = 2; return; }
            int t = h / 3, ov = enc ? oT[t * 3 + h % 3] : 0, ou = enc ? oT[t * 3 + (h + 1) % 3] : 0, c, k = nw; int wv = seam(ov, v, eb[e], 1, -1, -1), wu; if (nw > k) place(wv, ov, eb[e], -1, -1); k = nw; wu = seam(ou, u, ea[e], wv == eb[e] ? 2 : 3, -1, -1); if (nw > k) place(wu, ou, wv == eb[e] ? ea[e] : wv, -1, -1); boolean same = wv == eb[e] && wu == ea[e];
            int wc, f = -1; if (S == 1) { int q = np; c = fresh(enc ? oW[old] : 0, l, x, y, z, u, v, o, false, (int) Math.min(1 << 19, Math.abs(P[u * 3] - P[v * 3]) + Math.abs(P[u * 3 + 1] - P[v * 3 + 1]) + Math.abs(P[u * 3 + 2] - P[v * 3 + 2]))); k = nw; if (c < q) wc = known(old, c, wu, wv); else wc = corner(c, old, wu, wv); if (nw > k) place(wc, old, wu, wv, same ? ow : -1); }
            else { if (S == 2) c = lf; else if (S == 3) c = rg; else { // a point further away on the open edge
                    int r = 0; long D = 0; int ct = enc ? pn[oW[old]] : 0; long best = -1; if (enc) { D = d2(ct, x, y, z); int g = -1; for (int i = head; i < tail; i++) if (es[i] == 1 && ev[i] == ct) { g = i; break; } if (g < 0) r = -1; else for (int i = head; i < tail; i++) { if (es[i] != 1 || ev[i] == ct) continue; long d = d2(ev[i], x, y, z); if (d < D || d == D && ev[i] < ct) r++; } }
                    if (fMore.is(r >= 0, 3, 0, 0, 0)) { r = nRank.go(r, 2, 0, 0); if (enc) c = ct; else c = front(r, x, y, z); for (int i = head; i < tail; i++) if (es[i] == 1 && ev[i] == c) { f = i; break; } } else c = raw(ct, 32 - Integer.numberOfLeadingZeros(np)); }
                int g = S == 2 ? ea[pv] : S == 3 ? eb[nx] : f >= 0 ? eb[f] : WL[c]; k = nw; wc = seam(old, c, g, same ? 4 : 5, wu, wv); if (nw > k) place(wc, old, wu, wv, same ? ow : -1); }
            add(wv, wu, wc); es[e] = 2; boolean L_ = c == lf && lo_, R_ = c == rg && ro;
            if (L_ && R_ && pv != nx) { es[pv] = es[nx] = 2; link(ep[pv], en[nx]); return; } if (L_) { es[pv] = 2; int q = edge(c, v, wc, wv, wu); link(ep[pv] == e ? q : ep[pv], q); link(q, nx == pv ? q : nx); return; } if (R_) { es[nx] = 2; int q = edge(u, c, wu, wc, wv); link(pv == nx ? q : pv, q); link(q, en[nx] == e ? q : en[nx]); return; }
            int q1 = edge(u, c, wu, wc, wv), q2 = edge(c, v, wc, wv, wu); link(pv == e ? q2 : pv, q1); link(q2, nx == e ? q1 : nx); if (f >= 0) { int g = en[f]; link(q1, g); link(f, q2); } else link(q1, q2);
        }
        private int sym;
        private int known(int old, int p, int a, int q) { // a point that a finer list knows: usually the corner whose picture place is nearest
            int w = WL[p]; if (WN[w] < 0) return seam(old, p, w, 6, a, q); if (!uv) return seam(old, p, w, 7, a, q); long d = Long.MAX_VALUE; int g = w; for (; w >= 0; w = WN[w]) { long i = UV[w * 2] - UV[a * 2], j = UV[w * 2 + 1] - UV[a * 2 + 1], k = i * i + j * j; if (k < d) { d = k; g = w; } } return seam(old, p, g, 7, a, q); }
        private int front(int r, int x, int y, int z) { int[] id = new int[r + 1]; long[] bd = new long[r + 1]; Arrays.fill(bd, Long.MAX_VALUE); Arrays.fill(id, -1); for (int i = head; i < tail; i++) { if (es[i] != 1) continue; int p = ev[i]; long d = d2(p, x, y, z); if (d > bd[r] || d == bd[r] && p >= id[r]) continue; int k = r; while (k > 0 && (bd[k - 1] > d || bd[k - 1] == d && id[k - 1] > p)) { bd[k] = bd[k - 1]; id[k] = id[k - 1]; k--; } bd[k] = d; id[k] = p; } return id[r]; }
        /** how sharp the corner at a is, seen to p and q: 3 under 60 degrees, 2 under 90, 1 under 120 */
        private int angle(int a, int p, int q) { long x = P[p * 3] - P[a * 3], y = P[p * 3 + 1] - P[a * 3 + 1], z = P[p * 3 + 2] - P[a * 3 + 2], i = P[q * 3] - P[a * 3], j = P[q * 3 + 1] - P[a * 3 + 1], k = P[q * 3 + 2] - P[a * 3 + 2]; double d = x * i + y * j + z * k, m = (double) (x * x + y * y + z * z) * (i * i + j * j + k * k), c = d * d * 4; return d > 0 ? c > m ? 3 : 2 : c < m ? 1 : 0; }
    }
    /** all points of one body that are known already, clothes included. what moves one of them moves its neighbours almost the same way */
    final class Cloud {
        static final int C = 250, K = 8; final int m; int n; int[] X = new int[3072], key = new int[1024], nxt = new int[1024], S = new int[4096], Q = new int[4096]; float[][] D; final int[] hs = new int[1 << 15];
        final int[] id = new int[K]; final long[] ds = new long[K]; final double[] w = new double[K]; int k;
        Cloud(int traits) { m = traits; D = new float[m][]; Arrays.fill(hs, -1); }
        private int cell(int a, int q, int c) { return (a + 512) * 1048576 + (q + 512) * 1024 + c + 512; }
        private int slot(int c) { c *= 0x9E3779B1; return c >>> 17; }
        private void look(int x, int y, int z, int r) {
            int a = Math.floorDiv(x, C), q = Math.floorDiv(y, C), c = Math.floorDiv(z, C); k = 0;
            for (int i = a - r; i <= a + r; i++) for (int j = q - r; j <= q + r; j++) for (int l = c - r; l <= c + r; l++) { int g = cell(i, j, l);
                for (int p = hs[slot(g)]; p >= 0; p = nxt[p]) { if (key[p] != g) continue; long u = X[p * 3] - x, v = X[p * 3 + 1] - y, t = X[p * 3 + 2] - z, d = u * u + v * v + t * t; if (k == K && d >= ds[K - 1]) continue; int h = k < K ? k++ : K - 1; while (h > 0 && ds[h - 1] > d) { ds[h] = ds[h - 1]; id[h] = id[h - 1]; h--; } ds[h] = d; id[h] = p; } }
        }
        /** the nearest points and how much each of them counts: a smooth surface laid through them */
        void near(int x, int y, int z) {
            for (int r = 1; r < 9; r = r < 3 ? r + 1 : r * 2) { look(x, y, z, r); if (k >= 5 || n < 5 && k == n || r >= 3 && k > 0) break; } if (k == 0) return; double s = 0, sd = 0; double h = ds[0] + 400.0; double[] M = new double[20];
            double[] t = new double[k]; for (int i = 0; i < k; i++) { double g = 1 / (ds[i] + h); g *= g; t[i] = g; s += g; } for (int i = 0; i < k; i++) { t[i] /= s; sd += t[i] * ds[i]; }
            for (int i = 0; i < k; i++) { int p = id[i] * 3; double g = t[i], a = X[p] - x, q = X[p + 1] - y, c = X[p + 2] - z; M[0] += g; M[1] += g * a; M[2] += g * q; M[3] += g * c; M[6] += g * a * a; M[7] += g * a * q; M[8] += g * a * c; M[12] += g * q * q; M[13] += g * q * c; M[18] += g * c * c; }
            double l = sd * .06 + 1; M[6] += l; M[12] += l; M[18] += l; M[5] = M[1]; M[10] = M[2]; M[11] = M[7]; M[15] = M[3]; M[16] = M[8]; M[17] = M[13]; M[4] = 1;
            for (int i = 0; i < 4; i++) { double v = M[i * 5 + i]; for (int j = i; j < 5; j++) M[i * 5 + j] /= v; for (int r = 0; r < 4; r++) if (r != i) { double f = M[r * 5 + i]; for (int j = i; j < 5; j++) M[r * 5 + j] -= f * M[i * 5 + j]; } }
            for (int i = 0; i < k; i++) { int p = id[i] * 3; w[i] = t[i] * (M[4] + M[9] * (X[p] - x) + M[14] * (X[p + 1] - y) + M[19] * (X[p + 2] - z)); }
        }
        double guess(float[] d, int j) { double s = 0; if (d != null) for (int i = 0; i < k; i++) s += w[i] * d[id[i] * 3 + j]; return s; }
        /** how much the neighbours differ */
        double spread(float[] d, int j) { if (d == null || k == 0) return 0; float a = d[id[0] * 3 + j], q = a; for (int i = 1; i < k; i++) { float v = d[id[i] * 3 + j]; if (v < a) a = v; if (v > q) q = v; } return q - a; }
        boolean room(int x, int y, int z) { return k == 0 || ds[0] > 1600; }
        int add(int x, int y, int z) { if (n * 3 + 3 > X.length) { int c = n * 2; X = Arrays.copyOf(X, c * 3); key = Arrays.copyOf(key, c); nxt = Arrays.copyOf(nxt, c); S = Arrays.copyOf(S, c * 4); Q = Arrays.copyOf(Q, c * 4); for (int i = 0; i < m; i++) if (D[i] != null) D[i] = Arrays.copyOf(D[i], c * 3); } X[n * 3] = x; X[n * 3 + 1] = y; X[n * 3 + 2] = z; int g = cell(Math.floorDiv(x, C), Math.floorDiv(y, C), Math.floorDiv(z, C)), h = slot(g); key[n] = g; nxt[n] = hs[h]; hs[h] = n; return n++; }
        float[] row(int i) { return D[i] == null ? D[i] = new float[X.length] : D[i]; }
    }
    private Flag fBone, fZero, fMask, fKind; private Num nBone, nTrait, nByte, nGrip; private final int[] act = new int[256];
    void bodies() { shapes(); fBone = new Flag(3, 96, 40, 40); fZero = new Flag(1, 9, 64, 24); fMask = new Flag(1, 48, 72, 96); fKind = new Flag(3, 64, 4, 4); nBone = new Num(40, 30, 30); nTrait = new Num(48, 96, 48); nByte = new Num(64, 64, 64); nGrip = new Num(12, 24, 12); Arrays.fill(act, 16); }

    /** which bones hold a point, and how strongly. S, Q: four of each */
    private final double[] sc = new double[64]; private final int[] bs = new int[64];
    void bones(Cloud c, int[] S, int[] Q, int o, int tol) {
        int nb = 0; for (int i = 0; i < c.k; i++) for (int j = 0; j < 4; j++) { int q = c.Q[c.id[i] * 4 + j]; if (q == 0) continue; int g = c.S[c.id[i] * 4 + j], h = 0; while (h < nb && bs[h] != g) h++; if (h == nb) { bs[nb++] = g; sc[h] = 0; } sc[h] += c.w[i] * q; }
        for (int i = 1; i < nb; i++) for (int j = i; j > 0 && (sc[j] > sc[j - 1] || sc[j] == sc[j - 1] && bs[j] < bs[j - 1]); j--) { double t = sc[j]; sc[j] = sc[j - 1]; sc[j - 1] = t; int g = bs[j]; bs[j] = bs[j - 1]; bs[j - 1] = g; }
        int[] ub = new int[8], uw = new int[8]; double[] up = new double[8]; int m = 0; double sum = 0; int[] tb = null, tw = null; if (enc) { tb = new int[]{S[o], S[o + 1], S[o + 2], S[o + 3]}; tw = new int[]{Q[o], Q[o + 1], Q[o + 2], Q[o + 3]}; }
        for (int i = 0; i < nb && m < 4; i++) { int h = -1; if (enc) for (int j = 0; j < 4; j++) if (tb[j] == bs[i] && tw[j] > 0) h = j; int l = sc[i] <= 0 ? 0 : 1 + Math.min(7, lg((int) sc[i])); if (fBone.is(h >= 0, 0, l * 4 + m, Math.min(i, 9) * 4 + m, Math.min(nb, 9) * 4 + m)) { ub[m] = bs[i]; up[m] = Math.max(0, sc[i]); if (enc) { uw[m] = tw[h]; tw[h] = 0; } sum += up[m]; m++; } }
        while (m < 4) { int h = -1; if (enc) for (int j = 0; j < 4; j++) if (tw[j] > 0) h = j; if (!fBone.is(h >= 0, 1, m, Math.min(nb, 9), 0)) { if (m == 0) { ub[0] = 0; uw[0] = 255; m = 1; } break; } ub[m] = raw(enc ? tb[h] : 0, 6); up[m] = 8; sum += 8; if (enc) { uw[m] = tw[h]; tw[h] = 0; } m++; }
        int left = 255, st = tol * 2 + 1; if (sum <= 0) sum = 1; for (int j = 0; j < m; j++) { if (j == m - 1) { uw[j] = left; break; } int p = (int) Math.floor(up[j] * 255 / sum + .5), l = Math.min(4, lg(256 - Math.min(255, p)) >> 1), r = enc ? div(uw[j] - p, st) : 0; r = nBone.go(r, j * 10 + Math.min(9, lg(p)), m * 5 + l, Math.min(7, c.k == 0 ? 7 : lg(c.ds[0]) >> 2) * 3 + j); uw[j] = Math.max(0, Math.min(left, p + r * st)); left -= uw[j]; }
        for (int i = 1; i < m; i++) for (int j = i; j > 0 && uw[j] > uw[j - 1]; j--) { int t = uw[j]; uw[j] = uw[j - 1]; uw[j - 1] = t; t = ub[j]; ub[j] = ub[j - 1]; ub[j - 1] = t; }
        for (int j = 0; j < 4; j++) { boolean y = j < m && uw[j] > 0; S[o + j] = y ? ub[j] : 0; Q[o + j] = y ? uw[j] : 0; }
    }
    int askKind(int v, int k) { if (fKind.is(v == 0, 0, k, 0, 0)) return 0; return fKind.is(v == 1, 1, k, 0, 0) ? 1 : 2; }
    boolean zero(boolean y, int near, int k, int c) { return fZero.is(y, 0, near, k, c); }
    /** the surprise in how a trait moves a point: h which direction, w how much the neighbours differ, r0 surprises so far in this point */
    int trait(int r, int h, int k, int w, int r0, int dc) { int a = act[k]; r = nTrait.go(r, h * 16 + Math.min(15, lg(a)), (h * 4 + r0) * 8 + w, dc * 4 + r0); act[k] += (Math.abs(r) * 32 - a) / 16; return r; }
    int near(int r) { return nRank.go(r, 3, 0, 0); }
    /** the order in which points are described: the few of the coarse lists first, the others lie between them */
    static int[] order(Shape s) { int[] o = new int[s.np]; int n = 0, k = s.L.length; for (int l = k - 1; l >= 0; l--) for (int i = 0; i < s.np; i++) if (31 - Integer.numberOfLeadingZeros(s.LV[i] | 1) == l) o[n++] = i; return o; }
    /** yes or no for every point of a shape (which skin a piece of clothing hides, ...). kind: what it is about, was: a similar list */
    boolean[] mask(Shape s, boolean[] v, int kind, boolean[] was, boolean[] also) {
        boolean[] o = new boolean[s.np]; int a = 0, q = 0; for (int i = 0; i < s.np; i++) { int g = 0, f = 0, k = 0; for (int j = 0; j < 3; j++) { int p = s.PA[i * 3 + j]; if (p >= 0) { k++; if (o[p]) { f++; g |= 1 << j; } } else g |= a << j; } o[i] = fMask.is(enc && v[i], 0, kind * 8 + g, (kind * 2 + (was != null && was[i] ? 1 : 0)) * 4 + a * 2 + q, (kind * 2 + (also != null && also[i] ? 1 : 0)) * 8 + f * 2 + (was != null && was[i] ? 1 : 0)); q = a; a = o[i] ? 1 : 0; } return o; }
    /** small numbers for every point, about the mean of the points it was built from */
    int[] bytes(Shape s, int[] v, int dim, int tol, int kind, boolean[] only) {
        int[] o = new int[s.np * dim]; int st = tol * 2 + 1, e = 32; for (int i = 0; i < s.np; i++) { if (only != null && !only[i]) continue; int r0 = 0; for (int d = 0; d < dim; d++) { int t = 0, k = 0; for (int j = 0; j < 3; j++) { int p = s.PA[i * 3 + j]; if (p >= 0 && (only == null || only[p])) { int c = j < 2 ? 2 : 1; t += o[p * dim + d] * c; k += c; } } if (k == 0 && i > 0) { t = o[(i - 1) * dim + d]; k = 1; } int p = k == 0 ? 0 : Math.floorDiv(t * 2 + k, k * 2), r = enc ? div(v[i * dim + d] - p, st) : 0; r = nByte.go(r, kind * 16 + Math.min(12, lg(e)), kind * 16 + d * 4 + Math.min(3, lg(r0)), kind * 16 + Math.min(k, 5)); o[i * dim + d] = p + r * st; r0 = r; e += (Math.abs(r) * 16 - e) / 6; } } return o; }

    /** the bare land, for streets that lie on it */
    /** places that are known from other streets nearby: the edge of a road is also the edge of its sidewalk */
    static final class Spots {
        static final int C = 75, M = 70; int[] X = new int[256], Y = new int[256], nxt = new int[256]; final int[] hs = new int[M * M]; int n; private int[] id = new int[64]; private long[] ds = new long[64];
        Spots() { Arrays.fill(hs, -1); }
        private static int cell(int a) { return Math.max(0, Math.min(M - 1, Math.floorDiv(a, C) + 1)); }
        void add(int x, int y) { int c = cell(y) * M + cell(x); for (int i = hs[c]; i >= 0; i = nxt[i]) if (X[i] == x && Y[i] == y) return; if (n == X.length) { X = Arrays.copyOf(X, n * 2); Y = Arrays.copyOf(Y, n * 2); nxt = Arrays.copyOf(nxt, n * 2); } X[n] = x; Y[n] = y; nxt[n] = hs[c]; hs[c] = n++; }
        int x(int i) { return X[id[i]]; } int y(int i) { return Y[id[i]]; }
        /** all of them within three metres (steps of 4 cm), the nearest one first */
        int find(int x, int y) { int k = 0; for (int j = cell(y - C); j <= cell(y + C); j++) for (int i = cell(x - C); i <= cell(x + C); i++) for (int p = hs[j * M + i]; p >= 0; p = nxt[p]) { long a = X[p] - x, b = Y[p] - y, d = a * a + b * b; if (d > (long) C * C) continue; if (k == id.length) { id = Arrays.copyOf(id, k * 2); ds = Arrays.copyOf(ds, k * 2); } int q = k++; while (q > 0 && (ds[q - 1] > d || ds[q - 1] == d && id[q - 1] > p)) { ds[q] = ds[q - 1]; id[q] = id[q - 1]; q--; } ds[q] = d; id[q] = p; } return k; }
    }
    static abstract class Land { abstract int at(int x, int north, int step); }
}
