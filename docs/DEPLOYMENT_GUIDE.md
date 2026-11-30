# Deployment Guide

## Current deployment status

No Vercel or Railway staging project/service or deployment is verified. GitHub reports the source
repository is public. Supabase CLI found an existing `AeLPG` project in Tokyo, but it has not been
confirmed or configured as staging. AELPG-INFRA-002 has a `$0/month` spend cap, so no paid resources
were created. Vercel and Railway CLIs are logged out. AELPG-004 remains `IN_PROGRESS`; staging
readiness does not close Phase 3.

For the proposed provider architecture, dashboard instructions, private deployment controls and
approval gates, see [STAGING_DEPLOYMENT.md](./STAGING_DEPLOYMENT.md). For variable names and access
classification, see [ENVIRONMENT_VARIABLES.md](./ENVIRONMENT_VARIABLES.md). For host boundaries,
see [CLOUD_ARCHITECTURE.md](./CLOUD_ARCHITECTURE.md).

## Proposed hosting boundaries

| Component                                          | Proposed host                      | Required boundary                                                                                                                           |
| -------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Customer, Partner, invitation and Admin web routes | Vercel                             | One Next.js project rooted at `apps/customer-web`; all deployment URLs use Vercel Authentication protection.                                |
| NestJS API                                         | Railway                            | Root monorepo Docker context; runtime uses Railway `PORT`, `/health/ready`, strict CORS, HTTPS origin, server-only secrets and `aelpg_app`. |
| Application PostgreSQL/PostGIS                     | Railway private service            | Pinned local-compatible image digest; persistent volume; no public TCP proxy; separate operator/runtime database identities.                |
| ClamAV                                             | Railway private service            | Pinned ClamAV 1.5.5 image digest; private port 3310; persistent signature volume; fail-closed uploads.                                      |
| Auth and private supplier file storage             | Dedicated Supabase staging project | Separate project from production; private compliance bucket; provider keys split between browser-publishable and API-secret.                |

The Supabase Auth database and Railway application database are separate data stores. User profiles,
application authorization and tenant records live in the application database. Provider identities
remain in Supabase Auth; there is no cross-database foreign key. The API verifies provider claims
before setting the transaction-local `aelpg.user_id` RLS context.

## Environment setup

Do not copy a developer `.env` to a provider. Use the exact variable names in
[ENVIRONMENT_VARIABLES.md](./ENVIRONMENT_VARIABLES.md), configure each value in its owner service,
and keep the Supabase secret key, DB URLs, DB operator password, SMTP credentials, encryption key,
and Railway/Vercel tokens server-only.

The current production API validator intentionally requires:

- `DATABASE_URL` for the `aelpg_app` runtime role;
- `APP_URL`, `API_CORS_ORIGINS`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and
  `SUPABASE_SECRET_KEY`;
- `EMAIL_PROVIDER=disabled` until a provider has been implemented and approved.

Railway's `PORT` is validated and takes precedence over local `API_PORT`. Do not set
`DIRECT_DATABASE_URL` or `DATABASE_APP_PASSWORD` on the API service. The deployment Dockerfile builds
from the workspace root and removes development dependencies and source files from the runtime
package image. Prisma client generation happens during build; migrations never run at API startup.

## Database and document controls

The local application DB is PostgreSQL 16.9/PostGIS 3.5.2. The 20 current migrations install
`postgis`, `fuzzystrmatch`, `postgis_tiger_geocoder`, and `postgis_topology`. The staging proposal
pins the exact locally verified `postgis/postgis` amd64 digest; do not upgrade to PostGIS 3.7 without
review because the current image's release notes say it no longer includes the tiger geocoder.
Verify hosted versions and extensions before migration. The staging runner and command are
owner-authorized, one-shot operations; no hosted target was migrated during preparation.

The existing compliance upload flow requires private storage, signature/type/size validation,
version-bound SHA-256 scan results and a clean ClamAV verdict before human review. Keep uploads
quarantined and fail closed while scanning is unavailable. The Railway scanner must not have a
public domain. Do not accept genuine supplier evidence into staging.

## Local development and checks

Use Node 22 and the pinned pnpm release:

```sh
npm exec --yes --package=pnpm@12.23.0 -- pnpm install --frozen-lockfile
npm exec --yes --package=pnpm@12.23.0 -- pnpm check
npm exec --yes --package=pnpm@12.23.0 -- pnpm db:validate
npm exec --yes --package=pnpm@12.23.0 -- pnpm db:generate
npm exec --yes --package=pnpm@12.23.0 -- pnpm db:local:verified -- db:test:rls
npm exec --yes --package=pnpm@12.23.0 -- pnpm db:local:verified -- auth:local:integration
```

Use the verified local database wrapper for any command that reads/writes local application data.
Never point local development commands or `.env` at a hosted database. For migration preparation,
follow the explicit staging migration gate in [STAGING_DEPLOYMENT.md](./STAGING_DEPLOYMENT.md).

## Production release boundary

This guide does not configure production deployment. External email, real customer/supplier data,
production document scanning/retention, commercial artwork licensing, custom domains, legal/privacy
review, high-availability database operations, backups/restore validation, incident response, and
release approval remain open. Payments, inventory, ordering, checkout, dispatch and real LPG sales
remain disabled and out of scope.
