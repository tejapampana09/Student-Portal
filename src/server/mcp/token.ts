import { timingSafeEqual } from "node:crypto";
import type { Db } from "mongodb";
import { active, clients, database, grants } from "./store";
import {
  ACCESS_SECONDS, config, digest, failure, GRANT_DAYS, json, opaque, opaquePattern,
  readBody, REDIRECTS, SCOPE, unavailable, unique,
} from "./config";

async function authenticate(db: Db, req: Request, form: URLSearchParams) {
  let id = form.get("client_id");
  let secret = form.get("client_secret");
  let method = secret ? "client_secret_post" : "none";
  const header = req.headers.get("authorization");
  if (header) {
    if (secret || !/^Basic [A-Za-z0-9+/]+=*$/i.test(header)) return null;
    const credentials = Buffer.from(header.slice(6), "base64").toString("utf8").split(":");
    if (credentials.length !== 2 || (id && credentials[0] !== id)) return null;
    [id, secret] = credentials;
    method = "client_secret_basic";
  }
  if (!id || !opaquePattern.test(id)) return null;
  const client = await clients(db).findOne({ _id: id });
  if (!client || method !== client.method) return null;
  if (method !== "none" && (!secret || !client.secretHash ||
      !timingSafeEqual(Buffer.from(digest(secret)), Buffer.from(client.secretHash)))) return null;
  return client;
}

export async function handleToken(req: Request, revoke = false) {
  if (!req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) return failure();
  const body = await readBody(req).catch(() => null);
  if (!body) return failure();
  const form = new URLSearchParams(body);
  if (!unique(form)) return failure();
  try {
    const { resource } = config();
    const db = await database();
    const client = await authenticate(db, req, form);
    if (!client) return failure("invalid_client", 401);
    const base = { clientId: client._id, resource, scope: SCOPE };
    const collection = grants(db);
    if (revoke) {
      const token = form.get("token");
      if (!token) return failure();
      const hash = digest(token);
      await collection.deleteOne({ ...base, $or: [{ refreshHash: hash }, { accessHash: hash }] });
      return json({});
    }
    if (form.has("resource") && form.get("resource") !== resource) return failure("invalid_target");
    if (form.get("scope") && form.get("scope") !== SCOPE) return failure("invalid_scope");
    const type = form.get("grant_type");
    const refresh = type === "refresh_token";
    if (!refresh && type !== "authorization_code") return failure("unsupported_grant_type");
    const proof = form.get(refresh ? "refresh_token" : "code") || "";
    const verifier = form.get("code_verifier") || "";
    if (!opaquePattern.test(proof) || (!refresh && (
      form.get("redirect_uri") !== REDIRECTS[client.provider] ||
      !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)
    ))) return failure("invalid_grant");

    const match = {
      ...base, expiresAt: { $gt: new Date() },
      ...(refresh ? { refreshHash: digest(proof) } : { codeHash: digest(proof), challenge: digest(verifier) }),
    };
    const grant = await collection.findOne(match);
    if (!grant || !await active(db, grant)) return failure("invalid_grant");

    const now = Date.now();
    const access = opaque();
    const next = opaque();
    const expiresAt = refresh ? grant.expiresAt : new Date(now + GRANT_DAYS * 86400000);
    const seconds = Math.min(ACCESS_SECONDS, Math.floor((expiresAt.getTime() - now) / 1000));
    if (seconds <= 0) return failure("invalid_grant");
    // Compare and swap the same proof so concurrent exchanges can only win once.
    const result = await collection.updateOne({ ...match, _id: grant._id, expiresAt: { $gt: new Date() } }, {
      $set: { accessHash: digest(access), refreshHash: digest(next), accessUntil: new Date(now + seconds * 1000), expiresAt },
      $unset: { codeHash: "", challenge: "" },
    });
    if (!result.matchedCount) return failure("invalid_grant");
    return json({ token_type: "Bearer", access_token: access, refresh_token: next, expires_in: seconds, scope: SCOPE });
  } catch { return unavailable(); }
}
