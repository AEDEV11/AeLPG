# AeLPG Agent Instructions

## Project goal

Build AeLPG as a secure, modular LPG marketplace and business operations platform for the
Philippines. Support authorized suppliers and lawful fulfillment. Phase 3 implements supplier
onboarding, compliance, branch management, and the product catalog; ordering, payments, and live LPG
operations are not active.

## Architecture

- Use a pnpm and Turborepo monorepo.
- Keep the initial backend a modular NestJS monolith with PostgreSQL/PostGIS and Prisma.
- Active applications are apps/customer-web and apps/api. Do not add future app shells before their
  phase is active.
- Put cross-application contracts, validation, constants, and TypeScript settings in packages/.
- Keep business rules out of web pages and controllers. Introduce domain modules only when their
  acceptance criteria are being implemented.

## Coding standards

- Use strict TypeScript and validated inputs.
- Preserve existing behavior and keep dependencies limited to an accepted need.
- Handle failures explicitly; do not suppress exceptions or claim incomplete integrations work.
- Keep UI responsive and accessible. Do not add a button without a working destination or action.
- Add comments for security assumptions and non-obvious business invariants, not obvious code.

## Security and privacy

- Never commit credentials, production customer data, or private supplier documents.
- Do not trust client-provided prices, permissions, tenant identifiers, or financial values.
- Enforce authorization and tenant ownership in the server and database before implementing tenant
  data access.
- Keep the API runtime on the `aelpg_app` least-privilege role. Use `DIRECT_DATABASE_URL` only for
  local migrations and explicit operator tooling.
- Keep Supabase Auth credentials and provider sessions in Supabase. Application profiles and
  authorization records live in PostgreSQL; document the separate-database lifecycle and do not
  imply a cross-database foreign key exists.
- Verify provider claims before setting the transaction-local `aelpg.user_id` RLS context. The API
  process remains inside that trust boundary.
- Do not enable real payments, production infrastructure, or live LPG operations in this phase.
- Do not claim legal or regulatory compliance from software controls alone.
- Keep health responses minimal and avoid exposing configuration or dependency details.

## Development workflow

1. Read the exact prompt for the active phase from `docs/prompts/` before implementation. For
   Phase 3, use `docs/prompts/PHASE_03_SUPPLIER_MANAGEMENT.md`. Do not reconstruct a missing prompt;
   record that it is unavailable and request its source before implementing prompt-specific criteria.
2. Read `docs/MASTER_PLAN.md`, `docs/DEVELOPMENT_PROGRESS.md`, `docs/DEVELOPMENT_BACKLOG.md`,
   `docs/SYSTEM_ARCHITECTURE.md`, `docs/SECURITY_POLICY.md`, `docs/TENANT_ISOLATION.md`,
   `docs/KNOWN_ISSUES.md`, `docs/DESIGN_SYSTEM.md`, and
   `docs/DASHBOARD_DESIGN_GUIDELINES.md`, plus the relevant domain documents.
3. Make the smallest coherent change that satisfies the acceptance criteria.
4. Add or update focused tests for changed behavior.
5. Run relevant checks and report their actual results.
6. Update progress, backlog, known issues, and technical documentation as needed.
7. Record architectural changes as an ADR.

## Approved commands

- pnpm dev, pnpm build, pnpm lint, pnpm typecheck, pnpm test, pnpm check
- pnpm db:validate, pnpm db:generate
- pnpm db:migrate:dev only against the local development database
- pnpm db:migrate:deploy only against the local development database
- pnpm db:bootstrap-app-role, pnpm db:test:rls
- pnpm auth:local:start, pnpm auth:local:env, pnpm auth:local:status
- pnpm auth:local:integration only against local Supabase and Postgres
- docker compose -f docker-compose.yml up -d postgres for local database development

Use the lockfile and pnpm install --frozen-lockfile in CI. Do not run migrations against shared or
production databases without a separately approved release procedure.

## Files requiring special care

- packages/database/prisma/migrations/: append migrations; do not rewrite an applied migration.
- Environment files, certificates, keys, and provider configuration: never commit secrets.
- Compliance, API security, and threat-model documents: keep claims evidence-based and mark reviews
  that remain open.
- GitHub workflow files: use least privilege and do not add production deployment steps in the
  foundation phase.

## Prohibited actions

- Do not delete or overwrite unrelated user files.
- Do not weaken security controls to make checks pass.
- Do not introduce destructive migrations without explicit approval.
- Do not deploy, activate a real payment provider, send external communications, or spend money.
- Do not fabricate test results, provider integrations, supplier approvals, or compliance status.

## Definition of done

A change is done when its acceptance criteria are satisfied, relevant checks pass, security and
database effects are reviewed, documentation is current, and remaining issues are recorded. A
scaffold is not a completed business feature.
