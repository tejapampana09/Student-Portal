import { z } from "zod";
import { enforceRateLimit } from "@/server/utils/functions";
import { clients, database } from "@/server/mcp/store";
import {
  AUTH_METHODS, config, digest, failure, json, opaque, type Provider,
  readBody, REDIRECTS, SCOPE, unavailable,
} from "@/server/mcp/config";

const registration = z.object({
  redirect_uris: z.tuple([z.string()]),
  token_endpoint_auth_method: z.enum(AUTH_METHODS).default("none"),
  response_types: z.array(z.literal("code")).optional(),
  grant_types: z.array(z.enum(["authorization_code", "refresh_token"])).optional(),
});

export async function POST(req: Request) {
  if (!req.headers.get("content-type")?.startsWith("application/json")) return failure();
  const body = await readBody(req).then(JSON.parse).catch(() => null);
  const result = registration.safeParse(body);
  if (!result.success) return failure("invalid_client_metadata");
  const { redirect_uris, token_endpoint_auth_method: method } = result.data;
  // Derive the consent screen name from an exact trusted callback, never a client label.
  const provider = (Object.keys(REDIRECTS) as Provider[]).find(key => REDIRECTS[key] === redirect_uris[0]);
  if (!provider) return failure("invalid_redirect_uri");
  try {
    config();
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
    if (!(await enforceRateLimit("mcp:register:" + ip, 30, 600000)).allowed) {
      return failure("too_many_requests", 429);
    }
    const id = opaque();
    const secret = method === "none" ? null : opaque();
    await clients(await database()).insertOne({
      _id: id, provider, method, ...(secret && { secretHash: digest(secret) }),
    });
    return json({
      client_id: id, redirect_uris, client_name: provider, token_endpoint_auth_method: method,
      response_types: ["code"], grant_types: ["authorization_code", "refresh_token"],
      scope: SCOPE, client_id_issued_at: Math.floor(Date.now() / 1000),
      ...(secret && { client_secret: secret, client_secret_expires_at: 0 }),
    }, 201);
  } catch { return unavailable(); }
}
