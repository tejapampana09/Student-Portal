const fs = require('fs');
const path = require('path');
const {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
  withStringsXml,
} = require('expo/config-plugins');

const PKG = 'com.srmap.studentportal';
const PKG_PATH = PKG.replace(/\./g, '/');

const WIDGET_BG_XML = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <gradient
    android:angle="135"
    android:startColor="#0E2A6E"
    android:endColor="#07132B"
    android:type="linear" />
  <corners android:radius="20dp" />
  <stroke android:width="1dp" android:color="#4060A5FA" />
</shape>
`;

const BADGE_BG_XML = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="#3360A5FA" />
  <corners android:radius="999dp" />
  <stroke android:width="1dp" android:color="#6693C5FD" />
</shape>
`;

const WIDGET_INFO_XML = `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
  android:initialLayout="@layout/portal_widget"
  android:previewLayout="@layout/portal_widget"
  android:minWidth="250dp"
  android:minHeight="110dp"
  android:targetCellWidth="4"
  android:targetCellHeight="2"
  android:resizeMode="horizontal|vertical"
  android:updatePeriodMillis="1800000"
  android:widgetCategory="home_screen"
  android:description="@string/portal_widget_desc" />
`;

const WIDGET_LAYOUT_XML = `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:id="@+id/widget_root"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:background="@drawable/portal_widget_bg"
  android:orientation="vertical"
  android:paddingLeft="16dp"
  android:paddingTop="14dp"
  android:paddingRight="16dp"
  android:paddingBottom="14dp"
  android:gravity="center_vertical">

  <LinearLayout
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:orientation="horizontal"
    android:gravity="center_vertical">

    <TextView
      android:layout_width="0dp"
      android:layout_height="wrap_content"
      android:layout_weight="1"
      android:text="SRMAP PORTAL"
      android:textColor="#93C5FD"
      android:textSize="10sp"
      android:textStyle="bold"
      android:letterSpacing="0.12"
      android:maxLines="1"
      android:ellipsize="end" />

    <TextView
      android:id="@+id/widget_badge"
      android:layout_width="wrap_content"
      android:layout_height="wrap_content"
      android:background="@drawable/portal_widget_badge"
      android:paddingLeft="8dp"
      android:paddingTop="2dp"
      android:paddingRight="8dp"
      android:paddingBottom="2dp"
      android:text="PORTAL"
      android:textColor="#E0F2FE"
      android:textSize="10sp"
      android:textStyle="bold"
      android:maxLines="1" />
  </LinearLayout>

  <TextView
    android:id="@+id/widget_headline"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:layout_marginTop="8dp"
    android:text="Open Student Portal"
    android:textColor="#FFFFFF"
    android:textSize="17sp"
    android:textStyle="bold"
    android:maxLines="1"
    android:ellipsize="end" />

  <TextView
    android:id="@+id/widget_detail"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:layout_marginTop="3dp"
    android:text="Tap to sync your next class &amp; room"
    android:textColor="#BAE6FD"
    android:textSize="12sp"
    android:maxLines="1"
    android:ellipsize="end" />

  <TextView
    android:id="@+id/widget_footer"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:layout_marginTop="8dp"
    android:text="Next class · Room · Attendance"
    android:textColor="#94A3B8"
    android:textSize="11sp"
    android:maxLines="1"
    android:ellipsize="end" />
</LinearLayout>
`;

const PROVIDER_KT = `package ${PKG}

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import org.json.JSONObject

class PortalWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, widgetIds: IntArray) {
    for (id in widgetIds) {
      updateWidget(context, manager, id)
    }
  }

  companion object {
    const val PREFS_NAME = "student_portal_widget"
    const val KEY_DATA = "snapshot_json"

    fun updateAll(context: Context) {
      try {
        val manager = AppWidgetManager.getInstance(context)
        val ids = manager.getAppWidgetIds(ComponentName(context, PortalWidgetProvider::class.java))
        for (id in ids) {
          updateWidget(context, manager, id)
        }
      } catch (_: Throwable) {
      }
    }

    private fun updateWidget(context: Context, manager: AppWidgetManager, widgetId: Int) {
      try {
        val views = RemoteViews(context.packageName, R.layout.portal_widget)
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_DATA, null)
        if (!raw.isNullOrBlank()) {
          val json = JSONObject(raw)
          views.setTextViewText(R.id.widget_badge, json.optString("badge", "PORTAL"))
          views.setTextViewText(R.id.widget_headline, json.optString("headline", "Open Student Portal"))
          views.setTextViewText(R.id.widget_detail, json.optString("detail", "Tap to sync classes"))
          val footer = json.optString("footer", "")
          val updated = json.optString("updatedAt", "")
          views.setTextViewText(
            R.id.widget_footer,
            if (updated.isNotBlank() && footer.isNotBlank()) "$footer · $updated" else footer
          )
        }

        val launch = Intent(context, MainActivity::class.java).apply {
          flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pending = PendingIntent.getActivity(
          context,
          0,
          launch,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        views.setOnClickPendingIntent(R.id.widget_root, pending)
        manager.updateAppWidget(widgetId, views)
      } catch (_: Throwable) {
      }
    }
  }
}
`;

const MODULE_KT = `package ${PKG}

import android.content.Context
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class PortalWidgetModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "PortalWidget"

  @ReactMethod
  fun setWidgetData(json: String) {
    try {
      val prefs = reactContext.getSharedPreferences(PortalWidgetProvider.PREFS_NAME, Context.MODE_PRIVATE)
      prefs.edit().putString(PortalWidgetProvider.KEY_DATA, json).apply()
      PortalWidgetProvider.updateAll(reactContext)
    } catch (_: Throwable) {
    }
  }
}
`;

const PACKAGE_KT = `package ${PKG}

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class PortalWidgetPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(PortalWidgetModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
`;

function write(dir, file, content) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, file), content);
}

module.exports = function withHomeWidget(config) {
  let next = withDangerousMod(config, ['android', result => {
    const src = path.join(result.modRequest.platformProjectRoot, 'app', 'src', 'main');
    write(path.join(src, 'res', 'drawable'), 'portal_widget_bg.xml', WIDGET_BG_XML);
    write(path.join(src, 'res', 'drawable'), 'portal_widget_badge.xml', BADGE_BG_XML);
    write(path.join(src, 'res', 'xml'), 'portal_widget_info.xml', WIDGET_INFO_XML);
    write(path.join(src, 'res', 'layout'), 'portal_widget.xml', WIDGET_LAYOUT_XML);
    const javaDir = path.join(src, 'java', ...PKG_PATH.split('/'));
    write(javaDir, 'PortalWidgetProvider.kt', PROVIDER_KT);
    write(javaDir, 'PortalWidgetModule.kt', MODULE_KT);
    write(javaDir, 'PortalWidgetPackage.kt', PACKAGE_KT);
    return result;
  }]);

  next = withStringsXml(next, result => {
    const list = result.modResults.resources.string || [];
    const exists = list.some(item => item.$.name === 'portal_widget_desc');
    if (!exists) {
      list.push({ $: { name: 'portal_widget_desc' }, _: 'Next class, room number & attendance' });
      result.modResults.resources.string = list;
    }
    return result;
  });

  next = withAndroidManifest(next, result => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(result.modResults);
    app.receiver = app.receiver || [];
    const name = '.PortalWidgetProvider';
    if (!app.receiver.some(item => item.$ && item.$['android:name'] === name)) {
      app.receiver.push({
        $: {
          'android:name': name,
          'android:exported': 'true',
          'android:label': 'Student Portal',
        },
        'intent-filter': [
          {
            action: [{ $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } }],
          },
        ],
        'meta-data': [
          {
            $: {
              'android:name': 'android.appwidget.provider',
              'android:resource': '@xml/portal_widget_info',
            },
          },
        ],
      });
    }
    return result;
  });

  next = withMainApplication(next, result => {
    let contents = result.modResults.contents;
    if (!contents.includes('PortalWidgetPackage()')) {
      contents = contents.replace(
        '// add(MyReactNativePackage())',
        '// add(MyReactNativePackage())\n          add(PortalWidgetPackage())'
      );
      result.modResults.contents = contents;
    }
    return result;
  });

  return next;
};
