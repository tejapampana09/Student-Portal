# Web development

[Overview](../README.md) · [Code map](architecture.md) · [MCP setup](student-portal-mcp.md)

The repository root is the Next.js project. It serves the website, HTTP API, service worker and assistant connections. The [mobile app](../mobile/README.md) has an independent build and lockfile.

## Local configuration

Use Node.js and npm with a running MongoDB instance. Run the commands below at the repository root. The install flags match [CI](../.github/workflows/ci.yml). If you already have `.env.local`, compare it with the template before copying.

```bash
npm ci --legacy-peer-deps --ignore-scripts
cp .env.example .env.local
```

Edit `.env.local`. Use a development database and keep production credentials out of local test runs.

| Variable | Purpose |
| --- | --- |
| `MONGO_URI` | Main MongoDB connection. For a local instance use `mongodb://127.0.0.1:27017`. |
| `FORUMS_MONGO_URI` | Optional separate forum connection. Leave empty to reuse `MONGO_URI`. |
| `ACCESS_SECRET` | Application signing secret with at least 32 characters. |
| `DB_ENCRYPTION_KEY` | Separate secret with at least 32 characters for stored data. Keep it stable for an existing database. |
| `APP_ORIGIN` | Base origin used for callbacks. Remote assistant connections require the public HTTPS origin. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google integrations. Configure only for the integrations you use. |
| `GEMINI_API_KEY` | AI features. |
| `ADMIN_USERS` | Account IDs for authorized administrators. |

For a fresh local environment, run the following command twice to generate two independent values for the secret fields. Keep the results in your local environment file.

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Start the app with `npm run dev` and open [localhost:3000](http://localhost:3000). The site needs access to the university service to refresh academic records.

## Checks

| Command | What it checks |
| --- | --- |
| `npm run lint` | Configured ESLint rules |
| `npx tsc --noEmit` | Web TypeScript types |
| `npm run build` | Production build with webpack and the service worker |
| `npm run test:mcp` | OAuth and MCP integration against a local test server and database |

The [integration test](../tests/integration/mcp.test.mjs) uses the standalone output from `npm run build`. Make `mongod` available on your PATH or set `MONGOD_BINARY` to its executable. The test creates temporary data on loopback. See [MCP setup](student-portal-mcp.md) for connection details.

## Update the faculty directory

The [import tool](../scripts/faculty/) has its own lockfile. Install it only when updating the directory.

```bash
npm ci --prefix scripts/faculty --ignore-scripts
npm run faculty
git diff -- src/static/faculty.json
```

The converter reads the first sheet of `scripts/faculty/faculty.xlsx`. It uses the `Name` and `Office Location` columns and skips incomplete rows. Review the generated JSON before committing the workbook and the updated data.

## Production and deployment

The web project produces a standalone Next.js server. The [Dockerfile](../Dockerfile) packages it with the public assets, static bundles and runtime dependencies. The [Compose configuration](../docker-compose.yml) describes the hosted services. Keep deployment secrets on the host or in the configured secret store.

- The [CI workflow](../.github/workflows/ci.yml) checks pushes and pull requests targeting `main`.
- The [deployment workflow](../.github/workflows/deploy.yml) runs for pushes to `main` that touch files outside `mobile/`. It publishes a container to GHCR, updates the EC2 service and checks `/api/health`.
- A mobile-only change does not start that workflow. It does not build or distribute an APK.

After a deployment, check the workflow result and the application's [health](../src/app/api/health/route.ts) and [readiness](../src/app/api/ready/route.ts) endpoints. A successful compile alone does not confirm that the hosted database or upstream services are reachable.
