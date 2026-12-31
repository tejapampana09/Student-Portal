// Run after npm run build. Starts a disposable local MongoDB and Next server.
// No campus credentials or production connection strings are used.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { createJiti } from "jiti";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const local = "127.0.0.1";
const random = () => randomBytes(32).toString("base64url");
const hash = text => createHash("sha256").update(text).digest("base64url");
const callbacks = {
  ChatGPT: "https://chatgpt.com/connector_platform_oauth_redirect",
  Claude: "https://claude.ai/api/mcp/auth_callback",
};

async function port() {
  const server = createServer().listen(0, local);
  await once(server, "listening");
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
}

async function stop(child) {
  if (child?.pid && child.exitCode === null && !child.signalCode) {
    const done = once(child, "exit");
    child.kill();
    await done;
  }
}

test("Student Portal OAuth and MCP over HTTP", { timeout: 240000 }, async t => {
  const dir = await mkdtemp(join(tmpdir(), "srmap-mcp-"));
  const mongoPort = await port();
  const webPort = await port();
  const root = "http://" + local + ":" + webPort;
  const resource = root + "/mcp";
  const mongo = "mongodb://" + local + ":" + mongoPort + "/?directConnection=true";
  Object.assign(process.env, {
    MONGO_URI: mongo, FORUMS_MONGO_URI: mongo, APP_ORIGIN: root, ACCESS_SECRET: random(),
    DB_ENCRYPTION_KEY: random(), NEXT_TELEMETRY_DISABLED: "1", HOSTNAME: local, PORT: String(webPort),
  });
  const database = spawn(process.env.MONGOD_BINARY || "mongod",
    ["--port", String(mongoPort), "--bind_ip", local, "--dbpath", dir, "--nounixsocket", "--wiredTigerCacheSizeGB", "0.25", "--quiet"], { stdio: "ignore" });
  let web, connection;
  t.after(async () => {
    await connection?.close();
    await stop(web);
    await stop(database);
    await rm(dir, { recursive: true, force: true });
  });
  await once(database, "spawn");
  const jiti = createJiti(import.meta.url, { alias: { "@": resolve("src") } });
  const { useMongo } = await jiti.import("../../src/lib/database/useMongo.ts");
  const { createAuthSession, encryptData } = await jiti.import("../../src/server/utils/functions.ts");
  connection = await useMongo();
  const db = connection.db("college_db");
  web = spawn(process.execPath, [".next/standalone/server.js"], { stdio: "inherit" });
  for (let i = 0; i < 100; i++) {
    if (web.exitCode !== null) assert.fail("Next failed to start. Run npm run build first.");
    if (await fetch(root + "/api/health").then(r => r.ok).catch(() => false)) break;
    await delay(150);
  }
  const post = (url, data, headers = {}) => fetch(root + url, {
    method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(data),
  });
  const form = (url, data) => fetch(root + url, { method: "POST", body: new URLSearchParams(data) });
  const bearer = token => ({ authorization: "Bearer " + token });
  const challenge = await fetch(resource);
  assert.equal(challenge.status, 401);
  assert.ok(challenge.headers.get("www-authenticate").includes("/.well-known/oauth-protected-resource/mcp"));
  assert.equal((await fetch(resource, { headers: { Origin: "https://untrusted.invalid" } })).status, 403);
  for (const suffix of ["", "/mcp"]) {
    const doc = await fetch(root + "/.well-known/oauth-protected-resource" + suffix).then(r => r.json());
    assert.equal(doc.resource, resource);
    assert.deepEqual(doc.authorization_servers, [root]);
  }
  const metadata = await fetch(root + "/.well-known/oauth-authorization-server").then(r => r.json());
  assert.equal(metadata.issuer, root);
  assert.deepEqual(metadata.code_challenge_methods_supported, ["S256"]);
  assert.equal((await post("/oauth/register", { redirect_uris: ["https://untrusted.invalid"] })).status, 400);

  async function authorize(provider, username, deny = false) {
    const redirect_uri = callbacks[provider];
    const registration = await post("/oauth/register", {
      redirect_uris: [redirect_uri], token_endpoint_auth_method: provider === "ChatGPT" ? "client_secret_post" : "none",
    });
    assert.equal(registration.status, 201);
    const { client_id, client_secret } = await registration.json();
    const client = { client_id, ...(client_secret && { client_secret }) };
    const verifier = random();
    const state = random();
    const params = {
      client_id, redirect_uri, state, response_type: "code", scope: "student.read", resource,
      code_challenge: hash(verifier), code_challenge_method: "S256",
    };
    const start = values => fetch(metadata.authorization_endpoint + "?" + new URLSearchParams(values), { redirect: "manual" });
    assert.equal((await start({ ...params, resource: root + "/other" })).status, 400);
    assert.equal((await start({ ...params, redirect_uri: redirect_uri + "/other" })).status, 400);
    assert.equal((await start({ ...params, code_challenge_method: "plain" })).status, 400);
    const request = await start(params);
    assert.equal(request.status, 303);
    const cookie = request.headers.get("set-cookie").split(";")[0];
    const pending = await db.collection("mcp_grants").findOne({ browserHash: hash(cookie.split("=")[1]) });
    const decision = { requestId: pending._id, allow: !deny };
    const page = await fetch(root + "/connect", { headers: { cookie } }).then(r => r.text());
    assert.ok(page.includes(provider) && page.includes("Sign in and allow"));
    const consent = headers => post("/api/mcp/consent", decision, { cookie, origin: root, ...headers });
    const unverified = await createAuthSession(username, false);
    if (!deny) assert.equal((await consent(bearer(unverified.token))).status, 403);
    // Stand in only for the university sign-in. Use a real portal JWT and DB session.
    const session = await createAuthSession(username, false, pending._id);
    const headers = deny ? {} : bearer(session.token);
    assert.equal((await consent({ ...headers, origin: "https://untrusted.invalid" })).status, 403);
    const approval = await consent(headers);
    assert.equal(approval.status, 200);
    const target = new URL((await approval.json()).redirect);
    assert.equal(target.origin + target.pathname, redirect_uri);
    assert.equal(target.searchParams.get("iss"), root);
    assert.equal(target.searchParams.get("state"), state);
    assert.equal((await consent(headers)).status, 403);
    if (deny) {
      assert.equal(target.searchParams.get("error"), "access_denied");
      assert.equal(target.searchParams.has("code"), false);
      return;
    }
    const credentials = {
      ...client, grant_type: "authorization_code", resource, redirect_uri,
      code: target.searchParams.get("code"), code_verifier: verifier,
    };
    assert.equal((await form("/oauth/token", { ...credentials, code_verifier: random() })).status, 400);
    const results = await Promise.all([form("/oauth/token", credentials), form("/oauth/token", credentials)]);
    assert.deepEqual(results.map(r => r.status).sort(), [200, 400]);
    const tokens = await results.find(r => r.ok).json();
    assert.equal(tokens.scope, "student.read");
    assert.equal((await fetch(resource, { headers })).status, 401);
    return { client, tokens, session };
  }

  const alice = "AP00000000001", bob = "AP00000000002";
  const fixture = (id, grade) => encryptData({
    profile: { registerNo: id, picture: "PRIVATE", dob: "PRIVATE" },
    attendance: [
      { subject_code: "CSE 101", subject_name: "Algorithms", present: "6", od_ml_taken: "1", classes_conducted: "10", attendance_percentage: "70" },
      { subject_code: "MAT 102", subject_name: "Maths", present: "9", classes_conducted: "10" },
    ],
    subjects: [{ name: "Algorithms", code: "CSE 101", credit: "4", secret: "PRIVATE" }],
    timetable: [{ day: "Monday", subjects: ["-", "", "", "", "CSE 101(Lab 4)"] }],
    cgpa: { cgpa: grade },
  });
  const users = db.collection("users");
  await users.insertMany([
    { username: alice, data: fixture(alice, "8.75"), dataUpdatedAt: new Date() },
    { username: bob, data: fixture(bob, "9.2") },
  ]);
  await authorize("Claude", alice, true);
  const a = await authorize("ChatGPT", alice);
  const b = await authorize("Claude", bob);
  const connect = async token => {
    const client = new Client({ name: "test", version: "1" });
    await client.connect(new StreamableHTTPClientTransport(new URL(resource), { requestInit: { headers: bearer(token) } }));
    t.after(() => client.close());
    return client;
  };
  const [first, second] = await Promise.all([connect(a.tokens.access_token), connect(b.tokens.access_token)]);
  const list = (await first.listTools()).tools;
  assert.deepEqual(list.map(tool => tool.name).sort(), ["get_attendance", "get_cgpa", "get_subjects", "get_timetable"]);
  assert.ok(list.every(tool => tool.annotations.readOnlyHint && tool._meta.securitySchemes[0].type === "oauth2"));
  const call = async (client, name, args = {}) => {
    const result = await client.callTool({ name, arguments: args });
    assert.ok(!result.isError, JSON.stringify(result.content));
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE|AP0000000000/);
    return result.structuredContent;
  };
  const [left, right] = await Promise.all([call(first, "get_cgpa"), call(second, "get_cgpa")]);
  assert.equal(left.cgpa, 8.75);
  assert.equal(right.cgpa, 9.2);
  assert.equal(right.stale, true);
  assert.equal(right.syncedAt, null);
  const records = (await call(first, "get_attendance")).courses;
  assert.equal(records[0].estimate.classesToAttend, 2);
  assert.equal(records[1].estimate.classesCanMiss, 2);
  assert.equal((await call(first, "get_subjects", { subject: "cse101" })).courses.length, 1);
  const slot = (await call(first, "get_timetable", { day: "Monday" })).schedule[0].classes[0];
  assert.equal(slot.start, "13:00");
  assert.equal(slot.room, "Lab 4");
  assert.ok((await first.callTool({ name: "get_attendance", arguments: { target: 100 } })).isError);
  await users.updateOne({ username: bob }, { $set: { data: fixture(alice, "8.75") } });
  assert.ok((await second.callTool({ name: "get_cgpa", arguments: {} })).isError);
  const check = token => fetch(resource, { headers: bearer(token) }).then(r => r.status);
  await db.collection("mcp_grants").updateOne(
    { username: alice }, { $set: { accessUntil: new Date(0) } },
  );
  assert.equal(await check(a.tokens.access_token), 401);
  const refresh = { ...a.client, grant_type: "refresh_token", refresh_token: a.tokens.refresh_token, resource };
  assert.equal((await form("/oauth/token", { ...refresh, resource: root })).status, 400);
  const next = await form("/oauth/token", refresh).then(r => r.json());
  assert.equal((await form("/oauth/token", refresh)).status, 400);
  assert.equal(await check(a.tokens.access_token), 401);
  assert.equal(await check(next.access_token), 405);
  const headers = { ...bearer(a.session.token), origin: root };
  const connections = root + "/api/mcp/connections";
  assert.deepEqual((await fetch(connections, { headers }).then(r => r.json())).linked, ["ChatGPT"]);
  assert.equal((await fetch(connections + "?provider=ChatGPT", { method: "DELETE", headers })).status, 200);
  assert.equal(await check(next.access_token), 401);
  assert.equal((await form("/oauth/token", { ...refresh, refresh_token: next.refresh_token })).status, 400);
  assert.equal(await check(b.tokens.access_token), 405);
  await db.collection("blocked").insertOne({ username: bob });
  assert.equal(await check(b.tokens.access_token), 401);
  await db.collection("blocked").deleteOne({ username: bob });
  await post("/api/auth/logout", {}, bearer(b.session.token));
  assert.equal(await check(b.tokens.access_token), 401);
  assert.equal((await form("/oauth/revoke", { ...b.client, token: b.tokens.refresh_token })).status, 200);
  assert.equal(await db.collection("mcp_grants").countDocuments(), 0);
});
