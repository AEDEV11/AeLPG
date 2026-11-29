# Authentication and Session Lifecycle

## Authority and data ownership

Supabase Auth is the authority for credentials, email confirmation, provider sessions, access-token
signing, password recovery, and TOTP factors. AeLPG stores application profile, status, role,
permission, membership, and audit data in its existing PostgreSQL/PostGIS database.

The Supabase user UUID is copied to `profiles.id`. The databases are separate, so no cross-database
foreign key exists. After a provider-confirmed user presents a verified token, `GET /api/v1/auth/me`
creates the default customer profile/role if missing, activates pending profiles, and synchronizes
the provider email. Provider email and confirmation state remain authoritative. User-supplied names
are copied from signup metadata; passwords and provider session records are never copied.

If Auth is unavailable, the API cannot verify protected requests and fails closed. If application
Postgres is unavailable, readiness fails and account operations cannot establish active status.
Provider user deletion does not currently cascade across the separate databases; add a trusted
provider event or reconciliation job before production.

## Local development

The local Auth stack runs on loopback port 54421, its own database on 54422, and local email catcher
on 54424. It uses a separate Docker network and does not replace the application database on 5432.
Local Auth confirmation, password rules, secure password changes, and TOTP are configured in
`supabase/config.jsonc`.

Run `pnpm auth:local:start`, then `pnpm auth:local:env`. The sync script writes local keys only to
ignored mode-0600 `.env` and `apps/customer-web/.env.local` files and never prints their values.
Only the publishable key is exposed to the browser; `SUPABASE_SECRET_KEY` stays server-side.

## Registration and email verification

1. The browser calls Supabase `signUp` with email, password, name metadata, and the local callback.
2. Supabase sends the verification message. The UI uses generic success text to avoid account
   enumeration.
3. `/auth/callback` exchanges the one-time authorization code for a provider session.
4. The first verified `GET /api/v1/auth/me` creates the pending application profile, customer role,
   preferences, and audit event, then activates the profile from provider confirmation state.
5. Unverified users cannot use protected account routes.

No public endpoint accepts administrator registration or role metadata.

## Login, JWT validation, and protected routes

The browser uses Supabase password login. The Next.js `proxy.ts` refreshes SSR cookies using
`getClaims()`. Server-side API forwarding verifies claims before it reads a session token. The Nest
API calls Supabase `getClaims(token)` for provider-backed signature/key validation and `getUser(token)`
for a current provider user record, then checks issuer, `authenticated` audience, expiry, UUID `sub`,
and identity match. It checks application account status and permissions in the database on each
protected request.

The API does not trust decoded browser claims, client-supplied roles, tenant IDs, or profile status.
Tenant identifiers in admin routes are validated and checked against the actor's persisted scoped
membership and permissions.

## Password recovery

The browser asks Supabase to send a recovery link. Its callback exchanges the one-time code, and the
reset page updates the provider password. AeLPG does not store or log passwords. Recovery UI text is
generic for existing and unknown email addresses.

## Session refresh and logout

Supabase SSR refresh runs in the Next.js proxy. Logout asks the API to revoke the current provider
refresh session, then clears the browser's local session. Refresh-token revocation prevents session
renewal; a previously issued access JWT can remain valid until its expiry. Provider `getUser()` and
the application status check remain required for protected requests. If remote revocation cannot be
confirmed, the UI reports that it only cleared the local session.

## Account suspension

Suspension updates `profiles.account_status` through a protected database function, records an audit
event, then requests a long provider ban. The API checks profile status before protected operations.
If provider ban fails, the profile remains suspended and API access is still denied; the response
signals that provider revocation needs retry.

## Administrative MFA

Users enroll a TOTP factor in Account Settings → Security. The UI supports QR/manual key enrollment,
challenge, and verification. Supabase upgrades a successful session to AAL2. Sensitive user,
role, supplier-membership, and branch-membership operations require AAL2 as well as the specific
permission. The test suite verifies TOTP against local Supabase.

## Initial SUPER_ADMIN procedure

1. Register a dedicated operator account through the normal email flow and confirm its email.
2. Sign in, enroll TOTP in Account Settings → Security, and verify a current code.
3. Obtain that account's provider UUID through the authenticated `/api/v1/auth/me` response or a
   trusted operator workflow.
4. Run:

   ```sh
   pnpm --filter @aelpg/api bootstrap:super-admin -- --user-id <uuid> --confirm
   ```

   Production invocation also requires `--production-confirm`.

The CLI requires the server-only Supabase secret, a direct database URL, confirmed email, and a
verified TOTP factor. It is idempotent, writes an audit event, and creates no password. Never pass
the provider secret or database URL as a command-line argument.

## Deferred items

Production Auth project configuration, email delivery, provider key rotation procedure, cross-store
user deletion reconciliation, phone/social login, and external incident monitoring are not set up.
