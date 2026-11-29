package com.chembank12.chemistry;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

public class ChemBankWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_NEXT_CARD = "com.chembank12.chemistry.ACTION_NEXT_CARD";
    public static final String ACTION_PREV_CARD = "com.chembank12.chemistry.ACTION_PREV_CARD";
    public static final String ACTION_SHUFFLE_CARD = "com.chembank12.chemistry.ACTION_SHUFFLE_CARD";
    public static final String ACTION_TOGGLE_ANSWER = "com.chembank12.chemistry.ACTION_TOGGLE_ANSWER";
    public static final String ACTION_CYCLE_BRANCH = "com.chembank12.chemistry.ACTION_CYCLE_BRANCH";

    public static final String PREFS_NAME = "chembank_widget_prefs";
    private static final String KEY_INDEX = "card_index";
    private static final String KEY_BRANCH_MODE = "branch_mode";
    private static final String KEY_SHOW_ANSWER = "show_answer";
    public static final String KEY_DONE_COUNT = "done_count";
    public static final String KEY_FLAGGED_COUNT = "flagged_count";

    private static final Random RANDOM = new Random();
    private static List<Flashcard> cachedCards = null;

    static final class Flashcard {
        final String id;
        final String branch; // P, I, O
        final String chapter;
        final String topic;
        final int year;
        final int marks;
        final String questionType;
        final String question;
        final String answer;
        final String formula;

        Flashcard(String id, String branch, String chapter, String topic, int year, int marks,
                  String questionType, String question, String answer, String formula) {
            this.id = id;
            this.branch = branch;
            this.chapter = chapter;
            this.topic = topic;
            this.year = year;
            this.marks = marks;
            this.questionType = questionType;
            this.question = question;
            this.answer = answer;
            this.formula = formula;
        }
    }

    private static synchronized List<Flashcard> getDeck(Context context) {
        if (cachedCards != null && !cachedCards.isEmpty()) {
            return cachedCards;
        }
        List<Flashcard> list = new ArrayList<>();
        try (InputStream is = context.getAssets().open("widget-flashcards.json");
             BufferedReader reader = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) {
                sb.append(line);
            }
            JSONArray arr = new JSONArray(sb.toString());
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                list.add(new Flashcard(
                    o.optString("id", ""),
                    o.optString("b", "P"),
                    o.optString("c", "Chemistry"),
                    o.optString("t", "General"),
                    o.optInt("y", 2025),
                    o.optInt("m", 1),
                    o.optString("qt", "PYQ"),
                    o.optString("q", ""),
                    o.optString("a", ""),
                    o.optString("f", "")
                ));
            }
        } catch (Exception ignored) {
        }

        if (list.isEmpty()) {
            list.add(new Flashcard(
                "",
                "P",
                "Electrochemistry",
                "Nernst Equation",
                2025,
                3,
                "SA",
                "Write Nernst equation for a Daniel cell at 298 K.",
                "Ecell = E°cell - (0.0591 / 2) log([Zn2+]/[Cu2+])",
                "Ecell = E°cell - (0.0591/n) log Q"
            ));
        }
        cachedCards = list;
        return cachedCards;
    }

    private static List<Flashcard> filterByBranch(List<Flashcard> all, int branchMode) {
        if (branchMode == 0) return all;
        String target = branchMode == 1 ? "P" : (branchMode == 2 ? "I" : "O");
        List<Flashcard> filtered = new ArrayList<>();
        for (Flashcard c : all) {
            if (target.equals(c.branch)) {
                filtered.add(c);
            }
        }
        return filtered.isEmpty() ? all : filtered;
    }

    public static void refreshAllWidgets(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(context, ChemBankWidgetProvider.class));
        if (ids != null && ids.length > 0) {
            for (int id : ids) {
                updateAppWidget(context, mgr, id);
            }
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (action == null) return;

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        int branchMode = prefs.getInt(KEY_BRANCH_MODE, 0) % 4;
        List<Flashcard> pool = filterByBranch(getDeck(context), branchMode);
        int size = Math.max(1, pool.size());
        int idx = Math.abs(prefs.getInt(KEY_INDEX, 0)) % size;

        if (ACTION_NEXT_CARD.equals(action)) {
            idx = (idx + 1) % size;
            prefs.edit().putInt(KEY_INDEX, idx).putBoolean(KEY_SHOW_ANSWER, false).apply();
            refreshAllWidgets(context);
        } else if (ACTION_PREV_CARD.equals(action)) {
            idx = (idx - 1 + size) % size;
            prefs.edit().putInt(KEY_INDEX, idx).putBoolean(KEY_SHOW_ANSWER, false).apply();
            refreshAllWidgets(context);
        } else if (ACTION_SHUFFLE_CARD.equals(action)) {
            idx = size > 1 ? RANDOM.nextInt(size) : 0;
            prefs.edit().putInt(KEY_INDEX, idx).putBoolean(KEY_SHOW_ANSWER, false).apply();
            refreshAllWidgets(context);
        } else if (ACTION_TOGGLE_ANSWER.equals(action)) {
            boolean showAns = !prefs.getBoolean(KEY_SHOW_ANSWER, false);
            prefs.edit().putBoolean(KEY_SHOW_ANSWER, showAns).apply();
            refreshAllWidgets(context);
        } else if (ACTION_CYCLE_BRANCH.equals(action)) {
            int nextBranch = (branchMode + 1) % 4;
            prefs.edit()
                .putInt(KEY_BRANCH_MODE, nextBranch)
                .putInt(KEY_INDEX, 0)
                .putBoolean(KEY_SHOW_ANSWER, false)
                .apply();
            refreshAllWidgets(context);
        }
    }

    static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        int branchMode = Math.abs(prefs.getInt(KEY_BRANCH_MODE, 0)) % 4;
        boolean showAnswer = prefs.getBoolean(KEY_SHOW_ANSWER, false);
        int doneCount = prefs.getInt(KEY_DONE_COUNT, 0);
        int flaggedCount = prefs.getInt(KEY_FLAGGED_COUNT, 0);

        List<Flashcard> pool = filterByBranch(getDeck(context), branchMode);
        int size = Math.max(1, pool.size());
        int idx = Math.abs(prefs.getInt(KEY_INDEX, 0)) % size;
        Flashcard card = pool.get(idx);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.chembank_widget);

        String metaBadge = card.year + " · " + card.marks + "M " + card.questionType + " · #" + (idx + 1) + "/" + size;
        views.setTextViewText(R.id.widget_meta_badge, metaBadge);
        views.setTextViewText(R.id.widget_chapter_topic, card.chapter + " › " + card.topic);
        views.setTextViewText(R.id.widget_progress_badge, "✓ " + doneCount + " · ⚑ " + flaggedCount);

        // Branch filter pill styling
        if (branchMode == 1) {
            views.setTextViewText(R.id.widget_branch_pill, "PHYSICAL ↻");
            views.setInt(R.id.widget_branch_pill, "setBackgroundResource", R.drawable.widget_pill_phys);
        } else if (branchMode == 2) {
            views.setTextViewText(R.id.widget_branch_pill, "INORGANIC ↻");
            views.setInt(R.id.widget_branch_pill, "setBackgroundResource", R.drawable.widget_pill_inorg);
        } else if (branchMode == 3) {
            views.setTextViewText(R.id.widget_branch_pill, "ORGANIC ↻");
            views.setInt(R.id.widget_branch_pill, "setBackgroundResource", R.drawable.widget_pill_org);
        } else {
            views.setTextViewText(R.id.widget_branch_pill, "ALL BRANCHES ↻");
            views.setInt(R.id.widget_branch_pill, "setBackgroundResource", R.drawable.widget_pill_all);
        }

        // Flashcard Question vs Predefined Actual Answer state
        if (showAnswer) {
            views.setInt(R.id.widget_card_body, "setBackgroundResource", R.drawable.widget_answer_box);
            views.setTextViewText(R.id.widget_mode_tag, "PREDEFINED ANSWER · TAP TO VIEW QUESTION");
            views.setTextColor(R.id.widget_mode_tag, Color.parseColor("#6EE7B7"));
            views.setTextViewText(R.id.widget_prompt_text, card.answer);
            views.setTextViewText(R.id.widget_toggle_ans_btn, "View Q");
            if (card.formula != null && !card.formula.isEmpty()) {
                views.setViewVisibility(R.id.widget_formula_text, View.VISIBLE);
                views.setTextViewText(R.id.widget_formula_text, "Formula: " + card.formula);
            } else {
                views.setViewVisibility(R.id.widget_formula_text, View.GONE);
            }
        } else {
            views.setInt(R.id.widget_card_body, "setBackgroundResource", R.drawable.widget_prompt_box);
            views.setTextViewText(R.id.widget_mode_tag, "PYQ FLASHCARD · TAP TO REVEAL ANSWER");
            views.setTextColor(R.id.widget_mode_tag, Color.parseColor("#38BDF8"));
            views.setTextViewText(R.id.widget_prompt_text, card.question);
            views.setTextViewText(R.id.widget_toggle_ans_btn, "Reveal Ans");
            views.setViewVisibility(R.id.widget_formula_text, View.GONE);
        }

        // Broadcast controls
        views.setOnClickPendingIntent(R.id.widget_prev_btn, buildActionPendingIntent(context, ACTION_PREV_CARD, 10));
        views.setOnClickPendingIntent(R.id.widget_next_btn, buildActionPendingIntent(context, ACTION_NEXT_CARD, 11));
        views.setOnClickPendingIntent(R.id.widget_shuffle_btn, buildActionPendingIntent(context, ACTION_SHUFFLE_CARD, 12));
        PendingIntent toggleAnsPending = buildActionPendingIntent(context, ACTION_TOGGLE_ANSWER, 13);
        views.setOnClickPendingIntent(R.id.widget_toggle_ans_btn, toggleAnsPending);
        views.setOnClickPendingIntent(R.id.widget_card_body, toggleAnsPending);
        views.setOnClickPendingIntent(R.id.widget_branch_pill, buildActionPendingIntent(context, ACTION_CYCLE_BRANCH, 14));

        // App deep-link buttons
        String qidRoute = (card.id != null && !card.id.isEmpty()) ? ("?qid=" + Uri.encode(card.id)) : "";
        views.setOnClickPendingIntent(R.id.widget_open_btn, buildRoutePendingIntent(context, qidRoute, 101));
        views.setOnClickPendingIntent(R.id.widget_flagged_btn, buildRoutePendingIntent(context, "?status=flagged", 102));
        views.setOnClickPendingIntent(R.id.widget_quiz_btn, buildRoutePendingIntent(context, "?tab=quiz", 103));

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    private static PendingIntent buildActionPendingIntent(Context context, String action, int requestCode) {
        Intent intent = new Intent(context, ChemBankWidgetProvider.class);
        intent.setAction(action);
        return PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static PendingIntent buildRoutePendingIntent(Context context, String route, int requestCode) {
        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.setAction("com.chembank12.chemistry.OPEN_ROUTE_" + requestCode);
        launchIntent.putExtra(MainActivity.EXTRA_ROUTE, route);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(
            context,
            requestCode,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }
}
