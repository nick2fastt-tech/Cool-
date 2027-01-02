package com.autoclickerpro;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.res.Configuration;
import android.graphics.Path;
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
    }

    @Override public void onAccessibilityEvent(AccessibilityEvent e) { }
    @Override public void onInterrupt() { stop(); }

    @Override public boolean onUnbind(Intent i) {
        if (instance == this) {
            hide();
            try { unregisterReceiver(screenOff); } catch (IllegalArgumentException ignored) { }
            instance = null;
        }
        return super.onUnbind(i);
    }

    /** Volume Down is the emergency stop. It only does this while tapping. */
    private boolean swallowUp;
    @Override protected boolean onKeyEvent(KeyEvent e) {
        if (e.getKeyCode() != KeyEvent.KEYCODE_VOLUME_DOWN) return false;
        if (e.getAction() == KeyEvent.ACTION_DOWN && running) { stop(); swallowUp = true; return true; }
        if (swallowUp) { if (e.getAction() == KeyEvent.ACTION_UP) swallowUp = false; return true; }
        return false;
    }

    /** Turning the phone moves everything, so stop and bring the controls back on screen. */
    @Override public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        if (panel == null) return;
        stop();
        main.post(() -> {
            if (panel == null) return;
            clampToScreen(panelLp, panel.getWidth(), panel.getHeight());
            wm.updateViewLayout(panel, panelLp);
            for (Target t : targets) { clampToScreen(t.lp, t.lp.width, t.lp.height); wm.updateViewLayout(t.view, t.lp); }
        });
    }

    // ------------------------------------------------------------ floating windows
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
                gear = button("\u2699\uFE0E", "Settings", BUTTON), close = button("\u2715", "Hide", BUTTON);
        // Act as the finger lands: a tap being sent at the same moment can cancel the rest of a press.
        play.setOnTouchListener((v, e) -> {
            if (e.getActionMasked() == MotionEvent.ACTION_DOWN) { if (running) stop(); else start(); }
            return true;
        });
        add.setOnClickListener(v -> addTarget());
        remove.setOnClickListener(v -> { if (targets.size() > 1) wm.removeView(targets.remove(targets.size() - 1).view); });
        gear.setOnClickListener(v -> startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)));
        close.setOnClickListener(v -> hide());
        editButtons = new View[]{add, remove, gear, close};
        panel.addView(counter);
        panel.addView(play);
        for (View b : editButtons) panel.addView(b);
        panelLp = window(WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT);
        panelLp.x = dp(8);
        panelLp.y = screen().y / 4;
        wm.addView(panel, panelLp);
        draggable(counter, panel, panelLp);
        addTarget();
    }

    void hide() {
        stop();
        if (panel == null) return;
        for (Target t : targets) wm.removeView(t.view);
        targets.clear();
        wm.removeView(panel);
        panel = null;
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
        int id = ++run;
        main.postDelayed(() -> tap(id), 350);      // let the finger leave the screen and the targets become see-through to taps
    }

    void stop() {
        if (!running) return;
        running = false;
        run++;
        look();
    }

    private void look() {
        play.setText(running ? "\u25A0" : "\u25B6\uFE0E");
        play.setContentDescription(running ? "Stop" : "Start");
        play.setBackground(shape(running ? RED : GOLD, 12, 0));
        play.setTextColor(running ? 0xFFFFFFFF : BLACK);
        counter.setText(running ? "0" : taps > 0 ? String.valueOf(taps) : "\u2261");
        // Long waits need the screen to stay on, or the phone would lock and stop the taps.
        if (running) panelLp.flags |= WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON;
        else panelLp.flags &= ~WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON;
        wm.updateViewLayout(panel, panelLp);
        for (View b : editButtons) b.setVisibility(running ? View.GONE : View.VISIBLE);
        for (Target t : targets) {
            if (running) t.lp.flags |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
            else t.lp.flags &= ~WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
            t.view.setAlpha(running ? .45f : 1f);
            wm.updateViewLayout(t.view, t.lp);
        }
    }

    private void tap(int id) {
        if (!running || id != run) return;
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
        long began = SystemClock.uptimeMillis();
        GestureDescription g = new GestureDescription.Builder().addStroke(new GestureDescription.StrokeDescription(path, 0, hold)).build();
        boolean sent = dispatchGesture(g, new GestureResultCallback() {
            @Override public void onCompleted(GestureDescription d) {
                if (!running || id != run) return;
                failures = 0;
                taps++;
                next++;
                long now = SystemClock.uptimeMillis(), took = now - began;
                if (now - shownAt > 200) { counter.setText(String.valueOf(taps)); shownAt = now; }
                if (maxTaps > 0 && taps >= maxTaps) { stop(); return; }
                rest = took > hold + 60 ? Math.min(MAX_REST, rest + 10) : Math.max(0, rest - 2);
                main.postDelayed(() -> tap(id), Math.max(4 + rest, Math.max(interval, MIN_GAP) - took));
            }
            /** Your own finger on the screen cancels a tap: wait a moment, then carry on. */
            @Override public void onCancelled(GestureDescription d) { main.postDelayed(() -> tap(id), 300); }
        }, main);
        if (!sent) {
            if (++failures >= 5) { stop(); toast("Android blocked the taps here"); }
            else main.postDelayed(() -> tap(id), 300);
        }
    }
}
