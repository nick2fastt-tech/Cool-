package com.autoclickerpro;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.Settings;
import android.text.Editable;
import android.text.InputFilter;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.function.Consumer;
import java.util.function.LongConsumer;

/** Setup, speed settings and a place to try it out. */
public class MainActivity extends Activity {
    private static final int GOLD = 0xFFFFC93C, CARD = 0xFF121212, DARK = 0xFF242424, GREY = 0xFFC8C2B0, WHITE = 0xFFFFFFFF;
    private LinearLayout page, setup;
    private TextView status, floating, rate;
    private EditText every;
    private final TextView[] units = new TextView[3], actions = new TextView[2];
    private Prefs prefs;
    private int tries;
    private long first;

    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        prefs = new Prefs(this);
        page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setPadding(dp(18), dp(22), dp(18), dp(30));
        TextView logo = text("ACP", 54, GOLD, true);
        logo.setLetterSpacing(.12f);
        page.addView(logo);
        page.addView(text("Auto Clicker Pro", 20, GOLD, true));
        status = text("", 16, GREY, true);
        page.addView(status);

        setup = card("Turn it on");
        setup.addView(text("1. Tap the button below.\n2. Find Auto Clicker Pro (it may be under \"Installed apps\" or \"Downloaded apps\").\n3. Switch it on and tap Allow.", 15, GREY, false));
        setup.addView(button("OPEN ACCESSIBILITY SETTINGS", GOLD, v -> startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))));
        if (Build.VERSION.SDK_INT >= 33) {
            setup.addView(text("Does it say \"Restricted setting\"? Open App info, tap the \u22EE in the top corner, tap \"Allow restricted settings\", then try again.", 15, GREY, false));
            setup.addView(button("OPEN APP INFO", DARK, v -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null)))));
        }

        floating = button("", GOLD, v -> {
            ClickService s = ClickService.instance;
            if (s == null) return;
            if (s.isShowing()) s.hide(); else s.show();
            refresh();
        });
        page.addView(floating);

        LinearLayout what = card("What it does");
        LinearLayout kind = new LinearLayout(this);
        String[] kinds = {"Tap", "Swipe up"};
        for (int i = 0; i < 2; i++) {
            final boolean sw = i == 1;
            actions[i] = button(kinds[i], DARK, v -> { prefs.swipe(sw); refresh(); });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, dp(44), 1);
            lp.setMargins(dp(3), dp(4), dp(3), dp(4));
            kind.addView(actions[i], lp);
        }
        what.addView(kind);
        what.addView(text("Tap works in games and apps. Swipe up goes to the next video in TikTok: set the time below to a few seconds.", 14, GREY, false));

        LinearLayout speed = card("Speed");
        speed.addView(text("Time between taps", 15, GREY, false));
        every = field("Time between taps", prefs.amount(), InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        onEdit(every, s -> { prefs.speed(s, prefs.unit()); refresh(); });
        speed.addView(every);
        LinearLayout pick = new LinearLayout(this);
        String[] names = {"Millisec", "Seconds", "Minutes"};
        for (int i = 0; i < 3; i++) {
            final int u = i;
            units[i] = button(names[i], DARK, v -> { prefs.speed(every.getText().toString(), u); refresh(); });
            units[i].setTextSize(12);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, dp(44), 1);
            lp.setMargins(dp(3), dp(4), dp(3), dp(4));
            pick.addView(units[i], lp);
        }
        speed.addView(pick);
        rate = text("", 14, GREY, false);
        speed.addView(rate);
        speed.addView(text("Quick picks (taps per second)", 15, GREY, false));
        LinearLayout row = new LinearLayout(this);
        int[][] presets = {{1000, 1}, {200, 5}, {100, 10}, {50, 20}, {1, 0}};
        for (int[] p : presets) {
            TextView t = button(p[1] == 0 ? "MAX" : String.valueOf(p[1]), DARK, v -> { prefs.speed(String.valueOf(p[0]), 0); every.setText(String.valueOf(p[0])); refresh(); });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, dp(44), 1);
            lp.setMargins(dp(3), dp(8), dp(3), 0);
            row.addView(t, lp);
        }
        speed.addView(row);
        number(speed, "How long each tap is held (ms)", prefs.hold(), prefs::hold);
        number(speed, "Stop after this many taps (0 = never)", prefs.maxTaps(), prefs::maxTaps);
        number(speed, "Wait when I touch the game (ms)", prefs.touchPause(), prefs::touchPause);

        LinearLayout test = card("Try it here");
        TextView pad = button("TAP AREA", DARK, null);
        pad.setLayoutParams(new LinearLayout.LayoutParams(-1, dp(150)));
        pad.setContentDescription("Tap area");
        pad.setOnClickListener(v -> {
            long now = SystemClock.uptimeMillis();
            if (tries == 0) first = now;
            tries++;
            double sec = (now - first) / 1000.0;
            pad.setText(tries + " taps" + (sec > .5 ? String.format("\n%.1f per second", (tries - 1) / sec) : ""));
        });
        test.addView(pad);
        test.addView(button("RESET", DARK, v -> { tries = 0; pad.setText("TAP AREA"); }));

        LinearLayout game = card("Roblox and other games");
        game.addView(text("Walk and look around while it keeps clicking.\n\n1. Open your game, then tap \u271C on the floating buttons.\n2. Drag the MOVE circle onto the game's joystick, and the LOOK circle onto an empty spot that turns the camera.\n3. Put circle 1 on what you want clicked and press \u25B6.\n4. WALK: flick the gold stick and let go. You keep walking that way. Tap its middle to stand still.\n5. LOOK: swipe on SWIPE TO LOOK and let go. The camera moves the same way.\n\nWhy not the game's own joystick? Android drops your finger whenever an auto clicker taps. If you do touch the game, the clicking waits for the time set above, then carries on.", 15, GREY, false));

        LinearLayout how = card("How to use it");
        how.addView(text("\u25B6  start      \u25A0  stop\n+  add a target      \u2212  remove one\n\u271C  Game Mode      \u2261  drag to move the buttons\n\nDrag the gold circles onto what you want tapped. With more than one, it taps them in order: 1, 2, 3...\n\nVolume Down stops it right away. So does locking your phone.\n\nSome games don't allow auto clickers and can ban accounts, so check the rules first.", 15, GREY, false));

        ScrollView sv = new ScrollView(this);
        sv.addView(page);
        setContentView(sv);
    }

    @Override protected void onResume() { super.onResume(); ClickService.onChange = this::refresh; refresh(); }
    @Override protected void onDestroy() { ClickService.onChange = null; super.onDestroy(); }
    @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); refresh(); }

    private void refresh() {
        ClickService s = ClickService.instance;
        status.setText(s == null ? "OFF: one step to go" : "ON and ready");
        status.setTextColor(s == null ? 0xFFFF6B5E : 0xFF4CD97B);
        setup.setVisibility(s == null ? View.VISIBLE : View.GONE);
        floating.setVisibility(s == null ? View.GONE : View.VISIBLE);
        floating.setText(s != null && s.isShowing() ? "HIDE FLOATING BUTTONS" : "SHOW FLOATING BUTTONS");
        page.setPadding(dp(18), dp(22), dp(s != null && s.isShowing() ? 84 : 18), dp(30));      // leave room for the floating buttons
        int ms = prefs.interval();
        if (ms < ClickService.MIN_GAP) rate.setText("Top speed: as fast as your phone can keep up, up to about 60 taps per second. Lag Guard stops it from slowing your phone down.");
        else if (ms < 1000) rate.setText("About " + Math.round(1000f / ms) + " taps per second");
        else if (ms < 60_000) rate.setText(String.format("One tap every %.4s seconds", ms / 1000f));
        else rate.setText(String.format("One tap every %.4s minutes. Your screen stays on while it runs.", ms / 60_000f));
        if (prefs.swipe() && ms < 1000) rate.setText("Swipes need at least 0.7 seconds each. For videos, try 5 seconds or more.");
        for (int i = 0; i < 2; i++) {
            boolean on = prefs.swipe() == (i == 1);
            actions[i].setBackground(shape(on ? GOLD : DARK));
            actions[i].setTextColor(on ? 0xFF000000 : GOLD);
            actions[i].setSelected(on);
        }
        for (int i = 0; i < 3; i++) {
            boolean on = prefs.unit() == i;
            units[i].setBackground(shape(on ? GOLD : DARK));
            units[i].setTextColor(on ? 0xFF000000 : GOLD);
            units[i].setSelected(on);
        }
    }

    // ------------------------------------------------------------ little view helpers
    private TextView text(String s, int size, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(size);
        t.setTextColor(color);
        t.setPadding(0, dp(4), 0, dp(4));
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private GradientDrawable shape(int color) { GradientDrawable g = new GradientDrawable(); g.setColor(color); g.setCornerRadius(dp(14)); return g; }

    private TextView button(String s, int color, View.OnClickListener l) {
        TextView t = text(s, 15, color == GOLD ? 0xFF000000 : GOLD, true);
        t.setGravity(Gravity.CENTER);
        t.setBackground(shape(color));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, dp(52));
        lp.setMargins(0, dp(10), 0, 0);
        t.setLayoutParams(lp);
        if (l != null) t.setOnClickListener(l);
        return t;
    }

    private LinearLayout card(String title) {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setBackground(shape(CARD));
        c.setPadding(dp(16), dp(12), dp(16), dp(16));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.setMargins(0, dp(14), 0, 0);
        c.addView(text(title, 19, GOLD, true));
        page.addView(c, lp);
        return c;
    }

    private EditText number(LinearLayout in, String label, int value, LongConsumer save) {
        in.addView(text(label, 15, GREY, false));
        EditText e = field(label, String.valueOf(value), InputType.TYPE_CLASS_NUMBER);
        onEdit(e, s -> save.accept(Long.parseLong(s)));
        in.addView(e);
        return e;
    }

    private EditText field(String label, String value, int type) {
        EditText e = new EditText(this);
        e.setInputType(type);
        e.setFilters(new InputFilter[]{new InputFilter.LengthFilter(9)});
        e.setText(value);
        e.setContentDescription(label);
        e.setTextColor(WHITE);
        e.setTextSize(20);
        e.setSingleLine(true);
        return e;
    }

    private void onEdit(EditText e, Consumer<String> save) {
        e.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void afterTextChanged(Editable s) { if (s.toString().matches("\\d+\\.?\\d*|\\.\\d+")) save.accept(s.toString()); }
        });
    }
}
