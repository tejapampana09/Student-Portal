# Student Portal mobile

[Repository overview](../README.md) · [Code map](../docs/architecture.md) · [App configuration](app.json)

The Expo and React Native app runs on Android and iOS. **An installed Android release works without a Student Portal web deployment or a running Metro server.** The app connects to SRM directly for sign-in and live academic data. The optional assistant integration runs on the [web service](../docs/student-portal-mcp.md).

The Android application ID and iOS bundle identifier are both `com.srmap.studentportal`. Check [app.json](app.json) for the release version and platform build numbers.

## What students see

- On a signed-out cold start the logo animates for 1.85 seconds. Tap to skip. Reduced motion skips the animation.
- After sign-in the app opens the last page or the start page selected in Settings. Options include Attendance, Timetable and Capture.
- Home shows the next class, room, attendance, CGPA and a preview of the current or next meal. Tap **South Mess** or open **More → Mess Menu** to see all four meals for today.
- The menu is bundled with the app and works offline. Meal highlights and the day follow Indian Standard Time. Breakfast runs from 7 to 9 AM on weekdays and 7:30 to 9:30 AM on weekends.
- Use **More** for the timetable, exam results, CGPA calculator and feedback.
- Settings includes local class reminders for the next seven days, scheduled ten minutes before each class.

## Saved login and data

The app keeps the active credentials, session information and saved account list in Expo SecureStore on the device. When the app opens it restores the active account. The university can expire a session. Refreshing live data requires connectivity and may require signing in again.

| Action | Result |
| --- | --- |
| Close and reopen | Restore the active account and show available cached records. |
| Sign out | End the active login and return to the login screen. The account can still appear in the saved list. |
| Remove an account in **Settings → Saved accounts** | Delete its saved credentials, cached pages and local attendance history. Removing the active account also signs it out. |

Academic records use separate device files. Cached values may be stale. Refresh before relying on them.

## Development

Use Node.js 22.13+ on the 22.x line or 24.3+ on the 24.x line and npm. Install from the repository root.

```bash
cd mobile
npm ci
```

Run the remaining commands inside `mobile/`. This folder has its own package manifest and lockfile. For optional owner configuration see [.env.example](.env.example). Values prefixed with `EXPO_PUBLIC_` are bundled into the app.

### Android device

Install a JDK and Android SDK with platform tools. Enable USB debugging and confirm that `adb devices` lists the device.

```bash
npm run android
```

This script forwards port 4000 over USB and starts the Android development build. For an existing development installation, `npm start` starts Metro on port 4000.

### iOS development

On macOS with Xcode and CocoaPods installed, run the following for a local simulator build.

```bash
npx expo run:ios
```

A physical iPhone requires an appropriate signing team in Xcode. Native project folders are generated. Keep lasting configuration in [app.json](app.json) or [plugins/](plugins/).

## Build an Android APK

```bash
npm run prebuild
cd android
./gradlew :app:assembleRelease
```

On Windows use `gradlew.bat :app:assembleRelease`. The APK appears under `mobile/android/app/build/outputs/apk/release/app-release.apk`. For a Play Store bundle, run `npm run bundle:play` from `mobile/` instead.

[Release signing](plugins/withReleaseSigning.js) reads `mobile/credentials/signing.properties`. Its keys are `storeFile`, `storePassword`, `keyAlias` and `keyPassword`. The keystore path is relative to the credentials folder. Keep both files private. Without that file the project uses the debug key for local testing. An in-place update needs a compatible signing certificate and Android version code.

## Checks

```bash
npm run check
```

For a quick navigation check, run the following from `mobile/`.

```bash
npm test -- --runInBand __tests__/introFlow.test.tsx __tests__/sessionNavigation.test.tsx
```

Before sharing a release, try a cold start, sign in, change tabs, sign out, then press Back. The login screen should stay visible. Reopen the app after sign-in and check the selected start page and the header font.

## Source map

| Folder | Responsibility |
| --- | --- |
| [src/app/](src/app/) | Expo Router screens, layouts and navigation guards |
| [src/features/](src/features/) | Feature screens, components, hooks and local tests |
| [src/features/intro/](src/features/intro/) | Logo projection, launch animation and motion tests |
| [src/portal/](src/portal/) | University client and response parsing |
| [src/records/](src/records/) | Academic resources, refresh policy and history |
| [src/storage/](src/storage/) | Account vault, preferences and device files |
| [src/shared/](src/shared/) | Shared controls, theme, scaling and configuration |
| [`__tests__/`](__tests__/) | Cross-screen launch and navigation tests |

[MIT license](LICENSE)
