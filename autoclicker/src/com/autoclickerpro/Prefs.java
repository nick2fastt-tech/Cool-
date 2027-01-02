package com.autoclickerpro;

import android.content.Context;
import android.content.SharedPreferences;

/** The saved settings, always kept inside safe limits. */
final class Prefs {
    static final int MIN_INTERVAL = 1, MAX_INTERVAL = 86_400_000, MIN_HOLD = 1, MAX_HOLD = 10_000;
    private final SharedPreferences p;

    Prefs(Context c) { p = c.getSharedPreferences("clicker", Context.MODE_PRIVATE); }

    static int clamp(long v, int lo, int hi) { return (int) Math.max(lo, Math.min(hi, v)); }

    /** Milliseconds in each unit: ms, seconds, minutes. */
    static final int[] UNIT_MS = {1, 1000, 60_000};

    int unit() { return clamp(p.getInt("unit", 0), 0, 2); }
    String amount() { return p.getString("amount", "100"); }
    void speed(String amount, int unit) { p.edit().putString("amount", amount).putInt("unit", unit).apply(); }

    /** The time between taps in milliseconds. */
    int interval() {
        try { return clamp(Math.round(Double.parseDouble(amount()) * UNIT_MS[unit()]), MIN_INTERVAL, MAX_INTERVAL); }
        catch (NumberFormatException e) { return 100; }
    }

    int hold() { return p.getInt("hold", 20); }
    /** 0 means keep going until stopped. */
    int maxTaps() { return p.getInt("max", 0); }

    /** How long to wait after your own finger touches the screen. */
    int touchPause() { return p.getInt("pause", 1500); }
    void touchPause(long v) { p.edit().putInt("pause", clamp(v, 50, 10_000)).apply(); }

    /** Swipe up instead of tapping, to scroll a feed. */
    boolean swipe() { return p.getBoolean("swipe", false); }
    void swipe(boolean v) { p.edit().putBoolean("swipe", v).apply(); }

    void hold(long v) { p.edit().putInt("hold", clamp(v, MIN_HOLD, MAX_HOLD)).apply(); }
    void maxTaps(long v) { p.edit().putInt("max", clamp(v, 0, 100_000_000)).apply(); }
}
