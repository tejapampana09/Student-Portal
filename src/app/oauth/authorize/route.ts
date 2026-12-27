import { NextResponse } from "next/server";
import { enforceRateLimit } from "@/server/utils/functions";
import { clients, database, grants } from "@/server/mcp/store";
import { config, digest, failure, opaque, opaquePattern, REDIRECTS, SCOPE, unavailable, unique } from "@/server/mcp/config";

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const clientId = p.get("client_id") || "";
  const challenge = p.get("code_challenge") || "";
  const state = p.get("state") || "";
  if (!unique(p) || !opaquePattern.test(clientId) || p.get("response_type") !== "code" ||
      p.get("code_challenge_method") !== "S256" || !opaquePattern.test(challenge) ||
      state.length > 2048) return failure();
  if (p.get("scope") && p.get("scope") !== SCOPE) return failure("invalid_scope");

  try {
    const { issuer, resource, cookie, secure } = config();
    if (p.has("resource") && p.get("resource") !== resource) return failure("invalid_target");
    const db = await database();
    const client = await clients(db).findOne({ _id: clientId });
    if (!client || p.get("redirect_uri") !== REDIRECTS[client.provider]) return failure();
    if (!(await enforceRateLimit("mcp:authorize:" + clientId, 120, 60000)).allowed) {
      return failure("too_many_requests", 429);
    }
    const browser = opaque();
    await grants(db).insertOne({
      _id: opaque(), clientId, provider: client.provider, resource, scope: SCOPE,
      browserHash: digest(browser), state, challenge, expiresAt: new Date(Date.now() + 600000),
    });
    const response = NextResponse.redirect(issuer + "/connect", 303);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    response.cookies.set(cookie, browser, { httpOnly: true, secure, path: "/", sameSite: "lax", maxAge: 600 });
    return response;
  } catch { return unavailable(); }
}
