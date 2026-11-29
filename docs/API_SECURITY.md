# API Security

## Implemented controls

- Supabase Auth access tokens are validated on every authenticated request with provider
  `getClaims()` verification and a current `getUser()` lookup. The API checks issuer, `authenticated`
  audience, expiry, UUID subject, and provider user identity.
- Protected routes check the current application profile status. Suspended or unverified accounts
  cannot use profile, permissions, memberships, or administration routes.
- Central permission guards and PostgreSQL permission functions deny access by default. Tenant IDs
  from route parameters are validated and rechecked against provider-authenticated memberships.
- Sensitive administration requires a provider-verified AAL2 token. Public signup cannot assign
  platform roles; SUPER_ADMIN requires the confirmed-email/TOTP CLI procedure.
- The API connects as `aelpg_app`, which is not superuser and cannot bypass RLS. Tenant-scoped work
  runs in a transaction with a transaction-local verified user context. Application code cannot
  directly write role assignments, memberships, account status, or audit records.
- Database security-definer functions validate role scope, target status, actor permissions, and
  tenant membership. Composite tenant foreign keys reject cross-supplier branch relationships.
- Audit data is append-oriented. Denial records can only be created through a narrowly-scoped
  database function with whitelisted action/detail values.
- Input validation rejects unknown fields. CORS uses configured origins and does not enable
  credentials. The API sets request IDs, basic security headers, and per-process request limits.
- Browser authentication uses `@supabase/ssr` cookies and `getClaims()` in the Next.js proxy. API
  calls send a bearer token; the API does not authenticate using a browser-supplied user ID.

## Rate limiting

The single-process API applies a 30-request/minute limit to auth and admin API paths and a
120-request/minute limit to other versioned API paths. The limiter is in memory and does not share
state between processes. Production multi-instance deployment requires a shared rate limiter or
trusted edge enforcement. Supabase Auth also applies provider-side limits to password flows.

## Session and revocation behavior

- Supabase refresh cookies are refreshed by the Next.js proxy. The server verifies claims before it
  reads a session token for an API call.
- Logout asks Supabase Auth to revoke the current refresh session, then clears the browser's local
  session. Existing access JWTs can remain cryptographically valid until expiry; API account status
  checks and provider `getUser()` checks still apply.
- Suspension first changes the application account status and then applies a provider ban. If the
  provider ban call fails, the database status still blocks protected API calls and the API returns
  an unavailable response so the operator can retry.

## Remaining limitations

- Local Supabase and local provider keys are development-only. No production provider, email sender,
  TLS termination, secret manager, WAF, or distributed rate limiter is configured.
- RLS context is set by the trusted API process. It mitigates omitted tenant filters, but cannot
  defend against a compromised API host that can set arbitrary context.
- Provider and application databases have no cross-database foreign key or user-deletion webhook.
- Unexpected exception responses are generic, but production log redaction, retention, and alerting
  remain unconfigured.
- This software review is not a penetration test, legal review, or compliance certification.
