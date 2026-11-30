# Deployment Guide

No staging or production deployment target is configured. Hosting compatibility below is an
architecture review only; hosted builds, credentials, external resources, and network policies have
not been provisioned or tested.

## Proposed hosting boundaries

| Component                         | Proposed host                   | Boundary and compatibility notes                                                                                                                                                                                                                                                                                                                                                    |
| --------------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Customer Web                      | Vercel                          | Build the pnpm workspace from the repository root so `@aelpg/assets`, `@aelpg/ui`, and the other workspace packages resolve. `next.config.ts` already transpiles the two shared UI packages. Public asset category symlinks resolve to tracked files inside the monorepo; the deployment build must preserve the repository root and be verified in a preview build before release. |
| API                               | Railway                         | Build and start `@aelpg/api` from the workspace root (`pnpm --filter @aelpg/api build`, then `pnpm --filter @aelpg/api start`) with the database workspace packages available. Keep the API on `aelpg_app`, use HTTPS to provider/database endpoints, set a fixed public API origin and explicit CORS allowlist, and configure health checks on `/health/ready`.                    |
| Identity and private file storage | Supabase                        | Use Auth for credentials/provider sessions and a private Storage bucket for supplier evidence. Keep the application Postgres/PostGIS data boundary separate from the Auth database; do not assume cross-database foreign keys. Define production bucket retention, backups, monitoring, and incident procedures before onboarding real suppliers.                                   |
| Application Postgres/PostGIS      | Managed PostgreSQL with PostGIS | Use a dedicated application database and a distinct least-privilege `aelpg_app` runtime role. Keep owner/migration access in a separately controlled operator environment. The API must not receive `DIRECT_DATABASE_URL` or bootstrap passwords. Production connection pooling must preserve transaction-local RLS context semantics.                                              |
| DNS                               | Cloudflare                      | Point only approved frontend/API hostnames at configured providers. TLS, DNS ownership, proxy behavior, and provider health checks remain unverified.                                                                                                                                                                                                                               |

The proposed Supabase authentication service and application Postgres may share an organization or
vendor, but must retain separate database ownership and credential boundaries. Any production hosting
choice must preserve the provider-verified identity flow and transaction-local `aelpg.user_id` RLS
context.

## Production environment variable names

Configure values in the host's secret manager. This list contains names and purpose only; no values
are populated in this repository.

### Customer Web (Vercel)

- `NEXT_PUBLIC_SITE_URL`: canonical public customer-web origin for metadata and callbacks.
- `NEXT_PUBLIC_API_URL`: HTTPS API origin.
- `NEXT_PUBLIC_SUPABASE_URL`: production Supabase Auth origin.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: public Supabase publishable key. It is intended for browser
  use and must not be confused with a secret key.

### API (Railway)

- `NODE_ENV=production`, `APP_URL`, `API_CORS_ORIGINS`, and `SUPABASE_URL` are required production
  API settings. `API_PORT`, `APP_NAME`, and `APP_VERSION` may use host/runtime defaults; set the
  customer-web origin explicitly and keep the CORS allowlist narrow.
- `DATABASE_URL`: connection URL for the least-privilege `aelpg_app` application database role.
- `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SECRET_KEY`: provider identity verification
  and server-side private Storage operations. The secret key stays server-side.
- `API_DOCS_ENABLED`: keep disabled unless a reviewed operational need requires otherwise.

`DIRECT_DATABASE_URL` and `DATABASE_APP_PASSWORD` are for local/operator-only migrations or role
bootstrap. They are not required by the production API environment schema and must not be configured
on the API runtime service. Run production migrations only through a separately approved release
procedure, never from application startup.

`EMAIL_PROVIDER` is deliberately restricted to `disabled` in production. Local `smtp` mode is an
unauthenticated development adapter for the Supabase mail catcher only; it must never be pointed at
real recipients. Production delivery requires a reviewed provider implementation, secret-manager
configuration, sender-domain verification and monitoring; Resend is only a future candidate.
`NOTIFICATION_ENCRYPTION_KEY` is a 32-byte base64 key used for short-lived recoverable invitation
delivery payloads. Do not reuse it for other encryption. `CLAMAV_HOST` and `CLAMAV_PORT` configure
the scanner adapter. Local development uses the pinned ClamAV Compose service documented in
`MALWARE_SCANNING.md`. Production document upload/review must remain unavailable until an approved
scanner and quarantine/retention controls are deployed, monitored and exercised.

Local operators can run `pnpm db:local:verified -- storage:local:reconcile` to compare private
quarantine objects with application metadata. It is read-only and does not delete or repair data.

The customer-web variables prefixed `NEXT_PUBLIC_` are embedded in browser-facing code. Do not place
provider service credentials, database URLs/passwords, tokens, or private Storage keys in any public
variable.

## Monorepo and assets

- The repository uses pnpm 12.23.0, Node.js 22 (`.nvmrc`), and Turborepo. CI reads `.nvmrc` and uses
  frozen lockfile installation. Keep hosting build images on compatible Node 22 and pnpm 12.
- Build from the repository root or use a deployment configuration that includes the workspace root
  and lockfile. The customer app references shared asset package paths and `apps/customer-web/public/assets`
  symlinks into tracked root `assets/` categories. All links resolve locally. Vercel/Railway checkout,
  output tracing, and CDN publication have not been verified; validate the built artifact in an
  isolated preview before enabling public traffic.
- Private compliance document bytes are fetched through authorized API endpoints. Do not publish the
  private Supabase bucket, object keys, original design masters, asset manifest, or asset ZIP.

## Environment limits and release gates

No deployment, paid resource, public repository, hosted database, production Supabase project,
provider configuration, production email delivery, or Cloudflare DNS change has been created. Local
email/outbox delivery is implemented and verified against the local catcher. AELPG is not ready for
commercial launch: production malware-scanner operations, production Storage lifecycle/backups,
legal and regulatory review, trademark clearance, commercial-use licensing, authenticated dashboard
accessibility review, incident response, and release approval remain open. Do not enable checkout, payments, inventory
reservations, delivery dispatch, or real LPG sales as part of this phase.
