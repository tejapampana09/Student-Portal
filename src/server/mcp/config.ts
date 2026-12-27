import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";

export const REDIRECTS = {
  ChatGPT: "https://chatgpt.com/connector_platform_oauth_redirect",
  Claude: "https://claude.ai/api/mcp/auth_callback",
} as const;
export type Provider = keyof typeof REDIRECTS;
export const SCOPE = "student.read";
export const ACCESS_SECONDS = 3600;
export const GRANT_DAYS = 30;
export const AUTH_METHODS = ["none", "client_secret_post", "client_secret_basic"] as const;
export const opaque = () => randomBytes(32).toString("base64url");
export const digest = (s: string) => createHash("sha256").update(s).digest("base64url");
export const opaquePattern = /^[A-Za-z0-9_-]{43}$/;

export function config() {
  const url = new URL(process.env.APP_ORIGIN || "");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
      url.pathname !== "/" || url.search || url.hash || url.username || url.password ||
      !process.env.MONGO_URI || (process.env.DB_ENCRYPTION_KEY?.length ?? 0) < 32 ||
      (process.env.ACCESS_SECRET?.length ?? 0) < 32) {
    throw new Error("Missing or invalid portal configuration");
  }
  const issuer = url.origin;
  return {
    issuer, resource: issuer + "/mcp", secure: url.protocol === "https:",
    cookie: url.protocol === "https:" ? "__Host-portal-consent" : "portal-consent",
    metadata: issuer + "/.well-known/oauth-protected-resource/mcp",
  };
}

export function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(body, {
    status, headers: { "Cache-Control": "no-store", Pragma: "no-cache", ...headers },
  });
}

export const failure = (error = "invalid_request", status = 400) => json({ error }, status);
export const unavailable = () => failure("temporarily_unavailable", 503);

// Limit chunked bodies too, before handing them to a JSON or form parser.
export async function readBody(req: Request, max = 16384): Promise<string> {
  if (Number(req.headers.get("content-length")) > max) throw new RangeError();
  const reader = req.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      throw new RangeError();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export function unique(p: URLSearchParams) {
  return new Set(p.keys()).size === p.size;
}

export function protectedResource() {
  try {
    const { resource, issuer } = config();
    return json({
      resource, authorization_servers: [issuer], scopes_supported: [SCOPE],
      bearer_methods_supported: ["header"], resource_name: "SRMAP Student Portal",
    });
  } catch { return unavailable(); }
}
