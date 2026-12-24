package world.t10.game;

import java.util.Arrays;

/** Reads text that was packed with LZMA (the well known open method). Used for the code and the lists, because it is very quick. */
final class Lzma {
    private final byte[] in; private int at, range = -1, code; private final byte[] out; private int n; private final int lc;
    private Lzma(byte[] b, int o, int size, int lc) { in = b; at = o + 1; this.lc = lc; for (int i = 0; i < 4; i++) code = code << 8 | next(); out = new byte[size]; }
    private int next() { return at < in.length ? in[at++] & 255 : 0; }
    private int bit(short[] p, int i) {
        int v = p[i], b = (range >>> 11) * v, r; if (code + Integer.MIN_VALUE < b + Integer.MIN_VALUE) { range = b; p[i] = (short) (v + (2048 - v >> 5)); r = 0; } else { range -= b; code -= b; p[i] = (short) (v - (v >> 5)); r = 1; }
        if ((range & 0xff000000) == 0) { range <<= 8; code = code << 8 | next(); } return r;
    }
    private int tree(short[] p, int o, int bits) { int m = 1; for (int i = 0; i < bits; i++) m = m << 1 | bit(p, o + m); return m - (1 << bits); }
    private int back(short[] p, int o, int bits) { int m = 1, v = 0; for (int i = 0; i < bits; i++) { int b = bit(p, o + m); m = m << 1 | b; v |= b << i; } return v; }
    private int direct(int bits) { int v = 0; while (bits-- > 0) { range >>>= 1; int t = code - range >>> 31; code -= range & t - 1; v = v << 1 | 1 - t; if ((range & 0xff000000) == 0) { range <<= 8; code = code << 8 | next(); } } return v; }
    private static short[] half(int n) { short[] p = new short[n]; Arrays.fill(p, (short) 1024); return p; }
    /** choice, choice2, 8 short, 8 middle, 256 long */
    private int length(short[] p) { return bit(p, 0) == 0 ? tree(p, 2, 3) : bit(p, 1) == 0 ? 8 + tree(p, 10, 3) : 16 + tree(p, 18, 8); }

    /** always packed with pb = 0 and lp = 0 */
    static byte[] read(byte[] b, int o, int size, int lc) { Lzma z = new Lzma(b, o, size, lc); z.run(); return z.out; }
    private void run() {
        short[] lit = half(768 << lc), ma = half(12), rep = half(12), r0 = half(12), r1 = half(12), r2 = half(12), rl = half(12), ln = half(274), rn = half(274), slot = half(256), sp = half(128), al = half(16); int s = 0, a = 0, d1 = 0, d2 = 0, d3 = 0;
        while (n < out.length) {
            if (bit(ma, s) == 0) { int c = n > 0 ? out[n - 1] & 255 : 0, o = 768 * (c >> 8 - lc), m = 1; if (s >= 7) { int w = out[n - a - 1] & 255; do { int b = w >> 7 & 1, v = bit(lit, o + (1 + b << 8) + m); w <<= 1; m = m << 1 | v; if (b != v) break; } while (m < 256); } while (m < 256) m = m << 1 | bit(lit, o + m); out[n++] = (byte) m; s = s < 4 ? 0 : s < 10 ? s - 3 : s - 6; continue; }
            int l; if (bit(rep, s) == 0) { d3 = d2; d2 = d1; d1 = a; l = length(ln); s = s < 7 ? 7 : 10; int k = tree(slot, Math.min(l, 3) * 64, 6); a = k; if (k > 3) { int e = (k >> 1) - 1; a = (2 | k & 1) << e; a += k < 14 ? back(sp, a - k, e) : (direct(e - 4) << 4) + back(al, 0, 4); } if (a == -1) return; }
            else { if (bit(r0, s) == 0) { if (bit(rl, s) == 0) { s = s < 7 ? 9 : 11; out[n] = out[n - a - 1]; n++; continue; } } else { int d; if (bit(r1, s) == 0) d = d1; else { if (bit(r2, s) == 0) d = d2; else { d = d3; d3 = d2; } d2 = d1; } d1 = a; a = d; } l = length(rn); s = s < 7 ? 8 : 11; }
            for (l += 2; l > 0 && n < out.length; l--, n++) out[n] = out[n - a - 1];
        }
    }
}
