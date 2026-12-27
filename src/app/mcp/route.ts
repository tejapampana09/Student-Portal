import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { config, failure, json, readBody, SCOPE, unavailable } from "@/server/mcp/config";
import { studentFor } from "@/server/mcp/store";
import { portalServer } from "@/server/mcp/tools";
import { enforceRateLimit } from "@/server/utils/functions";

export const runtime = "nodejs";

async function handle(req: Request) {
  try {
    const { issuer, metadata } = config();
    const origin = req.headers.get("origin");
    if (origin !== null && ![issuer, "https://chatgpt.com", "https://claude.ai"].includes(origin)) {
      return failure("forbidden", 403);
    }
    const username = await studentFor(req);
    if (!username) {
      const invalid = req.headers.has("authorization") ? ', error="invalid_token"' : "";
      return json({ error: "unauthorized" }, 401, {
        "WWW-Authenticate": 'Bearer resource_metadata="' + metadata + '", scope="' + SCOPE + '"' + invalid,
      });
    }
    if (req.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
    const limit = await enforceRateLimit("mcp:student:" + username, 120, 60000);
    if (!limit.allowed) return json({ error: "too_many_requests" }, 429, { "Retry-After": String(limit.retryAfterSeconds) });

    let parsed: unknown;
    try {
      parsed = JSON.parse(await readBody(req, 65536));
    } catch (error) {
      if (error instanceof RangeError) return failure("body_too_large", 413);
      return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return failure();
    // No shared session state or transport between students or requests.
    const server = portalServer(username);
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined, enableJsonResponse: true,
    });
    await server.connect(transport);
    try {
      const response = await transport.handleRequest(req, { parsedBody: parsed });
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    } finally {
      await server.close();
    }
  } catch { return unavailable(); }
}

export { handle as GET, handle as POST, handle as DELETE };
