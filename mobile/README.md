# Student Portal — Mobile App

Android & iOS mobile app for **Student Portal (SRM University AP)**, built with Expo / React Native.

## Features
- **Home Dashboard:** Greeting, overall attendance SVG ring hero, CGPA & classes today cards, upcoming class timeline (`NOW`/`NEXT`), and attendance watch list.
- **Attendance:** Subject-wise expandable cards with inline `Attend` / `Miss` / `OD-ML` steppers, `What If?` simulator, `Calculate Today`, plus inline `Hourly` & `History` tabs.
- **Timetable:** Timeline & Week grid views, Mon–Fri selector, live `NOW`/`NEXT` badges, and expandable `Registered subjects` accordion.
- **Marks:** Inline segmented tabs for `Internals`, `Past`, `Results` (SGPA/CGPA), and `CGPA` calculator.
- **Capture:** Submit class attendance codes and view marked today records.
- **Feedback:** End-term faculty feedback submission.
- **Class Reminders:** Local Android notifications 10 minutes before each class for the next 7 days (`Profile → On this device → Class reminders`).
- **Privacy First:** Credentials stay in device secure storage and talk directly to `student.srmap.edu.in`. No Firebase Analytics or third-party tracking.

## Bottom Navigation (6 Tabs)
`Home` · `Attendance` · `Timetable` · `Marks` · `Capture` · `Feedback`
*(Profile, class reminders, session reconnect, switch account, and sign out are accessible from the top-right initials avatar.)*

## App Details
- **App Name:** Student Portal
- **Package ID:** `com.srmap.studentportal`
- **Version:** `1.1.1` (`versionCode 13`)
- **Splash:** `#F2F6FF` light boot screen with centered pulsing logo (matching native Android 12+ splash)

## Local Development & Build
```bash
cd mobile
npm install
npm run check          # typecheck + eslint + jest tests
npx expo prebuild --platform android
cd android && ./gradlew assembleRelease
```

The release APK is generated at `mobile/android/app/build/outputs/apk/release/app-release.apk`.

## License
See [LICENSE](./LICENSE) (MIT).
