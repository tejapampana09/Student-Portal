# Student Portal mobile

Android and iPhone builds use the existing portal icon and timetable helpers from this repository. The entire mobile interface ships inside the app. It does not load the Next.js website, call its API or require MongoDB. No server secrets are needed.

## Running locally

Use Node 24. Run these commands from the mobile folder.

```sh
npm ci
npm test
npm run dev
```

Select **Explore with sample data** to exercise the UI without a student account. Browser preview does not have native sign-in. The production app loads a local bundle and has no live-reload URL.

## Android

Use JDK 21 and Android SDK platform 36. From the mobile folder run the following.

```sh
npm run android
cd android
./gradlew :app:assembleDebug
```

The test APK is in android/app/build/outputs/apk/debug. Builds with different debug keys cannot update one another. Use a stable private signing key for distribution.

## iOS

On a Mac with Xcode and a current iOS SDK, run the following.

```sh
npm run ios
open ios/App/App.xcodeproj
```

Select your own team and a unique bundle identifier for installation on an iPhone. The CI build uses the generic iOS destination without signing. Its IPA requires signing and provisioning before installation.

The platform folders are generated locally by the pinned Capacitor CLI. Maintain native sources under native/ and scripts/native.mjs. The setup script reapplies them on every build. The workflow uses isolated jobs and has read-only repository permissions.

## Account and offline behavior

- The app opens the official student.srmap.edu.in sign-in page in a separate native window. Finish any verification requested by SRM. Tap Done if the page does not return automatically. The app does not read form fields or store a password.
- Native code makes scoped requests for reports using the university session. The app verifies the registration number before updating local records. Only one local student profile is active. Sign out before switching accounts.
- Offline reports are personal data. Copies remain visible to anyone who can unlock the device and open the app. Android encrypts the cache with a Keystore key. iOS uses complete file protection. Sign out removes app records and reminders. This is a local sign-out.
- A valid session is reused. When it expires the app keeps the local dashboard and can ask the student to sign in again for fresh reports. Session cookies may end when the OS closes the app.
- The timetable uses the portal's India time slots. Optional local reminders are scheduled ten minutes early for seven days, renewed on timetable refresh. Timing depends on the OS. No cloud notifications are required.
- The official portal is accessible from Profile for actions such as attendance codes and feedback. The app never marks attendance in the background. The web portal's AI, community and MCP features remain on the web.
- Attendance estimates use the published percentage and hold existing leave credit constant. Projected CGPA uses earlier credit totals and the selected grades. Official SRM records take precedence.

## Smoke test on a device

1. Open sample data and test navigation, hourly reports, forecasts and grade changes. Leave the demo.
2. Sign in to SRM. Compare one course, room and result against the official portal. Check the refresh timestamp.
3. Turn on airplane mode and reopen the app. Confirm saved values still appear. Reconnect and refresh.
4. Enable reminders, then sign out. Confirm that local records and pending alerts are removed. Reopen to verify the welcome screen.
