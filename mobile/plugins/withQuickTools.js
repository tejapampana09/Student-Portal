const fs = require('fs');
const path = require('path');
const {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
} = require('expo/config-plugins');

const PKG = 'com.srmap.studentportal';
const PKG_PATH = PKG.replace(/\./g, '/');

// Clean 24dp monochrome white fingerprint/capture vector icon for the Quick Settings tile.
const TILE_ICON_XML = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
  android:width="24dp"
  android:height="24dp"
  android:viewportWidth="24"
  android:viewportHeight="24">
  <path
    android:pathData="M12,10a2,2 0 0,0 -2,2c0,1.02 -0.1,2.51 -0.26,4"
    android:strokeWidth="1.8"
    android:strokeColor="#FFFFFF"
    android:strokeLineCap="round"
    android:fillColor="#00000000" />
  <path
    android:pathData="M14,13.12c0,2.38 0,6.38 -1,8.88"
    android:strokeWidth="1.8"
    android:strokeColor="#FFFFFF"
    android:strokeLineCap="round"
    android:fillColor="#00000000" />
  <path
    android:pathData="M17.29,21.02c0.12,-0.6 0.43,-2.3 0.5,-3.02"
    android:strokeWidth="1.8"
    android:strokeColor="#FFFFFF"
    android:strokeLineCap="round"
    android:fillColor="#00000000" />
  <path
    android:pathData="M2,12a10,10 0 0,1 18,-6"
    android:strokeWidth="1.8"
    android:strokeColor="#FFFFFF"
    android:strokeLineCap="round"
    android:fillColor="#00000000" />
  <path
    android:pathData="M2,16h0.01"
    android:strokeWidth="2.1"
    android:strokeColor="#FFFFFF"
    android:strokeLineCap="round"
    android:fillColor="#00000000" />
  <path
    android:pathData="M21.8,16c0.2,-2 0.131,-5.354 0,-6"
    android:strokeWidth="1.8"
    android:strokeColor="#FFFFFF"
    android:strokeLineCap="round"
    android:fillColor="#00000000" />
  <path
    android:pathData="M5,19.5C5.5,18 6,15 6,12a6,6 0 0,1 0.34,-2"
    android:strokeWidth="1.8"
    android:strokeColor="#FFFFFF"
    android:strokeLineCap="round"
    android:fillColor="#00000000" />
  <path
    android:pathData="M8.65,22c0.21,-0.66 0.45,-1.32 0.57,-2"
    android:strokeWidth="1.8"
    android:strokeColor="#FFFFFF"
    android:strokeLineCap="round"
    android:fillColor="#00000000" />
  <path
    android:pathData="M9,6.8a6,6 0 0,1 9,5.2v2"
    android:strokeWidth="1.8"
    android:strokeColor="#FFFFFF"
    android:strokeLineCap="round"
    android:fillColor="#00000000" />
</vector>
`;

const TILE_SERVICE_KT = `package ${PKG}

import android.app.PendingIntent
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

class CaptureTileService : TileService() {
  override fun onStartListening() {
    super.onStartListening()
    try {
      qsTile?.apply {
        state = Tile.STATE_ACTIVE
        label = "Mark Attendance"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          subtitle = "Tap to capture"
        }
        updateTile()
      }
    } catch (_: Throwable) {
    }
  }

  override fun onClick() {
    super.onClick()
    try {
      val launch = Intent(Intent.ACTION_VIEW, Uri.parse("studentportal://submit-code?autofocus=1")).apply {
        setPackage(packageName)
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        val pending = PendingIntent.getActivity(
          this,
          1007,
          launch,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        startActivityAndCollapse(pending)
      } else {
        @Suppress("DEPRECATION")
        startActivityAndCollapse(launch)
      }
    } catch (_: Throwable) {
    }
  }
}
`;

const MODULE_KT = `package ${PKG}

import android.content.Context
import android.content.Intent
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.AlarmClock
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import kotlin.math.sqrt

class PortalToolsModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext), SensorEventListener, LifecycleEventListener {

  private var sensorManager: SensorManager? = null
  private var accelerometer: Sensor? = null
  private var listening = false
  private var shakeEnabled = true
  private var lastPeakAt = 0L
  private var shakeCount = 0
  private var lastTriggerAt = 0L

  init {
    reactContext.addLifecycleEventListener(this)
    sensorManager = reactContext.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
    accelerometer = sensorManager?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
  }

  override fun getName(): String = "PortalTools"

  private fun startSensor() {
    if (!shakeEnabled || listening || accelerometer == null) return
    sensorManager?.registerListener(this, accelerometer, SensorManager.SENSOR_DELAY_UI)
    listening = true
  }

  private fun stopSensor() {
    if (!listening) return
    sensorManager?.unregisterListener(this)
    listening = false
    shakeCount = 0
  }

  override fun onHostResume() {
    startSensor()
  }

  override fun onHostPause() {
    stopSensor()
  }

  override fun onHostDestroy() {
    stopSensor()
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

  override fun onSensorChanged(event: SensorEvent?) {
    if (!shakeEnabled || event == null) return
    val x = event.values[0] / SensorManager.GRAVITY_EARTH
    val y = event.values[1] / SensorManager.GRAVITY_EARTH
    val z = event.values[2] / SensorManager.GRAVITY_EARTH
    val gForce = sqrt(x * x + y * y + z * z)
    val now = System.currentTimeMillis()
    if (gForce < 2.35f) return
    if (now - lastTriggerAt < 2000L) return
    if (now - lastPeakAt < 300L) return

    if (now - lastPeakAt > 1200L) {
      shakeCount = 0
    }
    lastPeakAt = now
    shakeCount += 1

    if (shakeCount >= 2) {
      shakeCount = 0
      lastTriggerAt = now
      buzz()
      try {
        reactContext
          .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
          .emit("portalShakeCapture", null)
      } catch (_: Throwable) {
      }
    }
  }

  private fun buzz() {
    try {
      val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        (reactContext.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
      } else {
        @Suppress("DEPRECATION")
        reactContext.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        vibrator?.vibrate(VibrationEffect.createOneShot(45, VibrationEffect.DEFAULT_AMPLITUDE))
      } else {
        @Suppress("DEPRECATION")
        vibrator?.vibrate(45)
      }
    } catch (_: Throwable) {
    }
  }

  @ReactMethod
  fun setShakeEnabled(enabled: Boolean) {
    shakeEnabled = enabled
    if (enabled) startSensor() else stopSensor()
  }

  @ReactMethod
  fun setSmartAlarm(hour: Int, minute: Int, message: String, skipUi: Boolean, promise: Promise) {
    try {
      val intent = Intent(AlarmClock.ACTION_SET_ALARM).apply {
        putExtra(AlarmClock.EXTRA_HOUR, hour)
        putExtra(AlarmClock.EXTRA_MINUTES, minute)
        putExtra(AlarmClock.EXTRA_MESSAGE, message)
        putExtra(AlarmClock.EXTRA_SKIP_UI, skipUi)
        flags = Intent.FLAG_ACTIVITY_NEW_TASK
      }
      try {
        reactContext.startActivity(intent)
        promise.resolve(true)
      } catch (_: android.content.ActivityNotFoundException) {
        promise.reject("NO_CLOCK", "No Clock app found on this phone.")
      }
    } catch (e: Throwable) {
      promise.reject("ALARM_ERROR", e.message ?: "Could not open Clock app.")
    }
  }

  @ReactMethod
  fun addListener(eventName: String) {}

  @ReactMethod
  fun removeListeners(count: Int) {}
}
`;

const PACKAGE_KT = `package ${PKG}

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

@Suppress("OVERRIDE_DEPRECATION")
class PortalToolsPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(PortalToolsModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
`;

function write(dir, file, content) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, file), content);
}

module.exports = function withQuickTools(config) {
  let next = withDangerousMod(config, ['android', result => {
    const src = path.join(result.modRequest.platformProjectRoot, 'app', 'src', 'main');
    write(path.join(src, 'res', 'drawable'), 'portal_tile_icon.xml', TILE_ICON_XML);
    const javaDir = path.join(src, 'java', ...PKG_PATH.split('/'));
    write(javaDir, 'CaptureTileService.kt', TILE_SERVICE_KT);
    write(javaDir, 'PortalToolsModule.kt', MODULE_KT);
    write(javaDir, 'PortalToolsPackage.kt', PACKAGE_KT);
    return result;
  }]);

  next = withAndroidManifest(next, result => {
    const manifest = result.modResults.manifest;
    manifest['uses-permission'] = manifest['uses-permission'] || [];
    const alarmPerm = 'com.android.permission.SET_ALARM';
    const vibratePerm = 'android.permission.VIBRATE';
    for (const perm of [alarmPerm, vibratePerm]) {
      if (!manifest['uses-permission'].some(item => item.$ && item.$['android:name'] === perm)) {
        manifest['uses-permission'].push({ $: { 'android:name': perm } });
      }
    }

    manifest.queries = manifest.queries || [];
    const hasAlarmQuery = manifest.queries.some(q =>
      (q.intent || []).some(it =>
        (it.action || []).some(a => a.$ && a.$['android:name'] === 'android.intent.action.SET_ALARM')
      )
    );
    if (!hasAlarmQuery) {
      manifest.queries.push({
        intent: [
          {
            action: [{ $: { 'android:name': 'android.intent.action.SET_ALARM' } }],
          },
        ],
      });
    }

    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(result.modResults);
    app.service = app.service || [];
    const svcName = '.CaptureTileService';
    if (!app.service.some(item => item.$ && item.$['android:name'] === svcName)) {
      app.service.push({
        $: {
          'android:name': svcName,
          'android:exported': 'true',
          'android:icon': '@drawable/portal_tile_icon',
          'android:label': 'Mark Attendance',
          'android:permission': 'android.permission.BIND_QUICK_SETTINGS_TILE',
        },
        'intent-filter': [
          {
            action: [{ $: { 'android:name': 'android.service.quicksettings.action.QS_TILE' } }],
          },
        ],
      });
    }
    return result;
  });

  next = withMainApplication(next, result => {
    let contents = result.modResults.contents;
    if (!contents.includes('PortalToolsPackage()')) {
      contents = contents.replace(
        'add(PortalWidgetPackage())',
        'add(PortalWidgetPackage())\n          add(PortalToolsPackage())'
      );
      if (!contents.includes('PortalToolsPackage()')) {
        contents = contents.replace(
          '// add(MyReactNativePackage())',
          '// add(MyReactNativePackage())\n          add(PortalToolsPackage())'
        );
      }
      result.modResults.contents = contents;
    }
    return result;
  });

  return next;
};
