# Code map

[Overview](../README.md) · [Web setup](web.md) · [Mobile setup](../mobile/README.md) · [Assistant connections](student-portal-mcp.md)

## How records reach a student

```mermaid
flowchart LR
  App["Expo app"] -->|Live records| University["SRM portal"]
  App <-->|Saved records| Device["Device storage"]
  Browser["Browser"] -->|HTTPS| Web["Next.js"]
  Assistant["Authorized assistant"] -->|OAuth and MCP| Web
  Web -->|Academic refresh| University
  Web <-->|Portal and forum data| DB[(MongoDB)]
```

The installed mobile app and the browser have independent sessions. Signing out on a phone clears the active mobile login. Manage assistant access from the web portal under **Settings → AI connections**.

## Find a feature

The web app uses `src/app/` for routes and `src/features/` for feature components and hooks. The mobile app uses the same split inside `mobile/src/`. Parenthesized route groups organize screens without adding a URL segment.

| Area | Web entry points | Mobile code |
| --- | --- | --- |
| Launch and navigation | [Root layout](../src/app/layout.tsx), [dashboard shell](../src/components/layouts/) | [App layout](../mobile/src/app/_layout.tsx), [intro](../mobile/src/features/intro/), [navigation](../mobile/src/features/navigation/) |
| Dashboard | `/dashboard` · [cards](../src/features/dashboard/) | [Home](../mobile/src/features/home/) |
| South Mess | `/mess` · [meal cards](../src/features/mess/) | [Mess screen](../mobile/src/features/mess/) |
| Attendance | `/attendance`, `/markattendance` · [attendance UI](../src/features/attendance/) | [Attendance](../mobile/src/features/attendance/), [history](../mobile/src/features/history/), [hourly records](../mobile/src/features/hourly/) |
| Class schedule | `/timetable`, `/subjects` · [dialogs and hooks](../src/features/timetable/) | [Timetable](../mobile/src/features/timetable/), [subjects](../mobile/src/features/subjects/) |
| Exams | `/exams/internals`, `/exams/past-internals`, `/exams/semester-results`, `/cgpa` | [Marks](../mobile/src/features/marks/), [results](../mobile/src/features/results/) |
| Preferences | `/settings` · [settings UI](../src/features/settings/) | [Settings](../mobile/src/features/settings/), [storage](../mobile/src/storage/) |
| Feedback | `/feedback` · [dialog and styles](../src/features/feedback/) | [Feedback](../mobile/src/features/feedback/) |

Other web areas include [career tools](../src/features/career/), [forums](../src/app/api/forums/), [classroom integration](../src/server/classroom/), [study resources](../src/static/resources/) and [vacant rooms](../src/server/vacant/). The academic calendar keeps the existing `/calender` URL.

Both clients use the [campus clock and daily summary](../src/shared/campus/) and the [weekly menu](../src/shared/mess/south.json). The [serving schedule](../src/shared/mess/menu.ts) selects today's meals and refreshes the preview at serving boundaries and midnight IST. Keep these directories alongside `mobile/` when checking out the project. After a menu change, rebuild both clients.

## Web routes and services

Start with a route's `route.ts` for its HTTP methods and response format. Follow the imports to find the underlying service. Shared web hooks live in [src/hooks/](../src/hooks/).

| Area | HTTP handlers | Related modules |
| --- | --- | --- |
| Accounts | [Account actions](../src/app/api/auth/) | [Session hooks](../src/hooks/auth/), [auth service](../src/server/auth/) |
| Academic records | [Attendance](../src/app/api/srmapi/attendance/), [exams](../src/app/api/srmapi/exams/), [feedback](../src/app/api/srmapi/feedback/) | [University data services](../src/server/srmapi/) |
| Study tools | [Course resources](../src/app/api/resources/), [career](../src/app/api/career/), [coding](../src/app/api/code/) | [Career services](../src/server/career/), [coding services](../src/server/code/) |
| Community | [Forum topics and comments](../src/app/api/forums/), [administration](../src/app/api/admin/) | [Shared forum logic](../src/shared/forums/) |
| Notifications | [Notification routes](../src/app/api/notifications/), [scheduled jobs](../src/app/api/cron/) | [Delivery services](../src/server/notifications/) |
| Integrations | [Classroom](../src/app/api/classroom/), [Gmail](../src/app/api/gmail/), [calendar export](../src/app/api/calendar/) | [Classroom](../src/server/classroom/), [mail](../src/server/gmail/), [calendar](../src/server/calendar/) |

## Follow a change through the code

**Attendance percentages.** The web [attendance utilities](../src/shared/utils/attendance.ts) define the data shape shared by the attendance cards and [timetable hooks](../src/features/timetable/hooks/). The mobile [attendance feature](../mobile/src/features/attendance/) has its own simulation logic and tests. Check both clients when changing the meaning of a field.

**Data freshness.** On mobile, [records](../mobile/src/records/) controls when to reuse cached data or refresh it. On the web, start with the [HTTP routes](../src/app/api/) and follow their imports into [server services](../src/server/). The [MongoDB connection module](../src/lib/database/mongodb.ts) supports a separate forum connection.

**Assistant access.** The Next.js [MCP endpoint](../src/app/mcp/) uses [OAuth routes](../src/app/oauth/) and [server tools](../src/server/mcp/). The [integration test](../tests/integration/mcp.test.mjs) runs against a temporary local database.

## Placement conventions

- Keep route files at their existing URLs. Place a feature's UI under its own `components/` folder and its hooks under `hooks/`.
- Put reusable web controls in [src/components/ui](../src/components/ui/) and shared mobile controls in [mobile/src/shared/ui](../mobile/src/shared/ui/).
- Keep an isolated mobile test beside the code it exercises. Use [`mobile/__tests__`](../mobile/__tests__/) for flows that cross screens.
- Keep generated native projects, signed packages and local credentials out of Git. The source for native build changes lives in [mobile/plugins](../mobile/plugins/) and [app.json](../mobile/app.json).
