# ChatGPT App Security Checklist

This checklist is release-blocking for the public multi-student integration.

## Tenant isolation
- [ ] A token for student A can never query student B, even if tool arguments contain B's registration number.
- [ ] Every data query uses the student identity resolved from the verified token.
- [ ] Revoked, expired, wrong-audience and wrong-scope tokens are rejected.
- [ ] No shared/demo student identity is used in production.

## Credential handling
- [ ] SRM passwords are entered only on the Student Portal HTTPS origin.
- [ ] ChatGPT receives OAuth tokens only; it never receives SRM passwords, JSESSIONIDs or existing portal JWTs.
- [ ] Existing encrypted portal credentials remain server-side.
- [ ] Secrets are unique per environment and absent from source control.
- [ ] Logs redact authorization headers, tokens, passwords, cookies and academic payloads.

## OAuth
- [ ] Authorization Code + PKCE S256.
- [ ] Exact redirect URI allow-list.
- [ ] State and PKCE verification.
- [ ] Resource/audience and scope validation.
- [ ] One-time authorization codes.
- [ ] Refresh-token rotation and replay detection.
- [ ] Token revocation and account unlinking.

## MCP
- [ ] Streamable HTTP over HTTPS.
- [ ] Protected Resource Metadata and authorization-server discovery.
- [ ] Tool-level OAuth security schemes and correct auth challenge metadata.
- [ ] Read-only tools return minimal, normalized data.
- [ ] No write or admin tools in the initial public release.

## Release gates
- [ ] Unit and protocol tests pass.
- [ ] Cross-student isolation tests pass.
- [ ] Dependency and secret scanning pass.
- [ ] Privacy policy and data deletion process are published.
- [ ] Manual security review completed.
