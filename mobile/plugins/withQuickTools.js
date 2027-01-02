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

const UPDATE_PATHS_XML = `<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
  <cache-path name="apk_updates" path="updates/" />
</paths>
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

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.AlarmClock
import android.provider.MediaStore
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.content.FileProvider
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import org.json.JSONArray
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread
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

  private fun emitProgress(received: Long, total: Long) {
    try {
      val map = Arguments.createMap().apply {
        putDouble("received", received.toDouble())
        putDouble("total", total.toDouble())
        val pct = if (total > 0L) ((received * 100.0) / total.toDouble()).coerceIn(0.0, 100.0) else -1.0
        putDouble("percent", pct)
      }
      reactContext
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit("portalApkProgress", map)
    } catch (_: Throwable) {
    }
  }

  private fun launchApkInstaller(apkFile: File): String {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !reactContext.packageManager.canRequestPackageInstalls()) {
      val settingsIntent = Intent(
        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
        Uri.parse("package:" + reactContext.packageName)
      ).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK
      }
      reactContext.startActivity(settingsIntent)
      return "NEEDS_PERMISSION"
    }
    val uri = FileProvider.getUriForFile(
      reactContext,
      reactContext.packageName + ".updateprovider",
      apkFile
    )
    val installIntent = Intent(Intent.ACTION_VIEW).apply {
      setDataAndType(uri, "application/vnd.android.package-archive")
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION
    }
    reactContext.startActivity(installIntent)
    return "INSTALLING"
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
  fun downloadAndInstallVerifiedApk(apkUrl: String, sha256: String, promise: Promise) {
    thread(start = true, name = "portal-apk-updater") {
      var conn: HttpURLConnection? = null
      var partial: File? = null
      try {
        var currentUrl = apkUrl
        var redirects = 0
        while (true) {
          conn?.disconnect()
          val url = URL(currentUrl)
          require(url.protocol == "https") { "Update downloads require HTTPS." }
          val c = (url.openConnection() as HttpURLConnection).apply {
            instanceFollowRedirects = false
            connectTimeout = 20000
            readTimeout = 30000
            setRequestProperty("User-Agent", "SRMAP-Student-Portal-Updater")
          }
          conn = c
          val code = c.responseCode
          if (code in listOf(301, 302, 303, 307, 308)) {
            if (redirects >= 5) throw IllegalStateException("Too many update redirects.")
            val loc = c.getHeaderField("Location") ?: throw IllegalStateException("Redirect missing location.")
            currentUrl = URL(url, loc).toString()
            redirects += 1
            continue
          }
          if (code != HttpURLConnection.HTTP_OK) {
            throw IllegalStateException("Download failed (HTTP $code).")
          }
          break
        }

        val activeConn = conn ?: throw IllegalStateException("Could not open connection.")
        val total = activeConn.contentLengthLong
        val updateDir = File(reactContext.cacheDir, "updates").apply { mkdirs() }
        val apkFile = File.createTempFile("portal-", ".part", updateDir)
        partial = apkFile

        var received = 0L
        var lastEmit = 0L
        activeConn.inputStream.use { input ->
          FileOutputStream(apkFile).use { output ->
            val buf = ByteArray(32 * 1024)
            while (true) {
              val n = input.read(buf)
              if (n <= 0) break
              output.write(buf, 0, n)
              received += n
              val now = System.currentTimeMillis()
              if (now - lastEmit > 140L || (total > 0L && received >= total)) {
                lastEmit = now
                emitProgress(received, total)
              }
            }
          }
        }
        if (received < 1024 * 100 || (total > 0L && received != total)) {
          throw IllegalStateException("Downloaded APK looks incomplete.")
        }
        emitProgress(received, if (total > 0L) total else received)

        val verified = ApkVerifier.prepare(updateDir, sha256, apkFile)
        promise.resolve(launchApkInstaller(verified))
      } catch (e: Throwable) {
        promise.reject("UPDATE_ERROR", e.message ?: "Failed to download update.")
      } finally {
        partial?.delete()
        try {
          conn?.disconnect()
        } catch (_: Throwable) {
        }
      }
    }
  }

  @ReactMethod
  fun installVerifiedApk(sha256: String, promise: Promise) {
    thread(start = true, name = "portal-apk-verifier") {
      try {
        val verified = ApkVerifier.prepare(File(reactContext.cacheDir, "updates"), sha256, null)
        promise.resolve(launchApkInstaller(verified))
      } catch (e: Throwable) {
        promise.reject("INSTALL_ERROR", e.message ?: "Could not launch Android installer.")
      }
    }
  }

  @ReactMethod
  fun saveFileToDownloads(sourceUriOrPath: String, fileName: String, mimeType: String, promise: Promise) {
    thread(start = true, name = "portal-file-saver") {
      try {
        val rawPath = if (sourceUriOrPath.startsWith("file://")) {
          Uri.parse(sourceUriOrPath).path ?: sourceUriOrPath.removePrefix("file://")
        } else {
          sourceUriOrPath
        }
        val sourceFile = File(rawPath)
        if (!sourceFile.exists() || sourceFile.length() <= 0L) {
          promise.reject("MISSING_FILE", "Downloaded file could not be read.")
          return@thread
        }

        val cleanedName = fileName
          .replace(Regex("[\\\\r\\\\n/\\\\\\\\:*?\\"<>|]"), "_")
          .trim()
          .ifEmpty { "document" }
        val safeMime = mimeType.ifBlank { "application/octet-stream" }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          val resolver = reactContext.contentResolver
          val values = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, cleanedName)
            put(MediaStore.Downloads.MIME_TYPE, safeMime)
            put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Student Portal")
            put(MediaStore.Downloads.IS_PENDING, 1)
          }
          val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
            ?: throw IllegalStateException("Could not create entry in Downloads.")
          try {
            resolver.openOutputStream(uri)?.use { out ->
              FileInputStream(sourceFile).use { input ->
                input.copyTo(out)
              }
            } ?: throw IllegalStateException("Could not open Downloads stream.")
            val doneValues = ContentValues().apply {
              put(MediaStore.Downloads.IS_PENDING, 0)
            }
            resolver.update(uri, doneValues, null, null)
          } catch (e: Throwable) {
            try {
              resolver.delete(uri, null, null)
            } catch (_: Throwable) {
            }
            throw e
          }

          var actualName = cleanedName
          try {
            resolver.query(uri, arrayOf(MediaStore.Downloads.DISPLAY_NAME), null, null, null)?.use { cursor ->
              if (cursor.moveToFirst()) {
                val idx = cursor.getColumnIndex(MediaStore.Downloads.DISPLAY_NAME)
                if (idx >= 0) {
                  val queried = cursor.getString(idx)
                  if (!queried.isNullOrBlank()) actualName = queried
                }
              }
            }
          } catch (_: Throwable) {
          }

          showDownloadNotification(uri, actualName, safeMime)
          val result = Arguments.createMap().apply {
            putString("uri", uri.toString())
            putString("fileName", actualName)
            putString("location", "Downloads/Student Portal/" + actualName)
          }
          promise.resolve(result)
        } else {
          @Suppress("DEPRECATION")
          val rootDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
          val targetDir = File(rootDir, "Student Portal").apply { mkdirs() }
          var targetFile = File(targetDir, cleanedName)
          if (targetFile.exists()) {
            val dot = cleanedName.lastIndexOf('.')
            val base = if (dot > 0) cleanedName.substring(0, dot) else cleanedName
            val ext = if (dot > 0) cleanedName.substring(dot) else ""
            var i = 1
            while (targetFile.exists() && i < 100) {
              targetFile = File(targetDir, base + " (" + i + ")" + ext)
              i += 1
            }
          }
          FileInputStream(sourceFile).use { input ->
            FileOutputStream(targetFile).use { out ->
              input.copyTo(out)
            }
          }
          MediaScannerConnection.scanFile(
            reactContext,
            arrayOf(targetFile.absolutePath),
            arrayOf(safeMime),
            null
          )
          showDownloadNotification(null, targetFile.name, safeMime)
          val result = Arguments.createMap().apply {
            putString("uri", Uri.fromFile(targetFile).toString())
            putString("fileName", targetFile.name)
            putString("location", "Downloads/Student Portal/" + targetFile.name)
          }
          promise.resolve(result)
        }
      } catch (e: Throwable) {
        promise.reject("SAVE_ERROR", e.message ?: "Could not save file to Downloads.")
      }
    }
  }

  private fun showDownloadNotification(contentUri: Uri?, fileName: String, mimeType: String) {
    try {
      val nm = reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
      val channelId = "portal-downloads"
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val channel = NotificationChannel(
          channelId,
          "Downloaded files",
          NotificationManager.IMPORTANCE_HIGH
        ).apply {
          description = "Alerts when documents finish saving to Downloads/Student Portal"
        }
        nm.createNotificationChannel(channel)
      }
      val openIntent = if (contentUri != null) {
        Intent(Intent.ACTION_VIEW).apply {
          setDataAndType(contentUri, mimeType)
          flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION
        }
      } else {
        Intent(android.app.DownloadManager.ACTION_VIEW_DOWNLOADS).apply {
          flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
      }
      val notifId = (System.currentTimeMillis() and 0x7FFFFFFF).toInt()
      val pending = PendingIntent.getActivity(
        reactContext,
        notifId,
        openIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      val notif = NotificationCompat.Builder(reactContext, channelId)
        .setSmallIcon(android.R.drawable.stat_sys_download_done)
        .setContentTitle("Download complete")
        .setContentText("Saved to Downloads/Student Portal/" + fileName)
        .setStyle(NotificationCompat.BigTextStyle().bigText(fileName + "\\nSaved to Downloads/Student Portal · Tap to open"))
        .setAutoCancel(true)
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .setContentIntent(pending)
        .build()
      nm.notify(notifId, notif)
    } catch (_: Throwable) {
      // Never fail file save if notification permission is denied.
    }
  }

  private fun buildDndIntent(action: String, requestCode: Int): PendingIntent {
    val intent = Intent(reactContext, ClassDndReceiver::class.java).apply {
      this.action = action
    }
    return PendingIntent.getBroadcast(
      reactContext,
      requestCode,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  private fun cancelDndAlarms() {
    val alarmManager = reactContext.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    val prefs = reactContext.getSharedPreferences(ClassDndReceiver.PREFS, Context.MODE_PRIVATE)
    val prevCount = prefs.getInt(ClassDndReceiver.KEY_ALARM_COUNT, 0)
    val maxIdx = maxOf(prevCount, 100)
    for (i in 0 until maxIdx) {
      val onIntent = buildDndIntent(ClassDndReceiver.ACTION_DND_ON, 3000 + i * 2)
      val offIntent = buildDndIntent(ClassDndReceiver.ACTION_DND_OFF, 3000 + i * 2 + 1)
      alarmManager.cancel(onIntent)
      alarmManager.cancel(offIntent)
    }
    prefs.edit().putInt(ClassDndReceiver.KEY_ALARM_COUNT, 0).apply()
  }

  @ReactMethod
  fun hasDndPermission(promise: Promise) {
    try {
      val nm = reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      promise.resolve(nm?.isNotificationPolicyAccessGranted ?: false)
    } catch (_: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun openDndSettings() {
    try {
      val intent = Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK
      }
      reactContext.startActivity(intent)
    } catch (_: Throwable) {
    }
  }

  @ReactMethod
  fun syncClassDndWindows(windowsJson: String, promise: Promise) {
    try {
      val nm = reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      if (nm == null || !nm.isNotificationPolicyAccessGranted) {
        promise.resolve(0)
        return
      }
      val alarmManager = reactContext.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
      if (alarmManager == null) {
        promise.resolve(0)
        return
      }

      cancelDndAlarms()
      val arr = JSONArray(windowsJson)
      val now = System.currentTimeMillis()
      var scheduled = 0
      var inClassNow = false
      val limit = minOf(arr.length(), 50)

      for (i in 0 until limit) {
        val obj = arr.getJSONObject(i)
        val start = obj.getLong("start")
        val end = obj.getLong("end")
        if (end <= now + 5000L) continue
        if (start <= now && now < end) {
          inClassNow = true
        }
        if (start > now + 5000L) {
          val onIntent = buildDndIntent(ClassDndReceiver.ACTION_DND_ON, 3000 + scheduled * 2)
          alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, start, onIntent)
        }
        val offIntent = buildDndIntent(ClassDndReceiver.ACTION_DND_OFF, 3000 + scheduled * 2 + 1)
        alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, end, offIntent)
        scheduled += 1
      }

      reactContext.getSharedPreferences(ClassDndReceiver.PREFS, Context.MODE_PRIVATE)
        .edit()
        .putInt(ClassDndReceiver.KEY_ALARM_COUNT, scheduled)
        .apply()

      ClassDndReceiver.applyDnd(reactContext, inClassNow)
      promise.resolve(scheduled)
    } catch (e: Throwable) {
      promise.reject("DND_SYNC_ERROR", e.message ?: "Could not schedule Auto-Silent windows.")
    }
  }

  @ReactMethod
  fun clearClassDndWindows(promise: Promise) {
    try {
      cancelDndAlarms()
      ClassDndReceiver.applyDnd(reactContext, false)
      promise.resolve(true)
    } catch (e: Throwable) {
      promise.reject("DND_CLEAR_ERROR", e.message ?: "Could not clear Auto-Silent alarms.")
    }
  }

  @ReactMethod
  fun readClipboardText(promise: Promise) {
    try {
      val cm = reactContext.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
      val item = cm?.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)
      val text = item?.coerceToText(reactContext)?.toString() ?: ""
      promise.resolve(text)
    } catch (_: Throwable) {
      promise.resolve("")
    }
  }

  @ReactMethod
  fun copyTextToClipboard(text: String) {
    try {
      val cm = reactContext.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return
      cm.setPrimaryClip(ClipData.newPlainText("Student Portal", text))
    } catch (_: Throwable) {
    }
  }

  @ReactMethod
  fun hasCodeListenerPermission(promise: Promise) {
    try {
      val flat = Settings.Secure.getString(reactContext.contentResolver, "enabled_notification_listeners") ?: ""
      promise.resolve(flat.contains(reactContext.packageName))
    } catch (_: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun openCodeListenerSettings() {
    try {
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK
      }
      reactContext.startActivity(intent)
    } catch (_: Throwable) {
    }
  }

  @ReactMethod
  fun setCodeListenerEnabled(enabled: Boolean) {
    try {
      reactContext.getSharedPreferences(CodeNotificationListener.PREFS, Context.MODE_PRIVATE)
        .edit()
        .putBoolean(CodeNotificationListener.KEY_ENABLED, enabled)
        .apply()
    } catch (_: Throwable) {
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

const DND_RECEIVER_KT = `package ${PKG}

import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class ClassDndReceiver : BroadcastReceiver() {
  companion object {
    const val ACTION_DND_ON = "${PKG}.ACTION_CLASS_DND_ON"
    const val ACTION_DND_OFF = "${PKG}.ACTION_CLASS_DND_OFF"
    const val PREFS = "portal_class_dnd"
    const val KEY_ACTIVE_BY_APP = "active_by_app"
    const val KEY_PREV_FILTER = "prev_filter"
    const val KEY_ALARM_COUNT = "alarm_count"

    fun applyDnd(context: Context, enable: Boolean) {
      val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
      if (!nm.isNotificationPolicyAccessGranted) return
      val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      if (enable) {
        val current = nm.currentInterruptionFilter
        if (current == NotificationManager.INTERRUPTION_FILTER_ALL) {
          prefs.edit()
            .putBoolean(KEY_ACTIVE_BY_APP, true)
            .putInt(KEY_PREV_FILTER, current)
            .apply()
          nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY)
        }
      } else {
        if (prefs.getBoolean(KEY_ACTIVE_BY_APP, false)) {
          val prev = prefs.getInt(KEY_PREV_FILTER, NotificationManager.INTERRUPTION_FILTER_ALL)
          nm.setInterruptionFilter(prev)
          prefs.edit().putBoolean(KEY_ACTIVE_BY_APP, false).apply()
        }
      }
    }
  }

  override fun onReceive(context: Context, intent: Intent?) {
    when (intent?.action) {
      ACTION_DND_ON -> applyDnd(context, true)
      ACTION_DND_OFF -> applyDnd(context, false)
    }
  }
}
`;

const CODE_LISTENER_KT = `package ${PKG}

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.core.app.NotificationCompat

class CodeNotificationListener : NotificationListenerService() {
  companion object {
    const val PREFS = "portal_code_listener"
    const val KEY_ENABLED = "enabled"
    private val ALLOWED_APPS = setOf(
      "com.whatsapp",
      "com.whatsapp.w4b",
      "org.telegram.messenger",
      "org.telegram.messenger.web",
      "org.thunderdog.challegram"
    )
    private val EXACT_CODE = Regex("^([A-Za-z][0-9]{3,6})$")
    private val KEYWORD_CODE = Regex("(?:code|att(?:endance)?|mark|pin|pass)\\\\s*(?:is|[:=-])?\\\\s*([A-Za-z][0-9]{3,6})\\\\b", RegexOption.IGNORE_CASE)
    private var lastCode = ""
    private var lastAt = 0L
  }

  private fun extractCode(raw: String): String? {
    val text = raw.trim()
    if (text.isEmpty() || text.length > 400) return null
    EXACT_CODE.find(text)?.let { return it.groupValues[1].uppercase() }
    KEYWORD_CODE.find(text)?.let { return it.groupValues[1].uppercase() }
    return null
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return
    if (!ALLOWED_APPS.contains(sbn.packageName)) return
    val prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    if (!prefs.getBoolean(KEY_ENABLED, false)) return

    val extras = sbn.notification?.extras ?: return
    val body = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()
      ?: extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()
      ?: return
    val code = extractCode(body) ?: return

    val now = System.currentTimeMillis()
    if (code == lastCode && now - lastAt < 90_000L) return
    lastCode = code
    lastAt = now

    try {
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
      val channelId = "portal-code-detect"
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val ch = NotificationChannel(
          channelId,
          "Attendance code alerts",
          NotificationManager.IMPORTANCE_HIGH
        ).apply {
          description = "Quick Submit button when an attendance code arrives in WhatsApp or Telegram"
        }
        nm.createNotificationChannel(ch)
      }

      val openIntent = Intent(Intent.ACTION_VIEW, Uri.parse("studentportal://submit-code?code=" + code)).apply {
        setPackage(packageName)
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
      }
      val notifId = 5100 + (code.hashCode() and 0x7FF)
      val pending = PendingIntent.getActivity(
        this,
        notifId,
        openIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      val sender = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.take(36) ?: "Message"
      val notif = NotificationCompat.Builder(this, channelId)
        .setSmallIcon(android.R.drawable.ic_menu_send)
        .setContentTitle("Attendance code: " + code)
        .setContentText("From " + sender + " · Tap Submit to open Capture")
        .setAutoCancel(true)
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .setContentIntent(pending)
        .addAction(0, "Submit " + code, pending)
        .build()
      nm.notify(notifId, notif)
    } catch (_: Throwable) {
    }
  }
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
    write(path.join(src, 'res', 'xml'), 'portal_update_paths.xml', UPDATE_PATHS_XML);
    const javaDir = path.join(src, 'java', ...PKG_PATH.split('/'));
    write(javaDir, 'CaptureTileService.kt', TILE_SERVICE_KT);
    write(javaDir, 'ClassDndReceiver.kt', DND_RECEIVER_KT);
    write(javaDir, 'CodeNotificationListener.kt', CODE_LISTENER_KT);
    write(javaDir, 'PortalToolsModule.kt', MODULE_KT);
    fs.copyFileSync(path.join(__dirname, 'ApkVerifier.java'), path.join(javaDir, 'ApkVerifier.java'));
    write(javaDir, 'PortalToolsPackage.kt', PACKAGE_KT);
    return result;
  }]);

  next = withAndroidManifest(next, result => {
    const manifest = result.modResults.manifest;
    manifest['uses-permission'] = manifest['uses-permission'] || [];
    const alarmPerm = 'com.android.permission.SET_ALARM';
    const vibratePerm = 'android.permission.VIBRATE';
    const installPerm = 'android.permission.REQUEST_INSTALL_PACKAGES';
    const dndPerm = 'android.permission.ACCESS_NOTIFICATION_POLICY';
    for (const perm of [alarmPerm, vibratePerm, installPerm, dndPerm]) {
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

    const listenerSvc = '.CodeNotificationListener';
    if (!app.service.some(item => item.$ && item.$['android:name'] === listenerSvc)) {
      app.service.push({
        $: {
          'android:name': listenerSvc,
          'android:exported': 'true',
          'android:label': 'Student Portal Code Reader',
          'android:permission': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
        },
        'intent-filter': [
          {
            action: [{ $: { 'android:name': 'android.service.notification.NotificationListenerService' } }],
          },
        ],
      });
    }

    app.receiver = app.receiver || [];
    const dndRcv = '.ClassDndReceiver';
    if (!app.receiver.some(item => item.$ && item.$['android:name'] === dndRcv)) {
      app.receiver.push({
        $: {
          'android:name': dndRcv,
          'android:exported': 'false',
        },
      });
    }

    app.provider = app.provider || [];
    const auth = '${applicationId}.updateprovider';
    if (!app.provider.some(item => item.$ && item.$['android:authorities'] === auth)) {
      app.provider.push({
        $: {
          'android:name': 'androidx.core.content.FileProvider',
          'android:authorities': auth,
          'android:exported': 'false',
          'android:grantUriPermissions': 'true',
        },
        'meta-data': [
          {
            $: {
              'android:name': 'android.support.FILE_PROVIDER_PATHS',
              'android:resource': '@xml/portal_update_paths',
            },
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
