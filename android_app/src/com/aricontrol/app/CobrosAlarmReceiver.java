package com.aricontrol.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/**
 * Native Android Background Push Checker for ARI-Control.
 * Runs via AlarmManager even when the app is completely closed or after device reboot.
 * Fetches live loan data from /api/sync (Cloudflare D1) and triggers native notifications
 * for today's collections and overdue loans without requiring the WebView to be open.
 */
public class CobrosAlarmReceiver extends BroadcastReceiver {
    public static final String ACTION_CHECK_COBROS = "com.aricontrol.app.ACTION_CHECK_COBROS";
    private static final String CHANNEL_ID = "cobros_channel";
    private static final String CHANNEL_NAME = "Cobros y Deudores";
    private static final String SYNC_URL = "https://ari-gastos.pages.dev/api/sync";
    private static final long CHECK_INTERVAL_MS = 30L * 60L * 1000L; // Every 30 minutes
    private static final int ALARM_REQ_CODE = 7701;

    @Override
    public void onReceive(final Context context, final Intent intent) {
        if (context == null) return;

        // Always re-arm the next background check first so it never stops
        scheduleNext(context, CHECK_INTERVAL_MS);

        final PendingResult pendingResult = goAsync();
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    checkAndNotifyFromCloud(context.getApplicationContext());
                } catch (Throwable ignored) {
                } finally {
                    try {
                        pendingResult.finish();
                    } catch (Throwable ignored) {}
                }
            }
        }).start();
    }

    public static void scheduleNext(Context context, long delayMs) {
        try {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;

            Intent i = new Intent(context, CobrosAlarmReceiver.class);
            i.setAction(ACTION_CHECK_COBROS);

            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                flags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getBroadcast(context, ALARM_REQ_CODE, i, flags);
            long triggerAt = System.currentTimeMillis() + delayMs;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            }
        } catch (Throwable ignored) {}
    }

    private void checkAndNotifyFromCloud(Context context) throws Exception {
        ensureChannel(context);

        HttpURLConnection conn = null;
        try {
            URL url = new URL(SYNC_URL + "?bg=" + System.currentTimeMillis());
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(10000);
            conn.setUseCaches(false);
            conn.setRequestProperty("Cache-Control", "no-cache");

            if (conn.getResponseCode() != 200) return;

            BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream(), "UTF-8"));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) {
                sb.append(line);
            }
            reader.close();

            JSONObject root = new JSONObject(sb.toString());
            JSONArray loans = root.optJSONArray("loans");
            if (loans == null || loans.length() == 0) return;

            SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
            String todayStr = sdf.format(new Date());
            Date todayDate = sdf.parse(todayStr);

            SharedPreferences prefs = context.getSharedPreferences("ari_bg_notifs", Context.MODE_PRIVATE);
            String lastCleanDay = prefs.getString("last_clean_day", "");
            if (!todayStr.equals(lastCleanDay)) {
                prefs.edit().clear().putString("last_clean_day", todayStr).apply();
            }

            for (int i = 0; i < loans.length(); i++) {
                JSONObject loan = loans.optJSONObject(i);
                if (loan == null) continue;

                String id = loan.optString("id", String.valueOf(i));
                String status = loan.optString("status", "");
                if ("paid".equalsIgnoreCase(status)) continue;

                String clientName = loan.optString("clientName", loan.optString("entity", "Cliente"));
                String currency = loan.optString("currency", "PEN");
                String curSym = "EUR".equalsIgnoreCase(currency) ? "€ " : "S/ ";

                double totalAmount = loan.optDouble("totalAmount", 0);
                if (totalAmount <= 0) {
                    totalAmount = loan.optDouble("principalAmount", 0) + loan.optDouble("interestAmount", 0);
                }
                int totalInst = Math.max(1, loan.optInt("totalInstallments", 1));
                double instAmount = loan.optDouble("installmentAmount", totalAmount / totalInst);

                // Compute capital paid & paid installments from history (excluding INTEREST_ONLY)
                double paidCapital = 0;
                JSONArray history = loan.optJSONArray("history");
                if (history != null) {
                    for (int h = 0; h < history.length(); h++) {
                        JSONObject p = history.optJSONObject(h);
                        if (p == null) continue;
                        String pType = p.optString("type", "INSTALLMENT");
                        if (!"INTEREST_ONLY".equalsIgnoreCase(pType)) {
                            paidCapital += p.optDouble("amount", 0);
                        }
                    }
                } else {
                    paidCapital = loan.optDouble("paidAmount", 0);
                }

                double remaining = totalAmount - paidCapital;
                if (remaining <= 0.01) continue;

                int paidInst = instAmount > 0 ? (int) Math.floor((paidCapital + 0.01) / instAmount) : 0;
                if (paidInst >= totalInst) continue;

                String baseDateStr = loan.optString("firstPaymentDate", "");
                if (baseDateStr == null || baseDateStr.length() < 10) {
                    baseDateStr = loan.optString("startDate", "");
                }
                if (baseDateStr == null || baseDateStr.length() < 10) continue;
                baseDateStr = baseDateStr.substring(0, 10);

                String freq = loan.optString("frequency", "monthly");
                String dueDateStr = computeNextDueDate(sdf, baseDateStr, freq, paidInst);
                Date dueDate = sdf.parse(dueDateStr);
                if (dueDate == null || todayDate == null) continue;

                long diffDays = (todayDate.getTime() - dueDate.getTime()) / 86400000L;
                int nextCuotaNum = paidInst + 1;
                double dueAmt = Math.min(instAmount, remaining);
                String amtStr = curSym + String.format(Locale.US, "%.2f", dueAmt);

                if (diffDays > 0) {
                    // Overdue (Mora)
                    String key = "mora_" + id + "_" + todayStr;
                    if (!prefs.getBoolean(key, false)) {
                        String title = "Mora · " + clientName;
                        String body = "Cuota #" + nextCuotaNum + "/" + totalInst + " · " + amtStr + " · " + diffDays + "d de atraso";
                        postNotification(context, title, body, Math.abs(("mora-" + id).hashCode()));
                        prefs.edit().putBoolean(key, true).apply();
                    }
                } else if (diffDays == 0) {
                    // Due today (Cobro de hoy)
                    String key = "hoy_" + id + "_" + todayStr;
                    if (!prefs.getBoolean(key, false)) {
                        String title = "Cobro hoy · " + clientName;
                        String body = "Cuota #" + nextCuotaNum + "/" + totalInst + " · " + amtStr + " · Vence hoy";
                        postNotification(context, title, body, Math.abs(("hoy-" + id).hashCode()));
                        prefs.edit().putBoolean(key, true).apply();
                    }
                }
            }
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private String computeNextDueDate(SimpleDateFormat sdf, String startStr, String freq, int steps) {
        try {
            Calendar cal = Calendar.getInstance();
            cal.setTime(sdf.parse(startStr));
            for (int s = 0; s < steps; s++) {
                if ("daily".equals(freq)) {
                    cal.add(Calendar.DAY_OF_MONTH, 1);
                    if (cal.get(Calendar.DAY_OF_WEEK) == Calendar.SUNDAY) {
                        cal.add(Calendar.DAY_OF_MONTH, 1);
                    }
                } else if ("daily_all".equals(freq)) {
                    cal.add(Calendar.DAY_OF_MONTH, 1);
                } else if ("weekly".equals(freq)) {
                    cal.add(Calendar.DAY_OF_MONTH, 7);
                } else if ("biweekly".equals(freq)) {
                    cal.add(Calendar.DAY_OF_MONTH, 15);
                } else {
                    cal.add(Calendar.MONTH, 1);
                }
            }
            return sdf.format(cal.getTime());
        } catch (Exception e) {
            return startStr;
        }
    }

    private void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null && manager.getNotificationChannel(CHANNEL_ID) == null) {
                NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    CHANNEL_NAME,
                    NotificationManager.IMPORTANCE_HIGH
                );
                channel.setDescription("Recordatorios de cobros a deudores, cuotas de hoy y moras");
                channel.enableLights(true);
                channel.setLightColor(Color.parseColor("#6985d1"));
                channel.enableVibration(true);
                channel.setVibrationPattern(new long[]{0, 220, 140, 220});
                channel.setShowBadge(true);
                manager.createNotificationChannel(channel);
            }
        }
    }

    private void postNotification(Context context, String title, String message, int notifId) {
        try {
            NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager == null) return;

            Intent openIntent = new Intent(context, MainActivity.class);
            openIntent.setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_NEW_TASK);
            openIntent.putExtra("from_notification", true);

            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                flags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getActivity(context, notifId, openIntent, flags);

            Notification.Builder builder;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                builder = new Notification.Builder(context, CHANNEL_ID);
            } else {
                builder = new Notification.Builder(context);
                builder.setPriority(Notification.PRIORITY_HIGH);
            }

            builder.setContentTitle(title)
                   .setContentText(message)
                   .setStyle(new Notification.BigTextStyle().bigText(message))
                   .setSmallIcon(R.mipmap.ic_launcher)
                   .setAutoCancel(true)
                   .setContentIntent(pi)
                   .setVibrate(new long[]{0, 220, 140, 220});

            manager.notify(notifId, builder.build());
        } catch (Throwable ignored) {}
    }
}
