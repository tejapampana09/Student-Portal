import { NextRequest } from "next/server";
import { validUser } from "@/server/auth/verifyUser";
import { active, database, grants } from "@/server/mcp/store";
import { config, failure, json, type Provider, REDIRECTS, unavailable } from "@/server/mcp/config";

async function connections(req: NextRequest) {
  try {
    const { resource, issuer } = config();
    const auth = await validUser(req);
    if (!auth.valid || !auth.payload) return failure("unauthorized", 401);
    const db = await database();
    const { username, sessionId } = auth.payload;
    if (!await db.collection("auth_sessions").findOne({ username, sessionId, revokedAt: null })) {
      return failure("unauthorized", 401);
    }
    const rows = grants(db);
    if (req.method === "DELETE") {
      const provider = req.nextUrl.searchParams.get("provider") as Provider;
      if (req.headers.get("origin") !== issuer || !Object.hasOwn(REDIRECTS, provider)) return failure();
      await rows.deleteMany({ username, resource, provider });
      return json({ success: true });
    }
    const linked = new Set<Provider>();
    const entries = rows.find({ username, resource, expiresAt: { $gt: new Date() }, accessHash: { $exists: true } });
    for await (const grant of entries) {
      if (!linked.has(grant.provider) && await active(db, grant)) linked.add(grant.provider);
    }
    return json({ resource, linked: [...linked] });
  } catch { return unavailable(); }
}

export { connections as GET, connections as DELETE };
