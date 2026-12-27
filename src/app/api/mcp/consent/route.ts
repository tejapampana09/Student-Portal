import { NextRequest } from "next/server";
import { validUser } from "@/server/auth/verifyUser";
import { active, database, grants } from "@/server/mcp/store";
import { config, digest, failure, json, opaque, opaquePattern, readBody, REDIRECTS, unavailable } from "@/server/mcp/config";

export async function POST(req: NextRequest) {
  try {
    const { issuer, cookie, resource, secure } = config();
    const browser = req.cookies.get(cookie)?.value;
    if (!browser || req.headers.get("origin") !== issuer) return failure("access_denied", 403);
    const body = await readBody(req).then(JSON.parse).catch(() => null);
    if (typeof body?.allow !== "boolean" || typeof body.requestId !== "string" ||
        !opaquePattern.test(body.requestId)) return failure();
    const db = await database();
    const pending = {
      _id: body.requestId, browserHash: digest(browser), resource, expiresAt: { $gt: new Date() },
    };
    const collection = grants(db);
    const code = opaque();
    let grant;
    if (body.allow) {
      const auth = await validUser(req);
      if (!auth.valid || !auth.payload) return failure("access_denied", 401);
      const { username, sessionId } = auth.payload;
      const row = await collection.findOne(pending);
      if (!row || !await active(db, { ...row, username, sessionId })) return failure("access_denied", 403);
      grant = await collection.findOneAndUpdate(pending, {
        $set: { username, sessionId, codeHash: digest(code), expiresAt: new Date(Date.now() + 90000) },
        $unset: { browserHash: "", state: "" },
      }, { returnDocument: "before" });
    } else {
      grant = await collection.findOneAndDelete(pending);
    }
    if (!grant) return failure("access_denied", 403);
    const url = new URL(REDIRECTS[grant.provider]);
    url.searchParams.set("iss", issuer);
    if (grant.state) url.searchParams.set("state", grant.state);
    if (body.allow) url.searchParams.set("code", code);
    else url.searchParams.set("error", "access_denied");
    const response = json({ redirect: url.href });
    response.cookies.set(cookie, "", { secure, httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
    return response;
  } catch { return unavailable(); }
}
