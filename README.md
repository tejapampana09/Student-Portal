<p align="center">
  <img src="mobile/src/assets/images/portal-logo.png" width="86" alt="">
</p>

<h1 align="center">Student Portal</h1>

<p align="center">
  An independent academic dashboard for students at SRM University AP.
</p>

<p align="center">
  <a href="mobile/README.md">Mobile app</a> ·
  <a href="docs/web.md">Web setup</a> ·
  <a href="docs/student-portal-mcp.md">ChatGPT &amp; Claude</a> ·
  <a href="docs/architecture.md">Code map</a>
</p>

Home shows your current or next class, room, attendance, CGPA and today’s class count. Select **South Mess** to see today’s four meals and serving times. The menu switches at midnight in India.

The Expo app and Next.js site share a repository and have separate installs.

## Choose a starting point

| Goal | Where to start | What you need |
| --- | --- | --- |
| Run the installed Android app | [Mobile guide](mobile/README.md) | The APK and internet access for live SRM data |
| Work on Android or iOS | [Mobile source](mobile/src) | Node.js, npm and the Android SDK or Xcode |
| Run the website | [Web guide](docs/web.md) | Node.js, npm, MongoDB and local environment settings |
| Connect an assistant | [MCP guide](docs/student-portal-mcp.md) | A deployed portal with HTTPS and OAuth |

**The installed app works independently of the website.** It contacts SRM from the device. Closing Metro or taking the Next.js site offline does not stop an installed release APK. Fresh records still depend on the university service.

## Quick start

```bash
git clone https://github.com/tejapampana09/Student-Portal.git
cd Student-Portal
```

Use Node.js 22.13+ on the 22.x line or 24.3+ on the 24.x line for both projects. Run each example from the repository root.

### Android

Connect an Android device with USB debugging enabled.

```bash
cd mobile
npm ci
npm run android
```

See the [APK build and signing instructions](mobile/README.md#build-an-android-apk) or [iOS setup](mobile/README.md#ios-development).

### Web

```bash
npm ci --legacy-peer-deps --ignore-scripts
cp .env.example .env.local
```

Set the database URL and application secrets in the new file using the [configuration guide](docs/web.md#local-configuration). Start MongoDB, run `npm run dev` and open [localhost:3000](http://localhost:3000).

## Where code lives

| Path | Responsibility |
| --- | --- |
| [mobile/](mobile/) | Expo app, device storage and native build configuration |
| [src/app/](src/app/) | Next.js pages, layouts, HTTP routes and the MCP endpoint |
| [src/features/](src/features/) | Web components and hooks grouped by feature |
| [src/components/](src/components/) | Shared web UI, navigation, loading states and PWA support |
| [src/server/](src/server/) | Server-side services and integrations |
| [src/shared/](src/shared/) | Web utilities and shared data shapes |
| [public/](public/) | Static website assets |
| [extension/](extension/) | Browser extension source |
| [scripts/faculty/](scripts/faculty/) | Faculty directory import tool and its own dependency lockfile |
| [tests/integration/](tests/integration/) | Integration tests for the web service |

## Before opening a pull request

- Run `npm run lint` and `npx tsc --noEmit` in the root for web changes. Use `npm run build` to verify the production bundle.
- Run `npm run check` inside `mobile/` for app changes. Test both sign-in and sign-out when changing navigation.
- Keep credentials, personal records, signing files and local environment files out of commits.
- Check the [deployment notes](docs/web.md#production-and-deployment) before merging. A push to `main` with changes outside `mobile/` starts the web deployment workflow.

This is a student project. Use your own account and follow university rules. The mobile app has its own [MIT license](mobile/LICENSE).
