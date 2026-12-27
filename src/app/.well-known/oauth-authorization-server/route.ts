import { AUTH_METHODS, config, json, SCOPE, unavailable } from "@/server/mcp/config";

export function GET() {
  try {
    const { issuer } = config();
    return json({
      issuer,
      authorization_endpoint: issuer + "/oauth/authorize",
      token_endpoint: issuer + "/oauth/token",
      registration_endpoint: issuer + "/oauth/register",
      revocation_endpoint: issuer + "/oauth/revoke",
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      authorization_response_iss_parameter_supported: true,
      token_endpoint_auth_methods_supported: AUTH_METHODS,
      revocation_endpoint_auth_methods_supported: AUTH_METHODS,
      scopes_supported: [SCOPE],
    });
  } catch { return unavailable(); }
}
