# AeLPG

AeLPG is a digital LPG marketplace and business operations foundation for authorized LPG suppliers
in the Philippines. Phase 2 authentication and tenant security are implemented and verified against
local services. Phase 2.5 is adding the shared brand asset and design foundation. Ordering, payments,
supplier onboarding, and production operations are not live.

## Current scope

- `apps/customer-web`: responsive customer landing, email authentication, profile/settings, and TOTP MFA.
- `apps/api`: NestJS REST API with provider-verified sessions, account/profile routes, RBAC, tenant
  guards, admin restrictions, audit, and database readiness checks.
- `packages/database`: PostgreSQL/PostGIS, Prisma schema/migrations, RLS, and a least-privilege runtime
  role.
- `packages/types`, `packages/validation`, and `packages/constants`: shared contracts and policy data.
- `packages/assets` and `packages/ui`: typed brand asset paths, tokens, and reusable web components.
- `assets/`: preserved ElevenCreative originals, processed artwork, manifest, license review, and
  development-only gallery.

Partner, delivery, analytics, and native mobile applications remain planned work. See the product
roadmap and development backlog before expanding scope.

## Requirements

- Node.js 22.12 or later in the Node 22 line
- pnpm 12.23.0
- Docker Compose for local Postgres/PostGIS and Supabase Auth

## Local setup

1. Install pnpm 12.23.0.
2. Copy `.env.example` to `.env` only if a local `.env` does not already exist.
3. Install dependencies with `pnpm install --frozen-lockfile`.
4. Start the local database with `docker compose -f docker-compose.yml up -d postgres`.
5. Run `pnpm db:bootstrap-app-role`, `pnpm db:migrate:deploy`, and `pnpm db:generate` against this
   local database only.
6. Start local Supabase Auth with `pnpm auth:local:start`, then run `pnpm auth:local:env`.
7. Start the apps with `pnpm dev`.

The customer app uses port 3000 and the API uses port 4000. Local Supabase Auth uses ports
54420–54429 and a separate database from application Postgres on 5432. Health routes are `/health`,
`/health/live`, and `/health/ready`. Swagger is available at `/api/docs` when
`API_DOCS_ENABLED=true`.

## Checks

Run `pnpm check` for formatting, lint, type checking, tests, and production builds. Run
`pnpm db:validate` for Prisma schema validation, `pnpm db:test:rls` for database isolation checks,
and `pnpm auth:local:integration` for local provider integration coverage.

## Brand assets

Use `pnpm assets:validate` to check asset files and registry references, `pnpm assets:process` to
rebuild processed derivatives, and `pnpm assets:package` to create and integrity-check the actual
`exports/AeLPG-Brand-Assets.zip` archive. `pnpm assets:download` is an explicit operation that reads
fresh ElevenCreative generation metadata from stdin; it is never part of a build. See
[`assets/README.md`](./assets/README.md), [`docs/ASSET_REGISTRY.md`](./docs/ASSET_REGISTRY.md), and
[`docs/DESIGN_SYSTEM.md`](./docs/DESIGN_SYSTEM.md).

## Status

Local authentication and tenant security are implemented; they are not a production deployment.
Supplier verification, inventory, ordering, payments, delivery, production provider configuration,
and legal/regulatory review remain future work. AELPG-003A uses concept 01 as a provisional logo;
owner approval and applicable commercial-use rights remain pending. See development progress and
known issues.
