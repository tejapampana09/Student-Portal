# Student Portal for ChatGPT and Claude

One remote MCP server runs inside the portal's Next.js application. Each student authorizes each assistant separately. The assistants receive read-only access through OAuth. They never need an SRM password, a portal JWT, or an OpenAI or Anthropic API key.

## Connect a student account

1. Open **Settings → AI connections** in the deployed portal and copy the server URL ending in `/mcp`.
2. Add the URL as a custom server in the assistant you use.

   | Client | Setup |
   | --- | --- |
   | [ChatGPT on the web](https://chatgpt.com/plugins) | Under Plugins, select **+ → Add custom MCP server**. Name it **SRMAP Student Portal**, paste the URL, and choose **OAuth**. |
   | [Claude](https://claude.ai/settings/connectors) | Under Connectors, select **Add → Add custom connector** (or **Custom → Web**). Paste the URL and select **OAuth**. |

3. Use automatic registration (DCR) if offered. Leave client credentials empty. Account and workspace policies can affect access to these controls.
4. Click **Connect**. Confirm the portal domain and the name of the requesting assistant. Enter your registration ID and password only on the portal. Choose **Sign in and allow** or **Cancel**.
5. Enable Student Portal in the chat. Repeat these steps for the other assistant using the same URL.

| Try asking | Tool |
| --- | --- |
| Which subjects are below 75%? How many classes do I need to attend? | `get_attendance` |
| Repu first class eppudu, room ekkada? | `get_timetable` |
| Who teaches my algorithms course, and how many credits is it? | `get_subjects` |
| What is my CGPA? | `get_cgpa` |

Attendance estimates include OD/ML and use equally weighted classes. The target defaults to 75% and accepts integers from 1 to 99. Times are in India Standard Time. Schedules are recurring weekly slots. Check campus notices for changes.

**Disconnect** under **Settings → AI connections** removes every grant for that assistant and student. Signing out invalidates grants attached to the signed-out portal session. A connection expires after 30 days even if the portal stays signed in. Disconnecting does not erase data already in a chat.

## Deploy on the existing portal host

- Use the existing Node.js runtime and portal sign-in dependencies. Install with `npm ci --legacy-peer-deps --ignore-scripts`, then run `npm run build`. Deploy the full portal with its existing sign-in service. A static export cannot run these routes.
- Set `APP_ORIGIN` to the exact public HTTPS origin serving the portal, without a path. For example, `https://portal.example.edu` gives `https://portal.example.edu/mcp`. Use the same deployment for portal sign-in and MCP. HTTP is accepted only on loopback for local testing.
- Keep the existing `MONGO_URI`, `ACCESS_SECRET` and `DB_ENCRYPTION_KEY` in the host's secret store. Both keys must be at least 32 characters. The MongoDB account needs permission to create indexes in `college_db`. Do not replace existing keys during deployment.
- Route `/mcp`, `/.well-known/*`, `/oauth/*`, `/connect` and `/api/mcp/*` to Next.js. Preserve authorization headers and secure cookies. Disable CDN caching for these paths and redact query strings, tokens and bodies in proxy logs. Apply request limits at the proxy, including on public registration.
- Check `/.well-known/oauth-authorization-server` and `/.well-known/oauth-protected-resource/mcp` on the live origin. An unauthenticated request to `/mcp` should return HTTP 401 and a Bearer challenge pointing to that metadata. HTTP 503 indicates a configuration or backend problem. Check the portal's `/api/ready` endpoint and MongoDB permissions.
- This is a custom integration. Publishing it in a public directory is a separate process.

## Access and data handling

The server advertises a single `student.read` scope and Streamable HTTP with JSON responses. It supports authorization code with S256 PKCE, issuer identification, and dynamic client registration. Only these exact callback URLs are accepted.

- [ChatGPT](https://developers.openai.com/plugins/build/auth) uses `https://chatgpt.com/connector_platform_oauth_redirect` with issuer identification enabled.
- [Claude](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp) uses `https://claude.ai/api/mcp/auth_callback`.

The consent request expires after 10 minutes and is bound to an HTTP-only browser cookie. Approval requires a new verified portal login bound to that request. Codes expire after 90 seconds. Access tokens last up to an hour. Refresh rotates both tokens without extending the original 30-day grant. The server stores credential hashes in `mcp_clients` and `mcp_grants`. Expired grant records have a TTL index. Each tool checks the authorizing session, student account and block status.

Tools read the signed-in student's academic snapshot. When it is more than five minutes old or has no timestamp, the server attempts a refresh using the current university session. It never signs in again in the background. If necessary, it returns a verified cached record with `stale: true` and `syncedAt` (null when unknown). Refresh the dashboard if records are missing or old. Course details, attendance, timetable and CGPA are returned only by their corresponding tools. Profile photos, student IDs, account secrets and other portal features stay outside the tool responses.

## Test before rollout

Run `npm run build` and `npm run test:mcp` with a local `mongod` on PATH, or set `MONGOD_BINARY` to its executable. The test launches the standalone server and a temporary loopback database with synthetic students and random keys. It substitutes a verified session for the campus sign-in step, exercises both callbacks and uses an MCP SDK client to call all tools. It also checks denial, cross-account isolation, expiry and revocation. Verify real campus sign-in and both clients separately on the HTTPS deployment.

References include the [ChatGPT connection guide](https://developers.openai.com/plugins/deploy/connect-chatgpt), [Claude's custom connector guide](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp) and [MCP authorization specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization).
