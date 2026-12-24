package world.t10.game;

import java.util.Arrays;
import java.util.HashMap;
import java.util.zip.Adler32;
import java.util.zip.CRC32;

/** What is inside the small package and in which order. Each step writes the package (on the computer that builds the app) or reads it (on the phone). */
class Unpack extends Codec {
    /** the original numbers, only there while the package is being made */
    static class In extends HashMap<String, int[]> { int n(String k) { int[] a = get(k); return a == null ? 0 : a[0]; } }
    In in; Out f;
    Unpack(In in) { super(); this.in = in; }
    Unpack(byte[] b, int at) { super(b, at); }
    private int ask(String k, int bits) { return raw(enc ? in.n(k) : 0, bits); }
    private String[] words(String k, int n) { String[] o = new String[n]; for (int i = 0; i < n; i++) { int l = raw(enc ? in.get(k + i).length : 0, 5); char[] c = new char[l]; for (int j = 0; j < l; j++) c[j] = (char) raw(enc ? in.get(k + i)[j] : 0, 7); o[i] = new String(c); } return o; }
    private int[] a(String k) { return enc ? in.get(k) : null; }
    private Shape shape(String q, int lists, int tol, int utol, boolean uv) { Shape s = new Shape(); if (enc) { s.oP = a(q + "p"); s.oW = a(q + "w"); s.oUV = a(q + "uvs"); s.oL = new int[lists][]; for (int i = 0; i < lists; i++) s.oL[i] = a(q + "l" + i); } s.go(lists, tol * 2 + 1, utol * 2 + 1, uv); return s; }
    /** values that belong to points or corners, in the new order */
    private int[] sorted(int[] v, int[] old, int n, int dim) { if (!enc) return null; int[] o = new int[n * dim]; for (int i = 0; i < n; i++) for (int j = 0; j < dim; j++) o[i * dim + j] = v[old[i] * dim + j]; return o; }
    private void list(int[] l, boolean big) { say(base0 + f.even()); j(","); say(l.length); f.room(l.length * 4); for (int i : l) if (big) f.u32(i); else f.u16(i); }

    // ------------------------------------------------------------------------------------------------ people
    /** every body, piece of clothing and hairstyle, how each trait changes it, and which bones move it */
    void people() {
        bodies(); int parts = ask("parts", 8), nm = ask("traits", 6); base0 = ask("base", 24); String[] trait = words("tn", nm), tables = new String[parts]; Cloud[] cl = {new Cloud(nm), new Cloud(nm)}; Shape[] skins = new Shape[2]; boolean[][][] was = new boolean[2][3][];
        for (int i = 0; i < parts; i++) {
            String q = i + "."; int fl = ask(q + "flags", 12), sex = fl & 1, lists = 3 + (fl >> 1 & 1); Shape s = shape(q, lists, ask(q + "tp", 4), ask(q + "tu", 6), true); int np = s.np; Cloud c = cl[sex]; boolean body = (fl & 4) != 0; if (body) skins[sex] = s; Shape sk = skins[sex];
            // the lining of a skirt comes after the skirt itself
            int[] to = new int[np], from = new int[np]; for (int j = 0; j < np; j++) to[j] = from[j] = j; int lin = np; if ((fl & 512) != 0) { boolean[] v = null; if (enc) { v = new boolean[np]; for (int j = 0; j < np; j++) v[j] = s.po[j] >= in.n(q + "lin"); } v = mask(s, v, 5, null, null); int k = 0; for (int j = 0; j < np; j++) if (!v[j]) { to[j] = k; from[k++] = j; } lin = k; for (int j = 0; j < np; j++) if (v[j]) { to[j] = k; from[k++] = j; } }
            int[] kind = new int[nm], st = new int[nm]; double[] sc = new double[nm]; int tt = ask(q + "tt", 7), tb = ask(q + "tb", 3); int[][] T = new int[nm][], M = new int[nm][];
            for (int k = 0; k < nm; k++) { int v = enc ? in.n(q + "k" + k) : 0; v = askKind(v, k); kind[k] = v; if (v == 0) continue; int z = ask(q + "s" + k, 21); sc[k] = z * 1e-5; st[k] = Math.min(12, tt * 10000 / Math.max(z, 1)) * 2 + 1; M[k] = new int[np * 3]; if (enc) T[k] = sorted(in.get(q + "m" + k), s.po, np, 3); }
            int[] S = enc ? sorted(in.get(q + "si"), s.po, np, 4) : new int[np * 4], Q = enc ? sorted(in.get(q + "sw"), s.po, np, 4) : new int[np * 4];
            for (int p : order(s)) {
                int x = s.P[p * 3], y = s.P[p * 3 + 1], z = s.P[p * 3 + 2]; c.near(x, y, z); cat = 5; bones(c, S, Q, p * 4, tb); cat = body ? 6 : 7; int dc = c.k == 0 ? 11 : Math.min(11, lg(c.ds[0]) >> 1);
                for (int k = 0; k < nm; k++) { if (kind[k] == 0) continue; float[] D = c.D[k]; int[] t = T[k], o = M[k]; int j = p * 3;
                    if (kind[k] == 2) { int nz = 0; if (D != null) for (int h = 0; h < c.k; h++) { int g = c.id[h] * 3; if (D[g] != 0 || D[g + 1] != 0 || D[g + 2] != 0) nz++; } int f = 0; for (int h = 0; h < 3; h++) { int g = s.PA[j + h]; if (g >= 0 && g < p && (o[g * 3] | o[g * 3 + 1] | o[g * 3 + 2]) != 0) f++; } if (zero(enc && (t[j] | t[j + 1] | t[j + 2]) == 0, nz, k, dc * 2 + (f > 1 ? 1 : 0))) continue; }
                    int r0 = 0; for (int h = 0; h < 3; h++) { int g = (int) Math.floor(c.guess(D, h) / sc[k] + .5), w = Math.min(7, lg((int) (c.spread(D, h) / sc[k] * 2 / st[k]))), r = enc ? div(t[j + h] - g, st[k]) : 0; r = trait(r, h, k, w, r0, dc); int v = g + r * st[k]; o[j + h] = v < -127 ? -127 : v > 127 ? 127 : v; r0 = Math.min(3, r0 + lg(r)); } }
                if (c.room(x, y, z)) { int g = c.add(x, y, z); for (int h = 0; h < 4; h++) { c.S[g * 4 + h] = S[p * 4 + h]; c.Q[g * 4 + h] = Q[p * 4 + h]; } for (int k = 0; k < nm; k++) if (kind[k] > 0) { float[] D = c.row(k); for (int h = 0; h < 3; h++) D[g * 3 + h] = (float) (M[k][p * 3 + h] * sc[k]); } }
            }
            cat = 8;
            // ---- into the file
            js.setLength(0); j("\"np\":"); say(np); j(",\"nv\":"); say(s.nw); j(",\"p\":"); say(base0 + f.even()); f.room(np * 6); for (int p : from) for (int j = 0; j < 3; j++) f.u16(s.P[p * 3 + j]);
            j(",\"weld\":"); say(base0 + f.even()); for (int w = 0; w < s.nw; w++) f.u16(to[s.WP[w]]); j(",\"uv\":"); say(base0 + f.even()); for (int w = 0; w < s.nw * 2; w++) f.u16(Math.max(0, Math.min(65535, s.UV[w])));
            j(",\"si\":"); say(base0 + f.even()); for (int p : from) for (int j = 0; j < 4; j++) f.u8(S[p * 4 + j]); j(",\"sw\":"); say(base0 + f.even()); for (int p : from) for (int j = 0; j < 4; j++) f.u8(Q[p * 4 + j]);
            j(",\"lod\":["); for (int l = 0; l < lists; l++) { int o = js.length(); if (l > 0) j(","); j("["); list(s.L[l], false); j("]"); if (l == 0 && lists == 3) j("," + js.substring(o)); } j("],\"m\":{"); boolean more = false;
            for (int k = 0; k < nm; k++) { if (kind[k] == 0) continue; if (more) j(","); more = true; j("\"" + trait[k] + "\":["); say(kind[k] - 1); j(","); say(Math.rint(sc[k] * 1e5) / 1e9); j(","); say(base0 + f.even()); int[] o = M[k]; if (kind[k] == 1) { for (int p : from) for (int j = 0; j < 3; j++) f.u8(o[p * 3 + j]); j("]"); continue; } int g = 0; for (int p : from) if ((o[p * 3] | o[p * 3 + 1] | o[p * 3 + 2]) != 0) { g++; for (int j = 0; j < 3; j++) f.u8(o[p * 3 + j]); } j(","); say(base0 + f.even()); for (int j = 0; j < np; j++) { int p = from[j] * 3; if ((o[p] | o[p + 1] | o[p + 2]) != 0) f.u16(j); } j(","); say(g); j("]"); } j("}");
            boolean[] hd = null; String[] mk = {"hide", "under", "cap"}; for (int k = 0; k < 3; k++) { if ((fl & (k < 2 ? 8 : 16)) == 0) continue; boolean[] v = null; if (enc) { int[] m = in.get(q + mk[k]); v = new boolean[sk.np]; for (int j = 0; j < sk.np; j++) v[j] = m[sk.po[j]] != 0; } v = mask(sk, v, k, was[sex][k], hd); was[sex][k] = v; if (k == 0) hd = v; j(",\"" + mk[k] + "\":"); bits(v); }
            if ((fl & 32) != 0) { int[] v = bytes(s, sorted(a(q + "cut"), s.po, np, 1), 1, 1, 0, null); j(",\"cut\":"); say(base0 + f.even()); for (int p : from) f.u8(Math.max(0, Math.min(255, v[p]))); }
            if ((fl & 64) != 0) { int[] v = bytes(s, sorted(a(q + "rn"), s.po, np, 3), 3, 3, 1, null); j(",\"rn\":"); say(base0 + f.even()); for (int p : from) for (int j = 0; j < 3; j++) f.u8(Math.max(-127, Math.min(127, v[p * 3 + j]))); }
            if ((fl & 128) != 0) { j(",\"src\":"); say(base0 + f.even()); for (int p : from) f.u16(borrow(sk, s, p, enc ? sk.pn[in.get(q + "src")[s.po[p]]] : 0)); }
            if ((fl & 256) != 0) { boolean[] v = null; if (enc) { int[] m = in.get(q + "grip"); v = new boolean[np]; for (int j = 0; j < np; j++) v[j] = m[s.po[j]] != 0; } v = mask(s, v, 4, null, null); int[] d = bytes(s, sorted(a(q + "gd"), s.po, np, 3), 3, 1, 2, v), e = bytes(s, sorted(a(q + "gn"), s.po, np, 3), 3, 4, 3, v); int g = 0; for (boolean y : v) if (y) g++; j(",\"grip\":["); say(g); j(","); say(base0 + f.even()); for (int j = 0; j < np; j++) if (v[j]) f.u16(j); for (int[] y : new int[][]{d, e}) { j(","); say(base0 + f.even()); for (int j = 0; j < np; j++) if (v[j]) for (int h = 0; h < 3; h++) f.u8(Math.max(-127, Math.min(127, y[j * 3 + h]))); } j("]"); }
            if ((fl & 512) != 0) { j(",\"lin\":"); say(lin); } tables[i] = js.toString();
        }
        log.setLength(0); say(f.even()); for (String t : tables) { txt(t); say(f.n); }
    }
    private int base0;
    // ------------------------------------------------------------------------------------------------ the map
    static final int HW = 801, TW = 2400, X0 = -129000, Y0 = -111000, Y1 = 129000; static final int[] STEP = {0, 15, -50, -5, 16, 2, 4, 6}; private int[] H; private Num t0, t1, t2; private Flag k0, k1, k2;
    private void txt(String t) { f.room(t.length()); for (int i = 0; i < t.length(); i++) f.b[f.n++] = (byte) t.charAt(i); }
    private void tables() { t0 = new Num(200, 24, 24); t1 = new Num(200, 24, 24); t2 = new Num(200, 24, 24); k0 = new Flag(32, 40, 40, 1); k2 = new Flag(128, 1, 129, 1); k1 = new Flag(16, 40, 40, 1); }
    private int at(int x, int y) { x = Math.max(0, Math.min(240000 - 1, x - X0)); y = Math.max(0, Math.min(240000 - 1, y - Y0)); int i = x / 300, j = y / 300, a = x - i * 300, b = y - j * 300, k = j * HW + i; return (int) Math.floorDiv((H[k] * (300L - a) + H[k + 1] * (long) a) * (300 - b) + (H[k + HW] * (300L - a) + H[k + HW + 1] * (long) a) * b + 45000, 90000L); }

    /** a smooth field of heights: first a few points far apart, then the ones between them */
    private int[] field(int w, int h, int[] v, int tol) {
        int s = 32; while ((w - 1) % s != 0 || (h - 1) % s != 0) s /= 2; int st = tol * 2 + 1; int[] o = new int[w * h], e = new int[w * h]; Num F = new Num(8 * 14, 8 * 14, 14 * 14);
        for (int y = 0; y < h; y += s) for (int x = 0; x < w; x += s) { int i = y * w + x, p = x > 0 && y > 0 ? o[i - s] + o[i - s * w] - o[i - s * w - s] : x > 0 ? o[i - s] : y > 0 ? o[i - s * w] : 0, r = F.go(enc ? div(v[i] - p, st) : 0, 7 * 14, 7 * 14, 0); o[i] = p + r * st; e[i] = Math.abs(r); }
        for (int l = 0; s > 1; s /= 2, l++) { int k = s / 2;
            for (int y = k; y < h; y += s) for (int x = k; x < w; x += s) { int i = y * w + x, a = i - k * w - k, b = i - k * w + k, c = i + k * w - k, d = i + k * w + k; int p = mid(o, a, d, (k * w + k) * 2, x - 3 * k >= 0 && y - 3 * k >= 0 && x + 3 * k < w && y + 3 * k < h) + mid(o, b, c, (k * w - k) * 2, x + 3 * k < w && y - 3 * k >= 0 && x - 3 * k >= 0 && y + 3 * k < h); point(F, o, e, v, i, Math.floorDiv(p + 16, 32), st, l, e[a] + e[b] + e[c] + e[d], Math.max(Math.abs(o[a] - o[d]), Math.abs(o[b] - o[c])) / st); }
            for (int y = 0; y < h; y += k) for (int x = (y / k & 1) == 0 ? k : 0; x < w; x += s) { int i = y * w + x, p = 0, n = 0, g = 0, q = 0; if (x >= k && x + k < w) { p += mid(o, i - k, i + k, s, x >= 3 * k && x + 3 * k < w && (y / k & 1) == 0); n++; g += e[i - k] + e[i + k]; q = Math.abs(o[i - k] - o[i + k]); } if (y >= k && y + k < h) { p += mid(o, i - k * w, i + k * w, s * w, y >= 3 * k && y + 3 * k < h && (y / k & 1) == 1); n++; g += e[i - k * w] + e[i + k * w]; q = Math.max(q, Math.abs(o[i - k * w] - o[i + k * w])); } if (n == 1) { p *= 2; g *= 2; } point(F, o, e, v, i, Math.floorDiv(p + 16, 32), st, l, g, q / st); }
        }
        return o;
    }
    private static int mid(int[] o, int a, int b, int d, boolean wide) { return wide ? (o[a] + o[b]) * 9 - o[a - d] - o[b + d] : (o[a] + o[b]) * 8; }
    private void point(Num F, int[] o, int[] e, int[] v, int i, int p, int st, int l, int g, int q) { int r = enc ? div(v[i] - p, st) : 0, a = Math.min(13, g > 8 ? 6 + lg(g) / 2 + 1 : g), b = Math.min(13, lg(q)); r = F.go(r, l * 14 + a, l * 14 + b, a * 14 + b); o[i] = p + r * st; e[i] = Math.min(999, Math.abs(r)); }

    /** the next corner of a house: it usually turns by a right angle */
    private void turn(int[] p, int[] v, int i, int n, int[] mem) {
        int x = i * 2, y = x + 1; if (i == 3 && n == 4) { int a = p[0] + p[4] - p[2], b = p[1] + p[5] - p[3]; p[x] = a + t2.go(enc ? v[x] - a : 0, 10, 0, 0); p[y] = b + t2.go(enc ? v[y] - b : 0, 11, 0, Math.min(9, lg(p[x] - a))); return; }
        int ex = p[x - 2] - p[x - 4], ey = p[y - 2] - p[y - 4], a = Math.abs(ey) >= Math.abs(ex) ? 0 : 1, pa = a == 0 ? -ey : ex, pb = a == 0 ? ex : -ey, sg = pa < 0 ? -1 : 1, o = x + a, q = y - a; int d = enc ? (v[o] - p[o - 2]) * sg : 0; d = t1.go(d, 20 + mem[0], Math.min(11, lg(ex) + lg(ey) >> 1), Math.min(n, 12)); p[o] = p[o - 2] + d * sg; mem[0] = (mem[0] * 3 + (d < 0 ? 1 : d > 0 ? 2 : 0)) % 9; int g = pa == 0 ? 0 : (int) Math.floorDiv(2L * d * sg * pb + Math.abs(pa), 2L * Math.abs(pa)) * sg; g += p[q - 2]; int r = t2.go(enc ? v[q] - g : 0, 20 + Math.min(9, mem[1]), Math.min(11, lg(d)), Math.min(n, 12)); p[q] = g + r; mem[1] = lg(r);
    }
    /** things in a row along a street: x, y and which way they look */
    private int[] rows(int[] v, int n, int wide) {
        int[] o = new int[n * wide]; int w1 = 9, w2 = 9; gone(v, n, wide); for (int i = 0; i < n; i++) { if (gone[i]) { for (int j = 0; j < wide; j++) o[i * wide + j] = i > 0 ? o[i * wide - wide + j] : 0; continue; } int k = i * wide, a = 0, ax = i > 0 ? o[k - wide] : 0, ay = i > 0 ? o[k - wide + 1] : 0, dx = i > 1 ? ax - o[k - wide * 2] : 0, dy = i > 1 ? ay - o[k - wide * 2 + 1] : 0; if (Math.abs(dx) < Math.abs(dy)) a = 1; int da = a == 0 ? dx : dy, db = a == 0 ? dy : dx; if (Math.abs(da) > 3000) da = db = 0;
            boolean far = k1.is(enc && Math.abs(v[k] - ax) + Math.abs(v[k + 1] - ay) > 1500, 0, w1 / 4, Math.min(9, w2), 0); int A = a == 0 ? ax : ay, B = a == 0 ? ay : ax; if (far) { int r = t0.go(enc ? v[k] - ax : 0, 30, 0, 0), s = t0.go(enc ? v[k + 1] - ay : 0, 31, 1, 0); o[k] = ax + r; o[k + 1] = ay + s; w1 = 9; w2 = 9; }
            else { int r = t0.go(enc ? v[k + a] - A - da : 0, 32 + Math.min(9, w1), Math.min(12, lg(da)), 2); o[k + a] = A + da + r; int g = da == 0 ? 0 : div((da + r) * db * (da < 0 ? -1 : 1), Math.abs(da)); int s = t0.go(enc ? v[k + 1 - a] - B - g : 0, 44 + Math.min(9, w2), Math.min(12, 12 + lg(r)), 3); o[k + 1 - a] = B + g + s; w1 = lg(r); w2 = lg(s); }
            if (wide > 2) { int r = i > 0 ? o[k - wide + 2] : 0; o[k + 2] = r + t0.go(enc ? v[k + 2] - r : 0, far ? 60 : 61, 20, 4); } for (int j = 3; j < wide; j++) o[k + j] = tree(enc ? v[k + j] : 0, 5, k0, j, 8 + (i > 0 ? Math.min(31, o[k - wide + j]) : 0), 0); }
        return o;
    }
    /** the ones that were taken away keep their number */
    private boolean[] gone; private void gone(int[] v, int n, int wide) { gone = new boolean[n]; int a = 0; for (int i = 0; i < n; i++) { gone[i] = k1.is(enc && v[i * wide] == 1 << 30, 15, a, 0, 0); a = a * 2 + (gone[i] ? 1 : 0) & 7; } }
    private void json(int[] o, int n, int wide) { StringBuilder b = new StringBuilder(); for (int i = 0; i < n; i++) { if (i > 0) b.append(','); if (gone[i]) { b.append('0'); continue; } b.append('['); for (int j = 0; j < wide; j++) { if (j > 0) b.append(','); b.append(o[i * wide + j]); } b.append(']'); } say(f.n); txt(b.toString()); say(f.n); }

    void map() {
        tables(); cat = 8; H = field(HW, HW, a("height"), 2); byte[] px = new byte[HW * HW * 3]; for (int i = 0; i < HW * HW; i++) { int v = Math.max(0, H[i] + 300); px[i * 3] = (byte) (v >> 8); px[i * 3 + 1] = (byte) v; } png(px, HW, HW, 3); cat = 9;
        // ---- lists: crossings, houses, trees, lamps, poles, parked cars
        int n = ask("nodes.n", 16), x = 0, y = 0, e = 9; int[] v = a("nodes"); StringBuilder b = new StringBuilder(); for (int i = 0; i < n; i++) { int r = t0.go(enc ? v[i * 2] - x : 0, 1, Math.min(15, e), 0), s = t0.go(enc ? v[i * 2 + 1] - y : 0, 2, Math.min(15, e), 6 + Math.min(15, lg(r))); x += r; y += s; e = lg(Math.abs(r) + Math.abs(s)); b.append(i == 0 ? "" : ",").append(x).append(',').append(y); } say(f.n); txt(b.toString()); say(f.n);
        cat = 10; n = ask("houses.n", 16); v = a("houses"); String[] name = words("st", ask("styles", 5)); b = new StringBuilder(); int o = 0, st = 0, h = 100, fe = 0, k = 4; int[][] B = new int[n][]; int[] mem = new int[2], hs = new int[32]; x = y = 0; Arrays.fill(hs, 100);
        for (int i = 0; i < n; i++) {
            k = 4 + t0.go(enc ? v[o + 5] - 4 : 0, 3, Math.min(20, k), 0); int[] p = new int[k * 2], w = enc ? Arrays.copyOfRange(v, o + 6, o + 6 + k * 2) : null; int r = t0.go(enc ? w[0] - x : 0, 4, 3, 0); p[0] = x + r; p[1] = y + t0.go(enc ? w[1] - y : 0, 5, 4, 6 + Math.min(15, lg(r))); if (k > 1) { r = t1.go(enc ? w[2] - p[0] : 0, 1, 0, Math.min(k, 12)); p[2] = p[0] + r; p[3] = p[1] + t1.go(enc ? w[3] - p[1] : 0, 2, 12 + Math.min(11, lg(r)), Math.min(k, 12)); mem[0] = mem[1] = 0; for (int j = 2; j < k; j++) turn(p, w, j, k, mem); } x = p[0]; y = p[1]; B[i] = p;
            int lo = 1 << 20, hi = -lo; for (int j = 0; j < k; j++) { int g = at(p[j * 2] * 10, p[j * 2 + 1] * 10); lo = Math.min(lo, g); hi = Math.max(hi, g); } lo = Math.floorDiv(lo + 5, 10); hi = Math.floorDiv(hi + 5, 10); int s = tree(enc ? v[o] : 0, 5, k0, 1, 8 + st, 0); st = s; int l = Math.min(3, k - 3 >> 2); h = hs[s] + t2.go(enc ? v[o + 1] - hs[s] : 0, 40 + s, 20, 20 + Math.max(0, l)); hs[s] = h; fe = tree(enc ? v[o + 2] : 0, 7, k2, 0, fe, 0); int g0 = lo + t2.go(enc ? v[o + 3] - lo : 0, 80, 21, 0), g1 = hi + t2.go(enc ? v[o + 4] - hi : 0, 81, 21, 1); if (enc) o += 6 + k * 2;
            b.append(i == 0 ? "[\"" : ",[\"").append(name[s]).append("\",").append(h).append(',').append(fe).append(',').append(g0).append(',').append(g1); for (int j : p) b.append(',').append(j); b.append(']');
        }
        say(f.n); txt(b.toString()); say(f.n); cat = 11; n = ask("trees.n", 16); v = a("trees"); int[] t = new int[n * 4]; e = 9; gone(v, n, 4); for (int i = 0; i < n; i++) { if (gone[i]) { for (int j = 0; j < 4; j++) t[i * 4 + j] = i > 0 ? t[i * 4 - 4 + j] : 0; continue; } x = i > 0 ? t[i * 4 - 4] : 0; y = i > 0 ? t[i * 4 - 3] : 0; int r = t1.go(enc ? v[i * 4] - x : 0, 100 + Math.min(15, e), 13, 15), s = t1.go(enc ? v[i * 4 + 1] - y : 0, 120 + Math.min(15, e), 14, Math.min(15, lg(r))); t[i * 4] = x + r; t[i * 4 + 1] = y + s; e = lg(Math.abs(r) + Math.abs(s)); int q = i > 0 ? t[i * 4 - 2] : 0; q = tree(enc ? v[i * 4 + 2] : 0, 4, k1, 1 + q, 1, 0); t[i * 4 + 2] = q; t[i * 4 + 3] = 100 + t2.go(enc ? v[i * 4 + 3] - 100 : 0, 100 + q, 22, 2); } json(t, n, 4);
        cat = 12; n = ask("lamps.n", 16); json(rows(a("lamps"), n, 3), n, 3); n = ask("cars.n", 16); json(rows(a("cars"), n, 5), n, 5); n = ask("poles.n", 16); json(rows(a("poles"), n, 3), n, 3); ground(B); far();
    }
    private void far() { int[] v = field(141, 141, a("far"), 1); say(f.even()); for (int i : v) f.u16(i); }

    /** streets, sidewalks, curbs and painted lines, and from them the map that says what lies where */
    private void ground(int[][] B) {
        int n = ask("chunks", 8), ms = 7; int g0 = f.even(); say(g0); Spots[] spots = new Spots[n]; for (int i = 0; i < n; i++) spots[i] = new Spots(); int[][] at = new int[n][2], tab = new int[n * ms][]; float[] top = new float[TW * TW]; Arrays.fill(top, -1e9f); byte[] on = new byte[TW * TW]; for (int i = 0; i < n; i++) { at[i][0] = ask("c" + i, 5); at[i][1] = ask("d" + i, 5); }
        for (int part = 0; part < 3; part++) { shapes(); base = part * 16; for (int i = 0; i < n; i++) for (int m = part == 0 ? 0 : part == 1 ? 4 : 5; m < (part == 0 ? 4 : part == 1 ? 5 : 7); m++) { // road, walk, lot, drive; curb; white, yellow
            String q = "g" + i + "." + m + "."; if (ask(q + "is", 1) == 0) continue; final int cx = at[i][0] * 20000 + X0, cy = at[i][1] * 20000 + Y0; Shape s = new Shape(); s.hi = 2; s.lo = 1; final int gr = part < 2 ? 4 : 1; s.line = 500 / gr; if (part < 2) s.near = spots[i]; s.ground = new Land() { int at(int x, int north, int step) { return Unpack.this.at(cx + x * gr, cy + north * gr) + STEP[step]; } };
            if (enc) { s.oP = a(q + "p"); s.oW = a(q + "w"); s.oS = a(q + "s"); s.oL = new int[][]{a(q + "l0")}; } s.go(1, 1, 1, false); if (part < 2) for (int j = 0; j < s.np; j++) spots[i].add(s.P[j * 3], s.P[j * 3 + 2]); for (int j = 0; j < s.np * 3; j++) if (j % 3 != 1) s.P[j] *= gr; int[] l = s.L[0]; for (int j = 0; j < l.length; j++) l[j] = s.WP[l[j]]; int g = f.even(); f.room(s.np * 6 + l.length * 4); for (int j = 0; j < s.np * 3; j++) f.u16(s.P[j]); boolean big = s.np > 65535; for (int j : l) if (big) f.u32(j); else f.u16(j); tab[i * ms + m] = new int[]{g - g0, s.np, l.length, big ? 1 : 0}; if (m < 5) lay(s, l, cx, cy, m, top, on); } }
        say(f.even()); StringBuilder b = new StringBuilder(); String[] nm = {"road", "walk", "lot", "drive", "curb", "white", "yellow"}; for (int i = 0; i < n; i++) { b.append(i == 0 ? "[" : ",[").append(at[i][0] * 200 + X0 / 100).append(',').append(at[i][1] * 200 + Y0 / 100).append(",{"); boolean c = false; for (int m : new int[]{0, 1, 4, 5, 6, 2, 3}) { int[] t = tab[i * ms + m]; if (t == null) continue; if (c) b.append(','); c = true; b.append('"').append(nm[m]).append("\":[").append(t[0]).append(',').append(t[1]).append(',').append(t[2]).append(',').append(t[3]).append(']'); } b.append("}]"); } say(f.n); txt(b.toString()); say(f.n);
        // ---- what lies on every square metre: guessed from the streets, the houses and the water, only the differences are stored
        cat = 13; byte[] E = new byte[TW * TW], T = new byte[TW * TW], D = new byte[TW * TW]; for (int j = 0; j < TW; j++) for (int i = 0; i < TW; i++) { int k = j * TW + i, c = on[k]; E[k] = (byte) ((c & 1) != 0 ? 1 : (c & 2) != 0 ? 2 : (c & 4) != 0 ? 3 : (c & 8) != 0 ? 7 : 0); if (c != 0) { int g = 128 + (int) Math.floor(top[k] - at(X0 + i * 100 + 50, Y1 - j * 100 - 50) + .5); D[k] = (byte) Math.max(1, Math.min(255, g)); } }
        for (int[] p : B) { int x0 = 1 << 20, x1 = -x0, y0 = x0, y1 = x1; for (int i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); } for (int j = Math.max(0, (Y1 / 10 - y1) / 10 - 1); j <= Math.min(TW - 1, (Y1 / 10 - y0) / 10 + 1); j++) for (int i = Math.max(0, (x0 - X0 / 10) / 10 - 1); i <= Math.min(TW - 1, (x1 - X0 / 10) / 10 + 1); i++) if (in(p, X0 / 10 + i * 10 + 5, Y1 / 10 - j * 10 - 5)) E[j * TW + i] = 4; }
        for (int j = 0; j < TW; j++) for (int i = 0; i < TW; i++) if (at(X0 + i * 100 + 50, Y1 - j * 100 - 50) < 20) E[j * TW + i] = 5;
        Flag F = new Flag(1, 2304, 729, 6561), S = new Flag(16, 81, 81, 9); int[] v = a("type"); for (int j = 0; j < TW; j++) for (int i = 0; i < TW; i++) { int k = j * TW + i, ex = E[k], w = i > 0 ? T[k - 1] : 0, nn = j > 0 ? T[k - TW] : 0, nw = i > 0 && j > 0 ? T[k - TW - 1] : 0, ne = j > 0 && i < TW - 1 ? T[k - TW + 1] : 0, ww = i > 1 ? T[k - 2] : 0, ew = i > 0 ? E[k - 1] : 0, en = j > 0 ? E[k - TW] : 0, ee = i < TW - 1 ? E[k + 1] : 0, es = j < TW - 1 ? E[k + TW] : 0, enw = i > 0 && j > 0 ? E[k - TW - 1] : 0, ene = j > 0 && i < TW - 1 ? E[k - TW + 1] : 0;
            int A = ((ew == ex ? 1 : 0) + (en == ex ? 2 : 0) + (ee == ex ? 4 : 0) + (es == ex ? 8 : 0)) * 16 + (w == ew ? 1 : 0) + (nn == en ? 2 : 0) + (nw == enw ? 4 : 0) + (ne == ene ? 8 : 0); int q = enc ? v[k] : 0; boolean same = F.is(q == ex, 0, ex * 256 + A, (ex * 9 + w) * 9 + nn, ((w * 9 + nn) * 9 + nw) * 9 + (ne == nn ? ww : ne)); T[k] = (byte) (same ? ex : tree(q, 4, S, w * 9 + nn, ex * 9 + ne, nw)); }
        png(T, TW, TW, 1); png(D, TW, TW, 1);
    }
    private static boolean in(int[] p, int x, int y) { boolean c = false; for (int i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { int yi = p[i + 1], yj = p[j + 1]; if (yi > y != yj > y && (long) (x - p[i]) * (yj - yi) * (yj > yi ? 1 : -1) < (long) (p[j] - p[i]) * (y - yi) * (yj > yi ? 1 : -1)) c = !c; } return c; }
    /** which square metres a piece of street covers, and how high it is there */
    private void lay(Shape s, int[] l, int cx, int cy, int m, float[] top, byte[] on) {
        int[] P = s.P; for (int t = 0; t < l.length; t += 3) { int a = l[t] * 3, b = l[t + 1] * 3, c = l[t + 2] * 3; long ax = P[a] + cx - X0, ay = Y1 - P[a + 2] - cy, bx = P[b] + cx - X0, by = Y1 - P[b + 2] - cy, qx = P[c] + cx - X0, qy = Y1 - P[c + 2] - cy, d = (bx - ax) * (qy - ay) - (by - ay) * (qx - ax); if (d == 0) continue; int sg = d < 0 ? -1 : 1; d *= sg;
            int i0 = (int) Math.max(0, (Math.min(ax, Math.min(bx, qx)) - 50) / 100), i1 = (int) Math.min(TW - 1, (Math.max(ax, Math.max(bx, qx)) - 50) / 100 + 1), j0 = (int) Math.max(0, (Math.min(ay, Math.min(by, qy)) - 50) / 100), j1 = (int) Math.min(TW - 1, (Math.max(ay, Math.max(by, qy)) - 50) / 100 + 1);
            for (int j = j0; j <= j1; j++) for (int i = i0; i <= i1; i++) { long x = i * 100 + 50, y = j * 100 + 50, u = ((bx - x) * (qy - y) - (by - y) * (qx - x)) * sg, v = ((qx - x) * (ay - y) - (qy - y) * (ax - x)) * sg, w = d - u - v; if (u < 0 || v < 0 || w < 0) continue; int k = j * TW + i; on[k] |= 1 << m; float h = (float) ((double) (u * P[a + 1] + v * P[b + 1] + w * P[c + 1]) / d); if (h > top[k]) top[k] = h; } }
    }
    /** a picture file without any loss */
    private void png(byte[] px, int w, int h, int c) {
        byte[] r = new byte[(w * c + 1) * h]; for (int y = 0; y < h; y++) { int o = y * (w * c + 1); r[o] = 2; for (int i = 0; i < w * c; i++) r[o + 1 + i] = (byte) (px[y * w * c + i] - (y > 0 ? px[(y - 1) * w * c + i] : 0)); } Out q = squeeze(r);
        say(f.n); int[] sig = {137, 80, 78, 71, 13, 10, 26, 10}; for (int i : sig) f.u8(i); byte[] a = {(byte) (w >> 24), (byte) (w >> 16), (byte) (w >> 8), (byte) w, (byte) (h >> 24), (byte) (h >> 16), (byte) (h >> 8), (byte) h, 8, (byte) (c == 3 ? 2 : 0), 0, 0, 0}; part("IHDR", a, 13); part("IDAT", q.b, q.n); part("IEND", a, 0); say(f.n);
    }
    /** the usual way of storing pictures, but only long runs are shortened: every phone writes exactly the same bytes */
    private long ab; private int nb;
    private void bits(Out q, int v, int n) { ab |= (long) v << nb; nb += n; while (nb >= 8) { q.u8((int) ab); ab >>>= 8; nb -= 8; } }
    private void sym(Out q, int v) { int c, n; if (v < 144) { c = 48 + v; n = 8; } else if (v < 256) { c = 400 + v - 144; n = 9; } else if (v < 280) { c = v - 256; n = 7; } else { c = 192 + v - 280; n = 8; } bits(q, Integer.reverse(c) >>> 32 - n, n); }
    private Out squeeze(byte[] r) {
        Out q = new Out(); ab = 0; nb = 0; q.u8(0x78); q.u8(1); bits(q, 3, 3); for (int i = 0; i < r.length; ) { int k = 0; if (i > 0) { byte p = r[i - 1]; while (k < 258 && i + k < r.length && r[i + k] == p) k++; } if (k < 3) { sym(q, r[i++] & 255); continue; }
            if (k == 258) sym(q, 285); else if (k < 11) sym(q, 254 + k); else { int l = k - 3, e = lg(l) - 3, c = 257 + (e << 2) + (l >> e); sym(q, c); bits(q, l & (1 << e) - 1, e); } bits(q, 0, 5); i += k; }
        sym(q, 256); bits(q, 0, 7); Adler32 a = new Adler32(); a.update(r, 0, r.length); int v = (int) a.getValue(); q.u8(v >>> 24); q.u8(v >>> 16); q.u8(v >>> 8); q.u8(v); return q;
    }
    private void be(int v) { f.u8(v >>> 24); f.u8(v >>> 16); f.u8(v >>> 8); f.u8(v); }
    private void part(String t, byte[] d, int n) { be(n); int o = f.n; txt(t); f.room(n); System.arraycopy(d, 0, f.b, f.n, n); f.n += n; CRC32 c = new CRC32(); c.update(f.b, o, n + 4); be((int) c.getValue()); }

    // ------------------------------------------------------------------------------------------------ movements
    /** how every bone turns, frame by frame: a few frames far apart first, the ones between them are nearly on the way */
    void clips() {
        int n = ask("n", 8); Num F = new Num(6 * 16, 25 * 4, 16 * 16); int tq = ask("tq", 7) * 2 + 1, tp = ask("tp", 7) * 2 + 1;
        for (int c = 0; c < n; c++) {
            int len = ask("len" + c, 9), W = 91; int[] v = a("v" + c), o = new int[len * W], e = new int[len * W]; int[] drop = new int[22];
            for (int b = 0; b < 22; b++) { int d = 0; if (enc) { int best = 9000; for (int k = 0; k < 4; k++) { int lo = 1 << 20; boolean p = false, m = false; for (int t = 0; t < len; t++) { int x = v[t * W + b * 4 + k]; lo = Math.min(lo, Math.abs(x)); if (x < 0) m = true; else p = true; } if (lo > best && !(p && m)) { best = lo; d = 1 + k * 2 + (m ? 1 : 0); } } } drop[b] = raw(d, 4); }
            int s = 16; boolean[] done = new boolean[len]; for (int t = 0; t < len; t += s) { frame(F, v, o, e, t, t >= s ? t - s : -1, -1, -1, -1, 0, drop, tq, tp); done[t] = true; } if (!done[len - 1]) { frame(F, v, o, e, len - 1, (len - 1) / s * s, -1, -1, -1, 0, drop, tq, tp); done[len - 1] = true; }
            for (int l = 1; s > 1; l++) { s /= 2; for (int t = s; t < len - 1; t += s * 2) if (!done[t]) { int a = t - s, b = Math.min(t + s, len - 1), a2 = t - 3 * s, b2 = t + 3 * s; frame(F, v, o, e, t, a, b, b == t + s && a2 >= 0 && b2 < len && done[b2] ? a2 : -1, b2, l, drop, tq, tp); done[t] = true; } }
            for (int t = 0; t < len; t++) for (int b = 0; b < 22; b++) if (drop[b] > 0) { int i = t * W + b * 4, k = drop[b] - 1 >> 1; double q = 32767. * 32767.; for (int j = 0; j < 4; j++) if (j != k) q -= (double) o[i + j] * o[i + j]; int x = q <= 0 ? 0 : (int) Math.floor(Math.sqrt(q) + .5); o[i + k] = (drop[b] - 1 & 1) == 1 ? -x : x; }
            say(f.even()); for (int t = 0; t < len; t++) for (int k = 0; k < 88; k++) f.u16(Math.max(-32767, Math.min(32767, o[t * W + k]))); for (int t = 0; t < len; t++) for (int k = 88; k < 91; k++) f.u16(o[t * W + k]);
        }
    }
    private void frame(Num F, int[] v, int[] o, int[] e, int t, int a, int b, int a2, int b2, int l, int[] drop, int tq, int tp) {
        int W = 91; for (int k = 0; k < W; k++) { int bone = k >> 2; if (bone < 22 && drop[bone] > 0 && drop[bone] - 1 >> 1 == (k & 3)) continue; int i = t * W + k, st = bone < 22 ? tq : tp, p, m; if (a < 0) { p = 0; m = 15; } else if (b < 0) { p = o[a * W + k]; m = Math.min(15, 8 + e[a * W + k]); } else if (a2 >= 0) { p = Math.floorDiv((o[a * W + k] + o[b * W + k]) * 9 - o[a2 * W + k] - o[b2 * W + k] + 8, 16); m = Math.min(15, e[a * W + k] + e[b * W + k]); } else { p = o[a * W + k] + div((o[b * W + k] - o[a * W + k]) * (t - a), b - a); m = Math.min(15, e[a * W + k] + e[b * W + k]); }
            int r = enc ? div(v[i] - p, st) : 0, w = b < 0 ? 15 : Math.min(15, lg((o[b * W + k] - o[a * W + k]) / st)), h = k > 0 ? Math.min(15, e[i - 1] + (k > 1 ? e[i - 2] : 0)) : 0; r = F.go(r, l * 16 + w, k, m * 16 + h); o[i] = p + r * st; e[i] = lg(r); }
    }

    // ------------------------------------------------------------------------------------------------ creatures, cars, trees, things
    private Flag fNorm, fExt; private Num nNorm, nExt; static final int N = 500;
    /** the direction every corner faces: nearly always what the triangles around it say */
    private int[] normals(Shape s, int[] v, int tol) {
        int nw = s.nw, st = tol * 2 + 1, e = 32; int[] o = new int[nw * 3], P = s.P; double[] C = new double[nw * 3], Q = new double[s.np * 3], g = new double[3]; int[] cw = new int[nw], cp = new int[s.np];
        for (int l = 0; l < s.L.length; l++) { int[] L = s.L[l]; for (int t = 0; t < L.length; t += 3) for (int j = 0; j < 3; j++) { int w = L[t + j], a = s.WP[w] * 3, b = s.WP[L[t + (j + 1) % 3]] * 3, c = s.WP[L[t + (j + 2) % 3]] * 3; double ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], k = Math.sqrt((ux * ux + uy * uy + uz * uz) * (vx * vx + vy * vy + vz * vz)); if (k == 0) continue; double x = (uy * vz - uz * vy) / k, y = (uz * vx - ux * vz) / k, z = (ux * vy - uy * vx) / k; if (cw[w] == 0) cw[w] = l + 1; if (cw[w] == l + 1) { C[w * 3] += x; C[w * 3 + 1] += y; C[w * 3 + 2] += z; } int p = s.WP[w]; if (cp[p] == 0) cp[p] = l + 1; if (cp[p] == l + 1) { Q[p * 3] += x; Q[p * 3 + 1] += y; Q[p * 3 + 2] += z; } } }
        unit(C); unit(Q); int was = 0;
        next: for (int w = 0; w < nw; w++) {
            int i = 0; for (int u = s.WN[w]; u >= 0 && i < 4; u = s.WN[u], i++) { double d = C[w * 3] * C[u * 3] + C[w * 3 + 1] * C[u * 3 + 1] + C[w * 3 + 2] * C[u * 3 + 2]; int k = d > .985 ? 4 : d > .9 ? 3 : d > .7 ? 2 : d > .3 ? 1 : 0; boolean y = enc && Math.abs(v[w * 3] - o[u * 3]) <= tol + 1 && Math.abs(v[w * 3 + 1] - o[u * 3 + 1]) <= tol + 1 && Math.abs(v[w * 3 + 2] - o[u * 3 + 2]) <= tol + 1; if (fNorm.is(y, 0, k * 2 + was, k * 4 + i, 0)) { o[w * 3] = o[u * 3]; o[w * 3 + 1] = o[u * 3 + 1]; o[w * 3 + 2] = o[u * 3 + 2]; was = 1; continue next; } was = 0; }
            boolean one = s.WL[s.WP[w]] == w && s.WN[w] < 0; int q = w * 3, p = s.WP[w] * 3; int k = one ? 0 : fNorm.is(enc && off(v, q, Q, p) < off(v, q, C, q), 1, Math.min(i, 4), 0, 0) ? 1 : 0; double[] G = k == 1 ? Q : C; int h = k == 1 ? p : q; double x = Math.abs(G[h]), y = Math.abs(G[h + 1]), z = Math.abs(G[h + 2]); int a = x >= y && x >= z ? 0 : y >= z ? 1 : 2, b = (a + 1) % 3, c = (a + 2) % 3; boolean neg = fNorm.is(enc && v[q + a] < 0, 2, G[h + a] < 0 ? 1 : 0, 0, 0);
            int m = Math.min(11, lg(e)), f = one ? 0 : k + 1, r = enc ? div(v[q + b] - rd(G[h + b]), st) : 0; r = nNorm.go(r, m, 12 + f, 0); o[q + b] = rd(G[h + b]) + r * st; int r2 = enc ? div(v[q + c] - rd(G[h + c]), st) : 0; r2 = nNorm.go(r2, m, 16 + f, 1 + Math.min(9, lg(r))); o[q + c] = rd(G[h + c]) + r2 * st; e += ((Math.abs(r) + Math.abs(r2)) * 16 - e) / 6;
            int d = N * N - o[q + b] * o[q + b] - o[q + c] * o[q + c]; o[q + a] = d <= 0 ? 0 : (int) Math.floor(Math.sqrt(d) + .5); if (neg) o[q + a] = -o[q + a];
        }
        return o;
    }
    private static int rd(double v) { return (int) Math.floor(v * N + .5); }
    private static double off(int[] v, int i, double[] g, int j) { return Math.abs(v[i] - g[j] * N) + Math.abs(v[i + 1] - g[j + 1] * N) + Math.abs(v[i + 2] - g[j + 2] * N); }
    private static void unit(double[] v) { for (int i = 0; i < v.length; i += 3) { double d = Math.sqrt(v[i] * v[i] + v[i + 1] * v[i + 1] + v[i + 2] * v[i + 2]); if (d < 1e-9) { v[i] = v[i + 2] = 0; v[i + 1] = 1; } else { v[i] /= d; v[i + 1] /= d; v[i + 2] /= d; } } }
    /** colours and other small numbers of the corners: usually the same as next door */
    private int[] extra(Shape s, int[] v, int dim, int tol, int kind) {
        int[] o = new int[s.nw * dim], c = new int[4]; int st = tol * 2 + 1, e = 16, was = 0;
        next: for (int w = 0; w < s.nw; w++) { c[0] = s.WA[w]; c[1] = s.WB[w]; c[2] = s.WN[w]; c[3] = w - 1; int first = -1, k = 0; for (int i = 0; i < 4; i++) { int u = c[i]; if (u < 0) continue; boolean twin = false; for (int j = 0; j < i; j++) if (c[j] >= 0 && eq(o, u, o, c[j], dim)) twin = true; if (twin) continue; if (first < 0) first = u; if (fExt.is(enc && eq(o, u, v, w, dim), 0, kind * 4 + i, was * 4 + k, 0)) { for (int j = 0; j < dim; j++) o[w * dim + j] = o[u * dim + j]; was = 1; continue next; } was = 0; k++; }
            int r0 = 0; for (int j = 0; j < dim; j++) { int p = first < 0 ? 0 : c[1] >= 0 ? o[c[0] * dim + j] + o[c[1] * dim + j] >> 1 : o[first * dim + j], r = enc ? div(v[w * dim + j] - p, st) : 0; r = nExt.go(r, kind * 8 + Math.min(j, 7), Math.min(9, lg(e)), Math.min(7, lg(r0))); r0 = r; o[w * dim + j] = p + r * st; e += (Math.abs(r) * 16 - e) / 6; } }
        return o;
    }
    private static boolean eq(int[] a, int i, int[] b, int j, int dim) { for (int k = 0; k < dim; k++) if (a[i * dim + k] != b[j * dim + k]) return false; return true; }

    private int n_() { return n; }
    void things() {
        bodies(); fNorm = new Flag(3, 12, 20, 1); fExt = new Flag(1, 16, 8, 1); nNorm = new Num(12, 24, 16); nExt = new Num(32, 10, 8); int all = ask("n", 12); Cloud c = null;
        for (int i = 0; i < all; i++) {
            String q = i + "."; int fmt = ask(q + "fmt", 3), lists = ask(q + "nl", 3), ex = ask(q + "ex", 4), nn = ask(q + "tn", 5), pic = ask(q + "uv", 2); boolean uv = pic > 0; fraction = pic == 2;
            if (fmt == 3 || fmt == 5) { if (ask(q + "new", 1) == 1) { if (acc.length() > 0) { tabs.add(acc.toString()); tabs.add(view.toString()); } acc.setLength(0); view.setLength(0); views = 0; base0 = f.even(); say(base0); } } if (fmt == 5) { int k = ask(q + "k", 16); for (int j = 0; j < k; j++) { int v = enc ? in.get(q + "v")[j] : 0; f.u32(raw(v >>> 16, 16) << 16 | raw(v & 65535, 16)); } part(f.n - k * 4, k * 4, 0, 0, 5126, false, k / 16, "MAT4", ""); continue; }
            Shape s = shape(q, lists, ask(q + "tp", 5), ask(q + "tu", 6), uv); cat = 5;
            if (fmt == 0) { // a creature
                if (ask(q + "new", 1) == 1) c = new Cloud(1); int np = s.np; int[] S = enc ? sorted(in.get(q + "si"), s.po, np, 4) : new int[np * 4], Q = enc ? sorted(in.get(q + "sw"), s.po, np, 4) : new int[np * 4];
                for (int p : order(s)) { int x = s.P[p * 3], y = s.P[p * 3 + 1], z = s.P[p * 3 + 2]; c.near(x, y, z); bones(c, S, Q, p * 4, 5); if (c.room(x, y, z)) { int g = c.add(x, y, z); for (int h = 0; h < 4; h++) { c.S[g * 4 + h] = S[p * 4 + h]; c.Q[g * 4 + h] = Q[p * 4 + h]; } } }
                int[] v = bytes(s, sorted(a(q + "cut"), s.po, np, 1), 1, 1, 0, null); say(np); say(f.even()); for (int j = 0; j < np * 3; j++) f.u16(s.P[j]); say(f.even()); for (int j = 0; j < np * 4; j++) f.u8(S[j]); say(f.even()); for (int j = 0; j < np * 4; j++) f.u8(Q[j]); say(f.even()); for (int j = 0; j < np; j++) f.u8(Math.max(0, Math.min(255, v[j]))); for (int[] l : s.L) { int[] o = new int[l.length]; for (int j = 0; j < o.length; j++) o[j] = s.WP[l[j]]; list(o, false); } continue;
            }
            cat = 6; int[] D = nn == 31 ? null : normals(s, enc ? sorted(in.get(q + "nn"), s.wo, s.nw, 3) : null, nn); cat = 7; int[] X = ex == 0 ? null : extra(s, enc ? sorted(in.get(q + "x"), s.wo, s.nw, ex) : null, ex, ask(q + "tx", 3), fmt);
            if (fmt == 1) for (int[] l : s.L) { int[] m = new int[s.nw]; for (int w : l) m[w] = 1; int k = 0; for (int w = 0; w < s.nw; w++) m[w] = m[w] == 1 ? k++ : -1; int[] o = new int[l.length]; for (int j = 0; j < o.length; j++) o[j] = m[l[j]]; corners(s, D, X, ex, m, k, fmt); list(o, false); } // cars: every step of detail has its own points
            else if (fmt == 3) model(s, D, X, ex); else { corners(s, D, X, ex, null, s.nw, fmt); if (fmt == 2) { int k = 0; for (int[] l : s.L) k += l.length; int[] o = new int[k]; k = 0; for (int[] l : s.L) { say(l.length); System.arraycopy(l, 0, o, k, l.length); k += l.length; } list(o, false); } else for (int[] l : s.L) list(l, s.nw > 65535); }
        }
        if (acc.length() > 0) { tabs.add(acc.toString()); tabs.add(view.toString()); say(f.even()); for (String t : tabs) { txt(t); say(f.n); } }
    }
    private final StringBuilder acc = new StringBuilder(), view = new StringBuilder(); private final java.util.ArrayList<String> tabs = new java.util.ArrayList<>(); private int views;
    private void part(int o, int len, int stride, int target, int type, boolean norm, int count, String kind, String more) {
        view.append(views > 0 ? ",{" : "{").append("\"buffer\":0,\"byteOffset\":").append(o - base0).append(",\"byteLength\":").append(len); if (stride > 0) view.append(",\"byteStride\":").append(stride); if (target > 0) view.append(",\"target\":").append(target); view.append('}');
        acc.append(views > 0 ? ",{" : "{").append("\"bufferView\":").append(views++).append(",\"componentType\":").append(type).append(",\"count\":").append(count).append(",\"type\":\"").append(kind).append('"').append(norm ? ",\"normalized\":true" : "").append(more).append('}');
    }
    private void model(Shape s, int[] D, int[] X, int ex) {
        int n = s.nw, o = f.even(); int[] lo = {99999, 99999, 99999}, hi = {-99999, -99999, -99999}; for (int w = 0; w < n; w++) { for (int j = 0; j < 3; j++) { int v = Math.max(-32767, Math.min(32767, s.P[s.WP[w] * 3 + j])); lo[j] = Math.min(lo[j], v); hi[j] = Math.max(hi[j], v); f.u16(v); } f.u16(0); }
        part(o, n * 8, 8, 34962, 5122, true, n, "VEC3", ",\"min\":[" + lo[0] + "," + lo[1] + "," + lo[2] + "],\"max\":[" + hi[0] + "," + hi[1] + "," + hi[2] + "]"); o = f.even(); for (int w = 0; w < n; w++) { for (int j = 0; j < 3; j++) f.u16(div(D[w * 3 + j] * 32767, N)); f.u16(0); } part(o, n * 8, 8, 34962, 5122, true, n, "VEC3", "");
        if (s.uv) { o = f.even(); for (int w = 0; w < n * 2; w++) { int v = s.UV[w]; if (fraction) f.u32(Float.floatToIntBits(v / 4096f)); else f.u16(Math.max(0, Math.min(65535, v))); } part(o, n * (fraction ? 8 : 4), fraction ? 8 : 4, 34962, fraction ? 5126 : 5123, !fraction, n, "VEC2", ""); }
        for (int k = 0; k < ex; k += 4) { o = f.even(); for (int w = 0; w < n; w++) for (int j = 0; j < 4; j++) f.u8(Math.max(0, Math.min(255, X[w * ex + k + j]))); part(o, n * 4, 4, 34962, 5121, ex == 4 || k == 4, n, "VEC4", ""); }
        boolean big = n > 65535; for (int l = 0; l < s.L.length; l++) { int[] L = s.L[l]; o = f.even(); for (int i : L) if (big) f.u32(i); else f.u16(i); if (l == 0) part(o, L.length * (big ? 4 : 2), 0, 34963, big ? 5125 : 5123, false, L.length, "SCALAR", ""); else { say(o); say(L.length); } } say(big ? 4 : 2);
    }
    private void corners(Shape s, int[] D, int[] X, int ex, int[] m, int k, int fmt) {
        say(k); say(f.even()); for (int w = 0; w < s.nw; w++) if (m == null || m[w] >= 0) { for (int j = 0; j < 3; j++) f.u16(Math.max(-32767, Math.min(32767, s.P[s.WP[w] * 3 + j]))); }
        if (D != null) { say(f.even()); for (int w = 0; w < s.nw; w++) if (m == null || m[w] >= 0) { for (int j = 0; j < 3; j++) f.u8(div(D[w * 3 + j] * 127, N)); if (fmt == 1) f.u8(0); } }
        if (s.uv) { say(f.even()); for (int w = 0; w < s.nw; w++) if (m == null || m[w] >= 0) for (int j = 0; j < 2; j++) { int v = s.UV[w * 2 + j]; f.u16(fmt == 2 ? v : Math.max(0, Math.min(65535, v))); } }
        for (int o = 0; o < ex; o += 4) { say(f.even()); int g = Math.min(4, ex - o); for (int w = 0; w < s.nw; w++) if (m == null || m[w] >= 0) for (int j = 0; j < g; j++) f.u8(Math.max(0, Math.min(255, X[w * ex + o + j]))); }
    }
    private boolean fraction;
    private void bits(boolean[] v) { say(base0 + f.even()); for (int i = 0; i < v.length; i += 8) { int b = 0; for (int j = 0; j < 8 && i + j < v.length; j++) if (v[i + j]) b |= 1 << j; f.u8(b); } }
    /** the skin point that lies under a point of the bare foot: nearly always the nearest one */
    private int borrow(Shape sk, Shape s, int p, int t) {
        long x = s.P[p * 3], y = s.P[p * 3 + 1], z = s.P[p * 3 + 2]; int r = 0; long D = enc ? sk2(sk, t, x, y, z) : 0; if (enc) for (int i = 0; i < sk.np; i++) { long d = sk2(sk, i, x, y, z); if (d < D || d == D && i < t) r++; } r = near(r); if (enc) return t;
        long ld = -1; int li = -1; for (int k = 0; k <= r; k++) { long bd = Long.MAX_VALUE; int bi = -1; for (int i = 0; i < sk.np; i++) { long d = sk2(sk, i, x, y, z); if ((d > ld || d == ld && i > li) && (d < bd)) { bd = d; bi = i; } } ld = bd; li = bi; } return li;
    }
    private static long sk2(Shape s, int i, long x, long y, long z) { x -= s.P[i * 3]; y -= s.P[i * 3 + 1]; z -= s.P[i * 3 + 2]; return x * x + y * y + z * z; }
}
