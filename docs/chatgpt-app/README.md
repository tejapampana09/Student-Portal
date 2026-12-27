# ChatGPT Student Portal App

Status: implementation planning and security foundation. This document does not claim the MCP endpoint or OAuth flow is deployed.

## Goal

Publish the SRMAP Student Portal as a multi-student ChatGPT app. Each student links their own portal account. A ChatGPT user may only access academic data belonging to the SRM account they explicitly linked.

## Existing application reused

- Next.js App Router and existing API handlers.
- Existing SRM login and session acquisition flow.
- Existing MongoDB college_db.users records and encrypted cached academic data.
- Existing decryptData server-side helper; plaintext academic records and SRM session identifiers remain server-side.

Do not expose the existing browser JWT, SRM JSESSIONID, portal password, database encryption key, or raw MongoDB documents to the MCP client or model.

## Target architecture

ChatGPT -> OAuth 2.1 Authorization Code + PKCE -> Student Portal authorization endpoints -> audience-bound access token -> Remote MCP endpoint (Streamable HTTP) -> verified student identity mapping -> existing encrypted MongoDB academic cache / SRM services.

The OAuth subject-to-student mapping is the tenant boundary. Never accept a username, registration number, account ID, or student identifier supplied as a tool argument to select another student's data. Resolve student identity only from the verified access token.

## Initial tool surface (read-only)

| Tool | Scope | Data |
|---|---|---|
| student_get_overview | student:read | Basic profile summary and sync freshness |
| student_get_attendance | attendance:read | Subject attendance and last-fetched timestamp |
| student_get_timetable | timetable:read | Student's own timetable |
| student_get_internal_marks | marks:read | Internal assessment marks |
| student_get_semester_results | results:read | Semester results and CGPA |
| student_get_attendance_history | attendance:read | Historical attendance snapshots |

No attendance marking, feedback submission, password reset, account deletion, or admin tools in the first release. Write actions require a separate threat model and explicit confirmation design.

## OAuth requirements

- Authorization Code flow with PKCE S256; no implicit flow and no password grant.
- Validate exact redirect URI, state, PKCE verifier, client identity, resource/audience and requested scopes.
- Use one-time, short-lived authorization codes and high-entropy access/refresh tokens (or correctly validated signed tokens).
- Store only token hashes where opaque tokens are used.
- Bind each token to one immutable OAuth subject and one linked SRM username.
- Support revocation, refresh-token rotation and logout/disconnect.
- Require explicit student consent before linking and show the account identity being linked.
- Never ask students to paste SRM passwords into ChatGPT. Credential entry happens only on the portal HTTPS login page.
- Never log authorization headers, access/refresh tokens, passwords, JSESSIONIDs, decrypted academic records or CAPTCHA contents.
- Rate-limit authorization, token and tool endpoints. Apply per-student quotas and audit metadata without storing academic payloads.
- Return only minimum fields required by each tool. Do not return the full MongoDB user document.

Prefer a maintained OAuth authorization server / identity provider if it supports the portal account-linking requirement. Do not ship a home-grown authorization server without protocol tests and an independent security review.

## Data access rules

1. Authenticate the MCP request before any student-specific database query.
2. Derive the student username exclusively from the verified token's server-side identity mapping.
3. Read only that student's encrypted cache/session record.
4. Decrypt only fields required for the requested tool.
5. Validate and normalize returned fields; omit credentials, cookies, internal IDs and unrelated profile data.
6. If cache data is missing or stale, report that clearly. Never fabricate attendance, marks, timetable entries or results.
7. Never silently fall back to another student's data or a shared demo account.

## Deployment prerequisites

- Public HTTPS origin and stable MCP URL.
- OAuth authorization server with MCP-compatible discovery and PKCE.
- MongoDB indexes for OAuth clients, authorization codes, token hashes, subject links and revocation.
- Separate production secrets for app JWTs, database encryption and OAuth signing/token hashing.
- Privacy policy, terms, retention/deletion process, support contact and student consent copy.
- Automated tenant-isolation, OAuth protocol, rate-limit and data-redaction tests.

## Milestones

- [x] Create isolated feature branch.
- [x] Inspect current login, JWT, MongoDB encryption and academic API patterns.
- [x] Document public multi-student security boundary and read-only tool contract.
- [ ] Implement and test OAuth authorization, token, refresh and revocation endpoints.
- [ ] Implement authenticated Streamable HTTP MCP endpoint and read-only tools.
- [ ] Add consent/linking UX and per-student account mapping.
- [ ] Add integration, isolation and security tests.
- [ ] Deploy to HTTPS and validate with MCP Inspector / ChatGPT.
- [ ] Prepare app listing and privacy documentation.

## Important

This branch is a development proposal until all unchecked milestones are implemented and tested. Do not configure a public ChatGPT connection against an incomplete endpoint.
