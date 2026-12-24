package world.t10.game;

import com.sun.net.httpserver.HttpServer;
import java.io.*;
import java.net.InetSocketAddress;
import java.nio.channels.FileChannel;
import java.nio.file.*;
import java.util.concurrent.Executors;

/** Shows the game exactly as the app does, on this computer: same package, same unpacker. usage: Serve package folder port web-folder */
public class Serve {
    public static void main(String[] a) throws Exception {
        long t0 = System.nanoTime(); Store s = new Store(FileChannel.open(Paths.get(a[0]), StandardOpenOption.READ), 0, new File(a[1]), "1"); s.start(); new Thread(() -> { while (s.done() < 1) try { Thread.sleep(20); } catch (InterruptedException e) { } System.out.println("unpacked after " + (System.nanoTime() - t0) / 1000000 + " ms, trouble: " + s.trouble()); }).start();
        HttpServer h = HttpServer.create(new InetSocketAddress("127.0.0.1", Integer.parseInt(a[2])), 0); h.setExecutor(Executors.newFixedThreadPool(24)); h.createContext("/", x -> {
            String p = x.getRequestURI().getPath(); if (p.equals("/")) p = "/index.html"; String t = p.endsWith(".js") ? "text/javascript" : p.endsWith(".html") ? "text/html" : p.endsWith(".json") ? "application/json" : p.endsWith(".webp") ? "image/webp" : p.endsWith(".png") ? "image/png" : p.endsWith(".woff2") ? "font/woff2" : "application/octet-stream"; File f = new File(a[3] + p);
            try (InputStream i = f.isFile() ? new FileInputStream(f) : s.open(p)) { x.getResponseHeaders().set("Cache-Control", "no-store"); if (i == null) { System.out.println("404 " + p); x.sendResponseHeaders(404, -1); x.close(); return; } x.getResponseHeaders().set("Content-Type", s.type(p, t)); x.sendResponseHeaders(200, 0); try (OutputStream o = x.getResponseBody()) { byte[] b = new byte[1 << 16]; int k; while ((k = i.read(b, 0, b.length)) > 0) o.write(b, 0, k); } } catch (IOException e) { System.out.println("trouble " + p + " " + e); x.close(); }
        }); h.start(); System.out.println("serving");
    }
}
