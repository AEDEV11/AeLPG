# Private cloud staging deployment preparation

**Task:** AELPG-INFRA-001

**Status:** Prepared, not deployed

**Date checked:** 2026-11-30

## AELPG-INFRA-002 actual deployment discovery

**Status:** `BLOCKED` — the owner-set recurring spend cap is `$0/month`. The target architecture's
current planning estimate is approximately `$110/month` before taxes, backups, and usage overages.
No paid plan, billable service, hosted migration, or production service was created or changed.

The GitHub connector verified `AEDEV11/AeLPG` is public. PR [#10](https://github.com/AEDEV11/AeLPG/pull/10)
merged the scanner startup fix to `main`; its subsequent Quality checks run failed after ClamAV
started healthy because the scanner test rejected the blank optional `SMTP_HOST` from `.env.example`.
Follow-up PR [#11](https://github.com/AEDEV11/AeLPG/pull/11) fixes this. Quality checks run
`46411306041` and Secret scan run `46411305959` both passed. PR #11 is open and has no recorded
review yet.

Vercel CLI returned `Logged out`; Railway CLI returned `Unauthorized`. No project/service inventory
or deployment URL could be read from either provider. The authenticated Supabase CLI listed an
existing `AeLPG` project in `ap-northeast-1` (Tokyo), status `ACTIVE_HEALTHY`, PostgreSQL 17.12.0.002.
It was not linked, modified, or treated as the staging project. Provider secrets and project API
keys were not retrieved. GitHub auth works through its connected integration.

Deployment remains blocked until an explicit nonzero monthly budget is approved, Vercel and Railway
access is available, the Supabase project is confirmed as a staging target or a compatible free
target is approved, and cloud artwork usage rights are resolved. The local CI/scanner work and its
evidence are recorded in [TEST_RESULTS.md](./TEST_RESULTS.md).

This guide prepares the current Phase 3 monorepo for a protected staging environment. It does not
itself authorize hosted migrations, external email, or publication of artwork. AELPG-INFRA-002
separately authorized source changes and deployment preparation within the `$0/month` cap.

## 1. Local repository state

- At task start, the checkout was clean on `main` at `9b4c5b1`, tracking `origin/main`; the original
  local baseline is `984aab0fb29aadfcd69e155f2cd075626fbab825`.
- At AELPG-INFRA-002 inspection, `main` contains merged PR #10 at merge commit `7f0f63b`; the
  repository visibility is public. The scanner/SMTP correction is on PR #11, commit `337e9de`; both
  GitHub Actions checks passed and the PR remains open for review.
- The Phase 3 implementation and deployment preparation are represented in commits. The current
  `origin` fetch/push URL is configured; GitHub confirms repository visibility is public. Branch
  protection and deployment environment rules remain unverified.
- The API, notifications, roles, branches, Admin and Partner routes remain in the existing apps.
  Customer, Partner, invitation and Admin experiences are routes in the single
  `apps/customer-web` Next.js app.
- Local Node is 22.23.1. The shell pnpm shim reports 11.25.0, so use the repository-pinned 12.23.0
  through `npm exec --yes --package=pnpm@12.23.0 -- pnpm ...` until the global shim is corrected.
- The local application database is distinct from the AeLPG Supabase Auth/Storage service. The
  actual local Postgres image is PostgreSQL 16.9, PostGIS 3.5.2, with 20 successful Prisma
  migrations and a non-superuser, non-BYPASSRLS `aelpg_app` role.

## 2. GitHub setup

1. GitHub confirms `AEDEV11/AeLPG` is **public**. If the owner requires private source visibility,
   change that separately in the owner account; no visibility change was made here.
2. Review and preserve current branch rules. Require a pull request, review, passing checks, no
   force push and no deletion on `main` before deployment promotion.
3. Require the existing **Quality checks** and **Secret scan** jobs before merge. PR #10 is merged;
   its latest Quality checks run failed in scanner verification due to blank optional SMTP config.
   Keep workflow permissions read-only unless a reviewed job has a concrete need for more.
4. Verify required reviewers and branch restrictions before adding deployment credentials. Keep
   deployment manual until those controls are confirmed; do not create a deployment workflow during
   staging setup.
5. Use the follow-up CI-fix branch after both checks pass. Do not merge if GitHub requires a human
   review that has not been provided.

## 3. Vercel project

1. In Vercel, **Add New → Project**, import the private GitHub repository, and select the existing
   repository. Keep one project; do not create separate Customer, Partner, or Admin projects.
2. Set **Root Directory** to `apps/customer-web`. Enable **Include source files outside of the root
   directory** so pnpm workspace packages and the asset registry remain available during the build.
3. Use the Next.js framework settings from [apps/customer-web/vercel.json](../apps/customer-web/vercel.json):
   install `pnpm install --frozen-lockfile`, build `pnpm build`, no output-directory override. Set
   Node.js to 22; the repository pins pnpm 12.23.0 in `package.json`.
4. After an owner chooses the staging branch, set it as the Vercel production branch for this
   staging-only project. Assign no public custom domain. In **Settings → Deployment Protection**,
   select **All Deployments** and **Vercel Authentication**. Verify access in a signed-out browser.
5. Add Vercel environment values from [ENVIRONMENT_VARIABLES.md](./ENVIRONMENT_VARIABLES.md), scoped
   to the staging environment. Set `AELPG_STAGING=true`; set `NEXT_PUBLIC_SITE_URL` to the stable
   protected Vercel origin and align `NEXT_PUBLIC_API_URL` with the Railway API origin. Do not set
   API service credentials in Vercel.
6. Keep Preview secrets absent unless an owner approves a separate test environment. Set up the
   Supabase Auth redirect allowlist only for the exact stable staging host and required callback
   paths. Do not add a broad `*.vercel.app` wildcard for previews.
7. Confirm PWA metadata and static asset paths build. The `prepare-public-assets.mjs` build step
   copies only paths referenced by `packages/assets/src/index.ts` and rejects originals, preview
   galleries, manifests, and private document paths. However, Vercel's monorepo build source still
   includes repository files outside the app root. Do not connect/import or run a hosted build until
   the owner verifies appropriate staging rights for source artwork or approves a filtered source
   bundle. The current usage license is not cleared for cloud upload.

Vercel preview and staging pages emit noindex metadata and an `X-Robots-Tag` response header. This is
not access control; Vercel Deployment Protection must stay enabled on every URL.

## 4. Railway project

1. Create one Railway project and one `staging` environment. Keep API, PostGIS and ClamAV in the
   same environment and region so private networking can resolve between them.
2. Create an **API** service from the private repository. Use repository root context, Dockerfile
   path `apps/api/Dockerfile`, and no build/deploy pre-command. The image installs pinned pnpm,
   generates Prisma, builds workspace dependencies, and deploys only production packages. Set
   health-check path `/health/ready`; the app now respects Railway's injected `PORT`. Assign an HTTPS
   service domain for the browser API and configure the exact Vercel staging origin in
   `API_CORS_ORIGINS`.
3. Create a **PostGIS** service using `infra/postgis/Dockerfile`. Attach a persistent volume at
   `/var/lib/postgresql/data`; set `PGDATA=/var/lib/postgresql/data/pgdata`. Keep it private, do not
   create a TCP proxy or public domain, and set database initialization credentials in Railway's
   secret manager. Use the same service for Postgres/PostGIS only; do not use Supabase Auth's DB for
   application data.
4. Create the runtime role `aelpg_app` with only required login/schema/table/sequence/function
   privileges. It must not be superuser, `BYPASSRLS`, or able to create databases/roles. The API's
   `DATABASE_URL` must identify that role. Store the Postgres admin URL separately from the API.
5. Create the **ClamAV** service from root context with Dockerfile path `infra/clamav/Dockerfile`.
   Do not add a public domain. Attach a persistent volume at `/var/lib/clamav`. Set private scanner
   DNS through Railway's project networking; API `CLAMAV_HOST` is the scanner's private hostname
   and `CLAMAV_PORT=3310`. Let the health endpoint use Railway's `PORT` (normally set to 8080) and
   set the health path `/health/ready`; allow 900 seconds for the initial signature load.
6. Keep API `EMAIL_PROVIDER=disabled`; leave `API_DOCS_ENABLED=false`. Never set
   `DIRECT_DATABASE_URL` or `DATABASE_APP_PASSWORD` on the API service.
7. Configure volume backups, restore practice, spend alerts and a resource cap before test data is
   written. Railway's HTTP health checks run at deployment activation; they do not continuously
   monitor the service after activation. Add separate operational monitoring before relying on it.

## 5. Hosted database migration gate

No hosted migration has been authorized or run. The local-only target guard remains unchanged. Do
not set a hosted URL in `.env` or call the local migration shortcut against a cloud database.

After owner approval and resource provisioning, use a manually started, temporary Railway migration
runner in the **staging** environment, not the API service:

1. Confirm the empty staging target and create a Railway volume backup. Verify the service name,
   private hostname, `aelpg` database, `aelpg` operator role, Postgres 16, PostGIS 3.5.2, and
   availability of `postgis`, `fuzzystrmatch`, `postgis_tiger_geocoder`, and `postgis_topology`.
2. Set `DIRECT_DATABASE_URL` and `DATABASE_APP_PASSWORD` only on that temporary runner. Use a reviewed
   command to create the restricted `aelpg_app` role, then apply migrations with
   `pnpm --filter @aelpg/database exec prisma migrate deploy`. Never configure this as API startup
   or a pre-deploy command; never run it without the owner's explicit staging-migration approval.
3. Verify all 20 migration records, role attributes, RLS/function policies and audit behavior, then
   set API `DATABASE_URL` to the runtime-role private connection. Remove the runner's direct URL and
   operator password after the migration job exits.
4. Capture the check output without passwords, URLs, user data, or tokens. If any extension or
   migration differs from local, stop and resolve compatibility before creating records.

The runner is a documented future operation, not a deployed workflow. The current task did not
create a Railway project or prove remote migration compatibility.

## 6. Supabase staging project

1. Create a distinct staging project for Auth and Storage; never reuse the local Auth project or a
   production project. Set the staging project's URL and publishable/secret keys directly in the
   provider dashboards and secret managers.
2. In **Authentication → URL Configuration**, use the protected Vercel staging URL as Site URL and
   allow only exact callback paths required by the existing app (`/auth/callback`, `/verify-email`,
   `/auth/reset-password`, and `/invitation`). Avoid broad preview wildcards.
3. In **Authentication → Sign In / Providers**, enable email confirmation. Configure recovery and
   one-time-code expiry according to the staging policy. Enable TOTP MFA and verify privileged Admin
   actions still require AAL2.
4. Do not configure a production SMTP sender. Auth registration, verification and password recovery
   cannot be fully tested against hosted Supabase until the owner approves a controlled staging
   sender and test recipients. Keep API notification email delivery disabled.
5. In **Storage**, create the private `supplier-compliance` bucket with a 4 MiB limit and allowed
   PDF/JPEG/PNG MIME types. Confirm private access/RLS, quarantine flow, tenant checks, signed URL
   expiry and no-store downloads through the API. Keep the secret key server-side.

## 7. CI and deployment sequence

1. Verify GitHub repository privacy and branch protection.
2. Review the prepared branch and obtain owner approval before merge or promotion. The existing
   remote tracking branch has no pull request as of this report.
3. After an explicitly approved push, require both repository CI jobs to pass on the staging change.
4. Create provider projects manually and configure Vercel/Railway settings above. Keep auto-deploy
   off until the correct protected branch, environments and access controls have been verified.
5. Run the one-shot migration runner only after the separate database gate is explicitly approved.
6. Deploy the protected web/API/scanner services manually, use fictional records, verify access,
   uploads, scanning, tenant isolation, health and backups, and then record the run.
7. Keep automatic production deployment disabled. Do not register a production domain or enable
   email, payments, ordering or LPG operations as part of staging.

## 8. Local readiness checks

Use the pinned pnpm invocation for checks. None of the following should contain a hosted database
URL or production credential:

```sh
npm exec --yes --package=pnpm@12.23.0 -- pnpm check
npm exec --yes --package=pnpm@12.23.0 -- pnpm db:validate
npm exec --yes --package=pnpm@12.23.0 -- pnpm db:generate
npm exec --yes --package=pnpm@12.23.0 -- pnpm db:local:verified -- db:test:rls
# Start this only if the local ClamAV service is not already running.
npm exec --yes --package=pnpm@12.23.0 -- pnpm scanner:local:start
npm exec --yes --package=pnpm@12.23.0 -- pnpm scanner:local:test
npm exec --yes --package=pnpm@12.23.0 -- pnpm db:local:verified -- auth:local:integration
npm exec --yes --package=pnpm@12.23.0 -- pnpm assets:validate
npm exec --yes --package=pnpm@12.23.0 -- pnpm audit --prod --audit-level=high
docker compose -f docker-compose.yml config --quiet
docker build -f apps/api/Dockerfile -t aelpg-api-staging-check .
docker build -f infra/clamav/Dockerfile -t aelpg-clamav-staging-check .
docker build -f infra/postgis/Dockerfile -t aelpg-postgis-staging-check .
```

The scanner start command verifies the image pin and waits up to 20 minutes for its health check so
integration tests cannot race the initial signature load. If the local scanner is already running,
keep its existing lifecycle and run the checks directly.

No hosted resources or cloud credentials are needed for these local checks. The actual staging
health, provider redirects, protected deployment access, costs, and remote migrations can be verified
only after owner provisioning and approval.

## Official references

- [Vercel monorepos](https://vercel.com/docs/monorepos), [build configuration](https://vercel.com/docs/builds/configure-a-build), [deployment protection](https://vercel.com/docs/deployment-protection)
- [Railway monorepos](https://docs.railway.com/deployments/monorepo), [private networking](https://docs.railway.com/networking/private-networking/how-it-works), [health checks](https://docs.railway.com/deployments/healthchecks), [volume backups](https://docs.railway.com/volumes/backups)
- [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls), [Auth security checklist](https://supabase.com/docs/guides/security/production-checklist), [private storage buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals), [file limits](https://supabase.com/docs/guides/storage/uploads/file-limits)
- [PostGIS image release notes](https://hub.docker.com/r/postgis/postgis)
