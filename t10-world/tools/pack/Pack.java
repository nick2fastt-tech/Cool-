package world.t10.game;

import java.io.*;
import java.nio.*;
import java.nio.file.*;
import java.util.*;

/** Makes one part of the package from the numbers pack.py has prepared, reads it back and checks that nothing differs. usage: Pack kind job.bin out.bin table.txt files... */
public class Pack {
    static Unpack.In job(String f) throws IOException { ByteBuffer b = ByteBuffer.wrap(Files.readAllBytes(Paths.get(f))).order(ByteOrder.LITTLE_ENDIAN); Unpack.In m = new Unpack.In(); while (b.remaining() > 0) { byte[] k = new byte[b.getInt()]; b.get(k); int n = b.getInt(); int[] a = new int[n]; b.asIntBuffer().get(a); b.position(b.position() + n * 4); m.put(new String(k, "UTF-8"), a); } return m; }
    static void run(Unpack u, String kind) { u.f = new Codec.Out(); switch (kind) { case "men": case "women": u.people(); break; case "world": u.map(); break; case "clips": u.clips(); break; default: u.things(); } }
    public static void main(String[] a) throws Exception {
        long t0 = System.nanoTime(); Unpack w = new Unpack(job(a[1])); w.cost = new double[64]; long t1 = System.nanoTime(); run(w, a[0]); byte[] z = w.done(); long t2 = System.nanoTime(); Files.write(Paths.get(a[2]), z); Unpack r = new Unpack(z, 0); run(r, a[0]); long t3 = System.nanoTime();
        byte[] p = Arrays.copyOf(w.f.b, w.f.n), q = Arrays.copyOf(r.f.b, r.f.n); boolean same = Arrays.equals(p, q) && w.log.toString().equals(r.log.toString()); System.out.println(a[0] + ": " + q.length + " bytes -> " + z.length + (same ? ", reads back the same" : ", DIFFERENT") + ", write " + (t2 - t1) / 1000000 + " ms, read " + (t3 - t2) / 1000000 + " ms");
        StringBuilder c = new StringBuilder("  parts:"); for (double d : w.cost) c.append(' ').append((long) d); System.out.println(c);
        if (!same) { int i = 0; while (i < Math.min(p.length, q.length) && p[i] == q[i]) i++; System.out.println("first difference at " + i + " of " + p.length + " " + q.length); System.exit(1); } Files.write(Paths.get(a[3]), r.log.toString().trim().getBytes()); Files.write(Paths.get(a[4]), q);
    }
}
