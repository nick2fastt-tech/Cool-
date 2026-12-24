package world.t10.game;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;

/**
 * Gives the game its files. They live in one very small package inside the app. The first start after an install unpacks it, several parts at the same
 * time, into the app's own folder; a file that is asked for before its part is ready simply waits. Every later start uses what is there.
 */
class Store {
    /** the parts, the ones that take longest first */
    private static final String ORDER = "wmohcear"; private static final int TEXT = 't', PICS = 'p';
    private final FileChannel ch; private final long at; private final File dir; private final HashMap<Integer, int[]> part = new HashMap<>(); private final HashMap<Integer, CountDownLatch> ready = new HashMap<>(); private final HashMap<String, int[]> files = new HashMap<>(); private int body; private volatile Throwable bad;

    /** the package starts at that place of the channel. key changes with every version of the app */
    Store(FileChannel ch, long at, File root, String key) throws IOException {
        this.ch = ch; this.at = at; dir = new File(root, "w" + key); File[] old = root.listFiles(); if (old != null) for (File f : old) if (f.getName().startsWith("w") && !f.getName().equals(dir.getName())) drop(f); dir.mkdirs();
        ByteBuffer h = ByteBuffer.wrap(bytes(0, 8)); h.getInt(); int n = h.getInt(); h = ByteBuffer.wrap(bytes(8, n * 16)); for (int i = 0; i < n; i++) { int g = h.getInt(); part.put(g, new int[]{h.getInt(), h.getInt(), h.getInt()}); ready.put(g, new CountDownLatch(1)); } ready.get(PICS).countDown();
    }
    private static void drop(File f) { File[] l = f.listFiles(); if (l != null) for (File g : l) drop(g); f.delete(); }
    private byte[] bytes(long o, int n) throws IOException { ByteBuffer b = ByteBuffer.allocate(n); while (b.hasRemaining()) { int k = ch.read(b, at + o + b.position()); if (k < 0) throw new IOException("package too short"); } return b.array(); }

    /** begins to unpack what is not there yet */
    void start() {
        Thread t = new Thread(() -> { try { text(); } catch (Throwable e) { bad = e; } finally { ready.get(TEXT).countDown(); } }, "t10-text"); t.start(); final int n = Math.max(2, Math.min(5, Runtime.getRuntime().availableProcessors() - 1)); final int[] next = {0, n}; final StringBuilder again = new StringBuilder();
        for (int i = 0; i < n; i++) new Thread(null, () -> work(next, again), "t10-" + i, 1 << 20).start();
    }
    /** one worker: takes part after part. what did not fit into the memory next to the others is done again at the end, alone */
    private void work(int[] next, StringBuilder again) {
        for (;;) { int g; synchronized (next) { if (next[0] >= ORDER.length()) break; g = ORDER.charAt(next[0]++); } try { unpack(g); } catch (OutOfMemoryError e) { synchronized (next) { again.append((char) g); } continue; } catch (Throwable e) { bad = e; } ready.get(g).countDown(); }
        synchronized (next) { if (--next[1] > 0) return; }
        for (int i = 0; i < again.length(); i++) { int g = again.charAt(i); try { unpack(g); } catch (Throwable e) { bad = e; } finally { ready.get(g).countDown(); } }
    }
    private void unpack(int g) throws IOException {
        int[] p = part.get(g); File f = new File(dir, "" + (char) g); if (f.length() == p[2]) return; Unpack u = new Unpack(bytes(p[0], p[1]), 0); u.f = new Codec.Out();
        switch (g) { case 'm': case 'w': u.people(); break; case 'o': u.map(); break; case 'a': u.clips(); break; default: u.things(); }
        if (u.f.n != p[2]) throw new IOException("part " + (char) g + " has " + u.f.n + " bytes, not " + p[2]); save(f, u.f.b, u.f.n);
    }
    private void save(File f, byte[] b, int n) throws IOException { File t = new File(dir, f.getName() + ".tmp"); try (FileOutputStream o = new FileOutputStream(t)) { o.write(b, 0, n); } if (!t.renameTo(f)) throw new IOException("cannot write " + f); }
    /** code and lists, and at their beginning which file is made of which pieces */
    private void text() throws IOException {
        int[] p = part.get(TEXT); File f = new File(dir, "t"); byte[] b; if (f.length() == p[2]) { b = new byte[p[2]]; try (FileInputStream s = new FileInputStream(f)) { int o = 0, k; while (o < b.length && (k = s.read(b, o, b.length - o)) > 0) o += k; } } else { b = Lzma.read(bytes(p[0], p[1]), 0, p[2], 4); save(f, b, b.length); }
        int i = 0, n = 0; while (b[i] != '\n') n = n * 10 + b[i++] - '0'; String s = new String(b, i + 1, n, "UTF-8"); body = i + 1 + n; HashMap<Integer, Integer> cur = new HashMap<>();
        for (String l : s.split("\n")) { String[] w = l.split(" "); int[] q = new int[(w.length - 1) * 3]; for (int k = 1; k < w.length; k++) { int g = w[k].charAt(0), c = w[k].indexOf(','), o = c > 0 ? Integer.parseInt(w[k].substring(1, c)) : cur.containsKey(g) ? cur.get(g) : 0, z = Integer.parseInt(w[k].substring(c > 0 ? c + 1 : 1)); q[k * 3 - 3] = g; q[k * 3 - 2] = o; q[k * 3 - 1] = z; cur.put(g, o + z); } files.put("/" + w[0], q); }
    }

    /** one of the game's files, or null if there is no such file */
    InputStream open(String path) { await(TEXT); int[] q = files.get(path); return q == null ? null : new Pieces(q); }
    /** pictures are stored in a newer format than their names say */
    String type(String path, String usual) { int[] q = files.get(path); return q != null && q.length > 0 && q[0] == PICS ? "image/avif" : usual; }
    private void await(int g) { boolean stop = false; for (;;) try { ready.get(g).await(); break; } catch (InterruptedException e) { stop = true; } if (stop) Thread.currentThread().interrupt(); }
    /** how much is unpacked, 0 to 1 */
    double done() { double a = 0, b = 0; for (Map.Entry<Integer, int[]> e : part.entrySet()) if (e.getKey() != PICS) { double w = e.getValue()[1]; b += w; if (ready.get(e.getKey()).getCount() == 0) a += w; } return b == 0 ? 1 : a / b; }
    Throwable trouble() { return bad; }

    /** a file that is made of several pieces, one after the other */
    private final class Pieces extends InputStream {
        private final int[] q; private int i, left; private long pos; private FileInputStream in; private FileChannel c;
        Pieces(int[] q) { this.q = q; }
        private boolean next() throws IOException {
            while (left == 0) { if (in != null) { in.close(); in = null; } if (i >= q.length) return false; int g = q[i], o = q[i + 1]; left = q[i + 2]; i += 3; if (g == PICS) { c = ch; pos = at + part.get(PICS)[0] + o; } else { await(g); in = new FileInputStream(new File(dir, "" + (char) g)); c = in.getChannel(); pos = o + (g == TEXT ? body : 0); } } return true;
        }
        @Override public int read() throws IOException { byte[] b = new byte[1]; return read(b, 0, 1) < 0 ? -1 : b[0] & 255; }
        @Override public int read(byte[] b, int o, int n) throws IOException { if (n == 0) return 0; int all = 0; while (n > 0 && next()) { int k = c.read(ByteBuffer.wrap(b, o, Math.min(n, left)), pos); if (k <= 0) throw new IOException("piece too short"); o += k; n -= k; left -= k; pos += k; all += k; if (left == 0 && i < q.length && q[i] != PICS && ready.get(q[i]).getCount() > 0) break; } return all == 0 ? -1 : all; }
        @Override public int available() { int s = left; for (int k = i; k < q.length; k += 3) s += q[k + 2]; return s; }
        @Override public void close() throws IOException { if (in != null) in.close(); in = null; left = 0; i = q.length; }
    }
}
