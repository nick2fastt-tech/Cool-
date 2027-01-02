package com.autoclickerpro;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.res.Configuration;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PathMeasure;
import android.graphics.PixelFormat;
import android.graphics.Point;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.util.ArrayList;
import java.util.List;

/** Draws the floating controls and numbered targets over other apps, and does the tapping. */
public class ClickService extends AccessibilityService {
    static ClickService instance;
    private static final int RED = 0xFFE5202B, GOLD = 0xFFFFC93C, BLACK = 0xFF000000, DARK = 0xF0000000, BUTTON = 0xFF1E1E1E, MAX_TARGETS = 20;

    private static final class Target { TextView view; WindowManager.LayoutParams lp; }

    private final Handler main = new Handler(Looper.getMainLooper());
    private final List<Target> targets = new ArrayList<>();
    private WindowManager wm;
    private Prefs prefs;
    private LinearLayout panel;
    private WindowManager.LayoutParams panelLp;
    private TextView play, counter;
    private View[] editButtons;
    private boolean running;
    private int next, taps, run, interval, hold, maxTaps, failures;
    private final int[] loc = new int[2];

    /* Game Mode. Android cancels the player's own finger whenever a service taps, so a thumb can't stay on the game's joystick
       while clicking. One service can press several places at once though, so the joystick is held from here as well. */
    private static final int SEGMENT = 200;
    private LinearLayout pad;
    private WindowManager.LayoutParams padLp;
    private Stick knob;
    private Target stick, look;
    private float walkX, walkY;                     // which way the joystick is pushed, 0,0 = standing still
    private float lookX, lookY;                     // a camera swipe waiting to be played, in pixels
    private boolean padHeld;
    private long nextTap;
    private GestureDescription.StrokeDescription held;
    private float heldX, heldY;
    private final Runnable loop = () -> { if (pad != null) segment(run); else tap(run); };

    private void schedule(long delay) { main.removeCallbacks(loop); main.postDelayed(loop, delay); }

    /* Lag guard. A phone draws about 60 pictures a second, so more taps than that can't show up in an app: they only pile up
       and make it stutter. So there is never more than one tap on its way, never more than about 60 a second, the number on
       the button is redrawn a few times a second at most, and if the phone falls behind the taps slow down until it recovers. */
    static final int MIN_GAP = 16;
    private static final int MAX_REST = 250;
    private int rest;
    private long shownAt;

    private final BroadcastReceiver screenOff = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { stop(); }
    };

    // ------------------------------------------------------------ life cycle
    @Override protected void onServiceConnected() {
        instance = this;
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        prefs = new Prefs(this);
        registerReceiver(screenOff, new IntentFilter(Intent.ACTION_SCREEN_OFF));
        show();
        changed();
    }

    /** Tells the open settings page, if there is one, to update its ON/OFF status. */
    static Runnable onChange;
    private static void changed() { if (onChange != null) onChange.run(); }

    @Override public void onAccessibilityEvent(AccessibilityEvent e) { }
    @Override public void onInterrupt() { stop(); }

    @Override public boolean onUnbind(Intent i) {
        if (instance == this) {
            hide();
            try { unregisterReceiver(screenOff); } catch (IllegalArgumentException ignored) { }
            instance = null;
            changed();
        }
        return super.onUnbind(i);
    }

    /** Volume Down is the emergency stop. It only does this while tapping. */
    private boolean stopping;
    @Override protected boolean onKeyEvent(KeyEvent e) {
        if (e.getKeyCode() != KeyEvent.KEYCODE_VOLUME_DOWN) return false;
        if (e.getAction() == KeyEvent.ACTION_DOWN) {
            if (running) { stop(); stopping = true; }
            return stopping;
        }
        stopping = false;
        return false;              // always let the release through: if a slow phone saw only the press, the volume would keep dropping
    }

    /** Turning the phone moves everything, so stop and bring the controls back on screen. */
    @Override public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        if (panel == null) return;
        stop();
        main.post(() -> {
            if (panel == null) return;
            Point now = screen();
            refit(panel, panelLp, now);
            if (pad != null) refit(pad, padLp, now);
            for (Target t : circles()) refit(t.view, t.lp, now);
            size = now;
        });
    }

    /** Keeps a window at the same relative spot, so what sat on the right edge stays on the right edge. */
    private void refit(View v, WindowManager.LayoutParams lp, Point now) {
        int w = v.getWidth(), h = v.getHeight();
        lp.x = Math.round(lp.x * (now.x - w) / (float) Math.max(1, size.x - w));
        lp.y = Math.round(lp.y * (now.y - h) / (float) Math.max(1, size.y - h));
        clampToScreen(lp, w, h);
        wm.updateViewLayout(v, lp);
    }

    // ------------------------------------------------------------ floating windows
    private Point size;                 // the screen size the windows are laid out for
    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private Point screen() {
        Point p = new Point();
        wm.getDefaultDisplay().getRealSize(p);
        return p;
    }

    private void clampToScreen(WindowManager.LayoutParams lp, int w, int h) {
        Point s = screen();
        lp.x = Prefs.clamp(lp.x, 0, Math.max(0, s.x - w));
        lp.y = Prefs.clamp(lp.y, 0, Math.max(0, s.y - h));
    }

    private WindowManager.LayoutParams window(int w, int h) {
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(w, h, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.LEFT;
        if (Build.VERSION.SDK_INT >= 28) lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        return lp;
    }

    private GradientDrawable shape(int color, float radius, int stroke) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(radius));
        if (stroke != 0) g.setStroke(dp(2), stroke);
        return g;
    }

    private TextView button(String text, String what, int color) {
        TextView b = new TextView(this);
        b.setText(text);
        b.setContentDescription(what);
        b.setTextColor(color == GOLD ? BLACK : GOLD);
        b.setTextSize(18);
        b.setGravity(Gravity.CENTER);
        b.setBackground(shape(color, 12, 0));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(52), dp(44));
        lp.setMargins(0, dp(3), 0, dp(3));
        b.setLayoutParams(lp);
        return b;
    }

    boolean isShowing() { return panel != null; }

    void show() {
        if (panel != null) return;
        size = screen();
        panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setGravity(Gravity.CENTER_HORIZONTAL);
        panel.setPadding(dp(6), dp(4), dp(6), dp(6));
        panel.setBackground(shape(DARK, 16, GOLD));
        counter = new TextView(this);
        counter.setText("\u2261");
        counter.setContentDescription("Drag to move");
        counter.setTextColor(GOLD);
        counter.setTextSize(14);
        counter.setGravity(Gravity.CENTER);
        counter.setLayoutParams(new LinearLayout.LayoutParams(dp(52), dp(28)));
        play = button("\u25B6\uFE0E", "Start", GOLD);
        TextView add = button("+", "Add a target", BUTTON), remove = button("\u2212", "Remove the last target", BUTTON),
                gear = button("\u2699\uFE0E", "Settings", BUTTON), game = button("\u271C", "Game Mode", BUTTON), close = button("\u2715", "Hide", BUTTON);
        // Act as the finger lands: a tap being sent at the same moment can cancel the rest of a press.
        play.setOnTouchListener((v, e) -> {
            if (e.getActionMasked() == MotionEvent.ACTION_DOWN) { if (running) stop(); else start(); }
            return true;
        });
        add.setOnClickListener(v -> addTarget());
        remove.setOnClickListener(v -> { if (targets.size() > 1) wm.removeView(targets.remove(targets.size() - 1).view); });
        gear.setOnClickListener(v -> startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)));
        game.setOnClickListener(v -> toggleGame());
        game.setVisibility(Build.VERSION.SDK_INT >= 26 ? View.VISIBLE : View.GONE);
        close.setOnClickListener(v -> hide());
        editButtons = Build.VERSION.SDK_INT >= 26 ? new View[]{add, remove, game, gear, close} : new View[]{add, remove, gear, close};
        panel.addView(counter);
        panel.addView(play);
        for (View b : editButtons) panel.addView(b);
        panelLp = window(WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT);
        panelLp.x = screen().x - dp(74);
        panelLp.y = Math.max(0, Math.min(screen().y / 4, screen().y - dp(345)));
        panelLp.flags |= WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH;
        panel.setOnTouchListener((v, e) -> { if (e.getActionMasked() == MotionEvent.ACTION_OUTSIDE) playerTouched(e); return false; });
        wm.addView(panel, panelLp);
        draggable(counter, panel, panelLp);
        addTarget();
    }

    void hide() {
        stop();
        if (panel == null) return;
        closeGame();
        for (Target t : targets) wm.removeView(t.view);
        targets.clear();
        wm.removeView(panel);
        panel = null;
        changed();
    }

    private void addTarget() {
        if (running) return;
        if (targets.size() >= MAX_TARGETS) { toast("That's the most targets you can have"); return; }
        Target t = new Target();
        t.view = new TextView(this);
        t.view.setText(String.valueOf(targets.size() + 1));
        t.view.setContentDescription("Target " + (targets.size() + 1));
        t.view.setTextColor(GOLD);
        t.view.setTextSize(18);
        t.view.setGravity(Gravity.CENTER);
        t.view.setShadowLayer(4, 0, 0, 0xFF000000);
        t.view.setBackground(shape(0x99000000, 26, GOLD));
        t.lp = window(dp(52), dp(52));
        Point s = screen();
        int n = targets.size();
        t.lp.x = s.x / 2 - dp(26) + dp(30) * (n % 4);
        t.lp.y = s.y / 2 - dp(26) + dp(58) * (n % 5);
        clampToScreen(t.lp, t.lp.width, t.lp.height);
        wm.addView(t.view, t.lp);
        draggable(t.view, t.view, t.lp);
        targets.add(t);
    }

    private Target circle(String label, int size, int wide, float cx, float cy) {
        Target t = new Target();
        t.view = new TextView(this);
        t.view.setText(label);
        t.view.setContentDescription(label);
        t.view.setTextColor(GOLD);
        t.view.setTextSize(size);
        t.view.setGravity(Gravity.CENTER);
        t.view.setBackground(shape(0x99000000, wide / 2f, GOLD));
        t.lp = window(dp(wide), dp(wide));
        t.lp.x = Math.round(cx) - dp(wide) / 2;
        t.lp.y = Math.round(cy) - dp(wide) / 2;
        clampToScreen(t.lp, t.lp.width, t.lp.height);
        wm.addView(t.view, t.lp);
        draggable(t.view, t.view, t.lp);
        return t;
    }

    private List<Target> circles() {
        List<Target> all = new ArrayList<>(targets);
        if (pad != null) { all.add(stick); all.add(look); }
        return all;
    }

    private void draggable(View handle, View window, WindowManager.LayoutParams lp) {
        handle.setOnTouchListener(new View.OnTouchListener() {
            float dx, dy;
            @Override public boolean onTouch(View v, MotionEvent e) {
                if (e.getActionMasked() == MotionEvent.ACTION_DOWN) { dx = lp.x - e.getRawX(); dy = lp.y - e.getRawY(); }
                else if (e.getActionMasked() == MotionEvent.ACTION_MOVE) {
                    lp.x = Math.round(e.getRawX() + dx);
                    lp.y = Math.round(e.getRawY() + dy);
                    clampToScreen(lp, window.getWidth(), window.getHeight());
                    wm.updateViewLayout(window, lp);
                }
                return true;
            }
        });
    }

    private void toast(String s) { Toast.makeText(this, s, Toast.LENGTH_SHORT).show(); }

    // ------------------------------------------------------------ tapping
    private static final int SWIPE_MS = 250, SWIPE_GAP = 700;
    private boolean swipe;
    private long quietUntil;

    /* Android lets only one of them touch the screen, the player or a service: a tap sent now would knock the player's finger off.
       So as soon as a real finger lands on the game, the taps wait. Android doesn't say when that finger lifts, hence a set time. */
    private void playerTouched(MotionEvent e) {
        if (!running || e.getDeviceId() < 0) return;            // the app's own taps have no device
        quietUntil = SystemClock.uptimeMillis() + prefs.touchPause();
    }

    /** True while the player's own finger has the screen; comes back when the wait is over. */
    private boolean waitForPlayer() {
        long left = quietUntil - SystemClock.uptimeMillis();
        if (left <= 0) return false;
        held = null;                    // that finger also knocked the joystick loose, so press it afresh afterwards
        schedule(left);
        return true;
    }

    boolean isRunning() { return running; }

    private void start() {
        if (running || targets.isEmpty()) return;
        running = true;
        next = taps = failures = 0;
        interval = prefs.interval();
        hold = Math.min(prefs.hold(), Math.max(1, interval - 4));
        if (interval < MIN_GAP) hold = Math.min(prefs.hold(), 8);
        rest = 0;
        shownAt = 0;
        maxTaps = prefs.maxTaps();
        look();
        run++;
        held = null;
        nextTap = quietUntil = 0;
        swipe = prefs.swipe();
        if (swipe) interval = Math.max(interval, SWIPE_GAP);
        schedule(350);      // let the finger leave the screen and the targets become see-through to taps
    }

    void stop() {
        if (!running) return;
        running = false;
        main.removeCallbacks(loop);
        letGo();
        run++;
        walkX = walkY = lookX = lookY = 0;
        padHeld = false;
        look();
    }

    private void look() {
        play.setText(running ? "\u25A0" : "\u25B6\uFE0E");
        play.setContentDescription(running ? "Stop" : "Start");
        play.setBackground(shape(running ? RED : GOLD, 12, 0));
        play.setTextColor(running ? 0xFFFFFFFF : BLACK);
        counter.setText(running ? String.valueOf(taps) : taps > 0 ? String.valueOf(taps) : "\u2261");
        // Long waits need the screen to stay on, or the phone would lock and stop the taps.
        if (running) panelLp.flags |= WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON;
        else panelLp.flags &= ~WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON;
        wm.updateViewLayout(panel, panelLp);
        for (View b : editButtons) b.setVisibility(running ? View.GONE : View.VISIBLE);
        if (knob != null) knob.invalidate();
        for (Target t : circles()) {
            if (running) t.lp.flags |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
            else t.lp.flags &= ~WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
            t.view.setAlpha(running ? .45f : 1f);
            wm.updateViewLayout(t.view, t.lp);
        }
    }

    private void tap(int id) {
        if (!running || id != run || waitForPlayer()) return;
        Target t = targets.get(next % targets.size());
        t.view.getLocationOnScreen(loc);
        float x = loc[0] + t.view.getWidth() / 2f, y = loc[1] + t.view.getHeight() / 2f;
        panel.getLocationOnScreen(loc);
        if (x >= loc[0] && x < loc[0] + panel.getWidth() && y >= loc[1] && y < loc[1] + panel.getHeight()) {
            stop();
            toast("Target " + (next % targets.size() + 1) + " is under the buttons. Move it first.");
            return;
        }
        Path path = new Path();
        path.moveTo(x, y);
        if (swipe) path.lineTo(x, Math.max(dp(40), y - screen().y * .45f));
        final int press = swipe ? SWIPE_MS : hold;
        long began = SystemClock.uptimeMillis();
        GestureDescription g = new GestureDescription.Builder().addStroke(new GestureDescription.StrokeDescription(path, 0, press)).build();
        boolean sent = dispatchGesture(g, new GestureResultCallback() {
            @Override public void onCompleted(GestureDescription d) {
                if (!running || id != run) return;
                failures = 0;
                taps++;
                next++;
                long now = SystemClock.uptimeMillis(), took = now - began;
                if (now - shownAt > 200) { counter.setText(String.valueOf(taps)); shownAt = now; }
                if (maxTaps > 0 && taps >= maxTaps) { stop(); return; }
                rest = took > press + 60 ? Math.min(MAX_REST, rest + 10) : Math.max(0, rest - 2);
                schedule(Math.max(4 + rest, Math.max(interval, MIN_GAP) - took));
            }
            /** Your own finger on the screen cancels a tap: wait a moment, then carry on. */
            @Override public void onCancelled(GestureDescription d) { if (running && id == run) schedule(prefs.touchPause()); }
        }, main);
        if (!sent) {
            if (++failures >= 5) { stop(); toast("Android blocked the taps here"); }
            else schedule(300);
        }
    }

    // ------------------------------------------------------------ Game Mode
    private void toggleGame() {
        if (running) return;
        if (pad != null) { closeGame(); return; }
        pad = new LinearLayout(this);
        pad.setOrientation(LinearLayout.VERTICAL);
        pad.setGravity(Gravity.CENTER_HORIZONTAL);
        pad.setPadding(dp(6), 0, dp(6), dp(6));
        pad.setBackground(shape(DARK, 16, GOLD));
        TextView grip = new TextView(this);
        grip.setText("\u2261 FLICK TO WALK");
        grip.setTextColor(GOLD);
        grip.setTextSize(12);
        grip.setGravity(Gravity.CENTER);
        pad.addView(grip, new LinearLayout.LayoutParams(dp(138), dp(26)));
        knob = new Stick();
        knob.setContentDescription("Walk: flick and let go. Tap the middle to stand still");
        pad.addView(knob, new LinearLayout.LayoutParams(dp(138), dp(138)));
        TextView swipePad = button("SWIPE TO LOOK", "Look: swipe and let go", BUTTON);
        swipePad.setTextSize(12);
        swipePad.setOnTouchListener(new View.OnTouchListener() {
            float x, y;
            @Override public boolean onTouch(View v, MotionEvent e) {
                int a = e.getActionMasked();
                if (a == MotionEvent.ACTION_DOWN) { x = e.getRawX(); y = e.getRawY(); padHeld = running; }
                else if (a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL) {
                    lookX += (e.getRawX() - x) * 1.8f;
                    lookY += (e.getRawY() - y) * 1.8f;
                    padLifted();
                }
                return true;
            }
        });
        LinearLayout.LayoutParams sw = new LinearLayout.LayoutParams(dp(138), dp(84));
        sw.topMargin = dp(4);
        pad.addView(swipePad, sw);
        padLp = window(WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT);
        padLp.x = dp(8);
        padLp.y = dp(40);
        wm.addView(pad, padLp);
        draggable(grip, pad, padLp);
        Point s = screen();
        stick = circle("MOVE", 10, 64, s.x * .17f, s.y * .75f);
        look = circle("LOOK", 10, 64, s.x * .62f, s.y * .4f);
        look();
    }

    private void closeGame() {
        if (pad == null) return;
        wm.removeView(pad);
        wm.removeView(stick.view);
        wm.removeView(look.view);
        pad = null;
        knob = null;
        stick = look = null;
    }

    /** The finger is off the pad: carry on tapping, now with the new direction or camera swipe. */
    private void padLifted() {
        padHeld = false;
        quietUntil = 0;
        held = null;
        if (running) schedule(30); else if (walkX != 0 || walkY != 0 || lookX != 0 || lookY != 0) start();
    }

    /** Flick it and let go, and it stays pushed that way. Tap the middle to stand still. */
    private final class Stick extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        Stick() { super(ClickService.this); }

        @Override public boolean onTouchEvent(MotionEvent e) {
            int a = e.getActionMasked();
            if (a == MotionEvent.ACTION_DOWN) padHeld = running;
            float r = getWidth() / 2f, dx = (e.getX() - r) / (r * .7f), dy = (e.getY() - r) / (r * .7f), far = (float) Math.hypot(dx, dy);
            if (far < .3f) walkX = walkY = 0;
            else { walkX = dx / far; walkY = dy / far; }          // always a full push, so you run and don't creep
            invalidate();
            if (a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL) padLifted();
            return true;
        }

        @Override protected void onDraw(Canvas c) {
            float r = getWidth() / 2f;
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(BUTTON);
            c.drawCircle(r, r, r - dp(3), paint);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(dp(2));
            paint.setColor(GOLD);
            c.drawCircle(r, r, r - dp(3), paint);
            paint.setAlpha(90);
            c.drawCircle(r, r, r * .22f, paint);
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(GOLD);
            c.drawCircle(r + walkX * r * .55f, r + walkY * r * .55f, r * .28f, paint);
        }
    }

    private boolean covered(View w, float x, float y) {
        if (w == null) return false;
        w.getLocationOnScreen(loc);
        return x >= loc[0] && x < loc[0] + w.getWidth() && y >= loc[1] && y < loc[1] + w.getHeight();
    }

    private float[] middle(Target t) {
        t.view.getLocationOnScreen(loc);
        return new float[]{loc[0] + t.view.getWidth() / 2f, loc[1] + t.view.getHeight() / 2f};
    }

    private static Path point(float x, float y) { Path p = new Path(); p.moveTo(x, y); return p; }

    /** A short slice of play: the joystick held, any camera turn, and every tap that is due, all in one gesture. */
    private void segment(int id) {
        if (!running || id != run || padHeld || waitForPlayer()) return;
        for (Target t : targets) {
            float[] m = middle(t);
            if (covered(panel, m[0], m[1]) || covered(pad, m[0], m[1])) { stop(); toast("A target is under the buttons. Move it first."); return; }
        }
        float[] s = middle(stick), l = middle(look);
        if (covered(pad, s[0], s[1]) || covered(panel, s[0], s[1]) || covered(pad, l[0], l[1]) || covered(panel, l[0], l[1])) { stop(); toast("MOVE or LOOK is under the buttons. Move it first."); return; }
        long now = SystemClock.uptimeMillis();
        int press = Math.min(hold, 500), length = Math.max(SEGMENT, press + 20), gap = Math.max(Math.max(interval, MIN_GAP), press + 4) + rest;
        if (nextTap < now + 10) nextTap = now + 10;       // never at the very moment the joystick is handed over
        boolean walking = walkX != 0 || walkY != 0, turning = Math.hypot(lookX, lookY) >= dp(6);
        if (!walking && held == null && !turning && nextTap > now + length) { schedule(Math.min(nextTap - now, 1000)); return; }

        GestureDescription.Builder g = new GestureDescription.Builder();
        int strokes = 0;
        GestureDescription.StrokeDescription holding = null;
        float hx = heldX, hy = heldY;
        if (walking) {
            hx = Math.max(0, s[0] + walkX * dp(56));
            hy = Math.max(0, s[1] + walkY * dp(56));
            Path p = held == null ? point(s[0], s[1]) : point(heldX, heldY);
            if (held == null || Math.abs(hx - heldX) > 1 || Math.abs(hy - heldY) > 1) p.lineTo(hx, hy);
            // Android only accepts a handover from the exact point it last used, so ask it where the path ends.
            PathMeasure m = new PathMeasure(p, false);
            float[] end = {hx, hy};
            if (m.getLength() > 0) m.getPosTan(m.getLength(), end, null);
            hx = end[0];
            hy = end[1];
            holding = held == null ? new GestureDescription.StrokeDescription(p, 0, length, true) : held.continueStroke(p, 0, length, true);
            g.addStroke(holding);
            strokes++;
        } else if (held != null) { g.addStroke(held.continueStroke(point(heldX, heldY), 0, 5, false)); strokes++; }
        /* A tap must never start in the same millisecond another press ends: Android (seen on 14) then sends a malformed touch that
           can crash the app underneath. The joystick is let go at 5 ms, taps start at 10 ms or later, and the turn ends on its own. */
        int turnEnd = turning ? length - 10 : -1;
        if (turning) {
            Point edge = screen();
            Path p = point(l[0], l[1]);
            p.lineTo(Math.max(1, Math.min(edge.x - 1, l[0] + lookX)), Math.max(1, Math.min(edge.y - 1, l[1] + lookY)));
            g.addStroke(new GestureDescription.StrokeDescription(p, 0, turnEnd));
            strokes++;
        }
        int due = 0;
        long at = nextTap;
        int limit = maxTaps > 0 ? maxTaps - taps : Integer.MAX_VALUE;
        while (at - now + press <= length && strokes < GestureDescription.getMaxStrokeCount() && due < limit) {
            if (at - now == turnEnd) { at++; continue; }
            float[] m = middle(targets.get((next + due) % targets.size()));
            g.addStroke(new GestureDescription.StrokeDescription(point(m[0], m[1]), at - now, press));
            strokes++;
            due++;
            at += gap;
        }
        if (strokes == 0) { schedule(Math.max(10, nextTap - now)); return; }
        final int sentTaps = due;
        final long following = at;
        final float ex = hx, ey = hy;
        final GestureDescription.StrokeDescription holdingNow = holding;
        held = holding;                            // known from the start, so stopping half way still lets go of the joystick
        heldX = ex;
        heldY = ey;
        lookX = lookY = 0;
        boolean sent = dispatchGesture(g.build(), new GestureResultCallback() {
            @Override public void onCompleted(GestureDescription d) {
                if (!running || id != run) return;
                failures = 0;
                held = holdingNow;
                taps += sentTaps;
                next += sentTaps;
                nextTap = following;
                long end = SystemClock.uptimeMillis();
                if (end - shownAt > 200) { counter.setText(String.valueOf(taps)); shownAt = end; }
                if (maxTaps > 0 && taps >= maxTaps) { stop(); return; }
                rest = end - now > length + 60 ? Math.min(MAX_REST, rest + 10) : Math.max(0, rest - 2);
                schedule(0);
            }
            @Override public void onCancelled(GestureDescription d) {
                held = null;
                if (running && id == run && !padHeld) schedule(prefs.touchPause());
            }
        }, main);
        if (!sent) { held = null; if (++failures >= 5) { stop(); toast("Android blocked the taps here"); } else schedule(300); }
    }

    /** Lifts the joystick if it is being held. */
    private void letGo() {
        if (held == null) return;
        GestureDescription.StrokeDescription end = held.continueStroke(point(heldX, heldY), 0, 1, false);
        held = null;
        dispatchGesture(new GestureDescription.Builder().addStroke(end).build(), null, null);
    }
}
