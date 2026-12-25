package ph.minetrack.mobile;

import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import org.json.JSONArray;
import org.json.JSONObject;

// Each update replaces only changed rows in a single transaction, including draft keystrokes.
final class Workspace {
    private final SQLiteDatabase db;
    Workspace(Context c) {
        db = c.openOrCreateDatabase("workspace.sqlite", Context.MODE_PRIVATE, null);
        db.execSQL("CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, kind TEXT NOT NULL, json TEXT NOT NULL)");
    }
    synchronized String load() throws Exception {
        JSONObject state = new JSONObject().put("format","minetrack-android-1")
            .put("pins",new JSONArray()).put("sessions",new JSONArray());
        try (Cursor rows = db.rawQuery("SELECT kind,json FROM records ORDER BY rowid", null)) {
            while (rows.moveToNext()) {
                String kind = rows.getString(0);
                JSONObject obj = new JSONObject(rows.getString(1));
                if ("settings".equals(kind)) state.put(kind,obj);
                else state.getJSONArray(kind).put(obj);
            }
        }
        return state.toString();
    }
    private void put(String id, String kind, JSONObject value) {
        String json = value.toString();
        if (json.length() > 400000) throw new IllegalArgumentException();
        db.execSQL("INSERT OR IGNORE INTO records VALUES(?,?,?)",new Object[]{id,kind,json});
        db.execSQL("UPDATE records SET json=? WHERE id=?",new Object[]{json,id});
    }
    synchronized void write(String text) throws Exception {
        JSONObject data = new JSONObject(text);
        db.beginTransaction();
        try {
            if (data.optBoolean("replace")) db.execSQL("DELETE FROM records");
            if (data.has("settings")) put("settings","settings",data.getJSONObject("settings"));
            for (String kind : new String[]{"sessions","pins"}) {
                JSONArray items = data.optJSONArray(kind);
                if (items == null) continue;
                for (int i=0; i<items.length(); i++) {
                    JSONObject obj = items.getJSONObject(i);
                    put(kind + "/" + obj.getString("id"),kind,obj);
                }
            }
            db.setTransactionSuccessful();
        } finally { db.endTransaction(); }
    }
    synchronized void close() { db.close(); }
}
