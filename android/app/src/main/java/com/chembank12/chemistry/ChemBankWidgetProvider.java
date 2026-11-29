package com.chembank12.chemistry;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

public class ChemBankWidgetProvider extends AppWidgetProvider {

    private static final String ACTION_NEXT_PROMPT = "com.chembank12.chemistry.ACTION_NEXT_PROMPT";
    private static final String PREFS_NAME = "chembank_widget_prefs";
    private static final String KEY_INDEX = "prompt_index";

    private static final String[][] PROMPTS = {
        {"Physical · Solutions", "Raoult's Law & Elevation in Boiling Point: ΔTb = i · Kb · m"},
        {"Physical · Electrochemistry", "Nernst Equation at 298 K: Ecell = E°cell - (0.0591 / n) log([P]/[R])"},
        {"Physical · Chemical Kinetics", "First-order rate constant: k = (2.303 / t) log([R]0 / [R]), t1/2 = 0.693 / k"},
        {"Inorganic · d- & f-Block", "Lanthanoid contraction: steady decrease in atomic/ionic radii across 4f series"},
        {"Inorganic · Coordination", "Crystal Field Splitting: Δo > P (low spin, strong field) vs Δo < P (high spin)"},
        {"Organic · Haloalkanes", "SN1: racemisation via carbocation (3° > 2° > 1°) · SN2: Walden inversion (1° > 2° > 3°)"},
        {"Organic · Aldehydes & Ketones", "Aldol Condensation (with α-H) vs Cannizzaro Reaction (without α-H in conc. NaOH)"},
        {"Organic · Amines", "Hinsberg Test: 1° amine + PhSO2Cl -> alkali-soluble sulfonamide; 2° -> insoluble; 3° -> no reaction"},
        {"Organic · Biomolecules", "Peptide linkage (-CONH-) joins amino acids; glycosidic linkage joins monosaccharides"}
    };

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (ACTION_NEXT_PROMPT.equals(intent.getAction())) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            int idx = (prefs.getInt(KEY_INDEX, 0) + 1) % PROMPTS.length;
            prefs.edit().putInt(KEY_INDEX, idx).apply();

            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(context, ChemBankWidgetProvider.class));
            onUpdate(context, mgr, ids);
        }
    }

    static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        int idx = Math.abs(prefs.getInt(KEY_INDEX, 0)) % PROMPTS.length;
        String[] entry = PROMPTS[idx];

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.chembank_widget);
        views.setTextViewText(R.id.widget_branch_label, entry[0]);
        views.setTextViewText(R.id.widget_prompt_text, entry[1]);

        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPending = PendingIntent.getActivity(
            context,
            0,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_open_btn, openPending);
        views.setOnClickPendingIntent(R.id.widget_prompt_text, openPending);

        Intent nextIntent = new Intent(context, ChemBankWidgetProvider.class);
        nextIntent.setAction(ACTION_NEXT_PROMPT);
        PendingIntent nextPending = PendingIntent.getBroadcast(
            context,
            1,
            nextIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_next_btn, nextPending);

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }
}
