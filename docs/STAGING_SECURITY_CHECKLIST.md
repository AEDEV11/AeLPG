# Private staging security checklist

No staging deployment is verified. AELPG-INFRA-002 is blocked by the `$0/month` spend cap and
missing Vercel/Railway CLI authentication. No provider settings or hosted resources were changed.

## Repository and CI

- [x] Repository visibility checked through GitHub: `AEDEV11/AeLPG` is **public**. This does not
      protect deployments; require Vercel Authentication on every staging deployment.
- [ ] Confirm the desired source-repository visibility with the owner before changing it. No
      visibility change was made.
- [ ] Verify `main` branch rules and required CI status checks before staging promotion.
- [ ] Protect `main`: require pull requests, required reviews, no force pushes/deletions, and required
      CI quality and secret-scan status checks.
- [ ] Keep workflows read-only except where a reviewed integration needs more; do not add deployment
      credentials until the staging environment is provisioned and approval gates are configured.
- [ ] Require a human reviewer on any GitHub staging environment; verify that the public-repository
      environment approval rule is active before adding deployment credentials.
- [ ] Confirm `.env*`, private supplier files, generated archives, browser state, and signed URLs are
      ignored and absent from the proposed commit.

## Vercel

- [ ] Project root is `apps/customer-web`; enable workspace files outside the root directory.
- [ ] Use Node.js 22 and the root-pinned `pnpm@12.23.0`; install with `pnpm install --frozen-lockfile`
      and build with `pnpm build`.
- [ ] Set staging as the production branch only after owner approval; assign no public custom domain.
- [ ] In Deployment Protection, choose **All Deployments** with Vercel Authentication. Do not enable
      shareable protection bypasses for test links.
- [ ] Set `AELPG_STAGING=true` in the staging build environment. Verify HTML robots metadata and
      `X-Robots-Tag: noindex, nofollow, noarchive`; keep the deployment protection enabled because
      noindex is not access control.
- [ ] Restrict Preview environment variables; do not put staging Supabase or API values on branches
      accessible to unreviewed contributors.
- [ ] Verify the deployment bundle serves only files referenced by `@aelpg/assets`; the preparation
      script excludes originals, the gallery, manifests and private documents.

## Railway

- [ ] Create one dedicated `staging` environment with API, PostGIS and ClamAV in one region.
- [ ] API uses the root workspace context and `apps/api/Dockerfile`; no migration command is part of
      image startup or pre-deploy.
- [ ] Set the API health check to `/health/ready`; verify the app binds to Railway's injected `PORT`.
- [ ] Assign an HTTPS API domain only as needed for the protected frontend; set CORS to the exact
      staging web origin. Keep docs disabled, use fake records and monitor API logs for personal data.
- [ ] PostGIS uses the pinned 16.9 / 3.5.2 image digest, a persistent volume at
      `/var/lib/postgresql/data`, and `PGDATA=/var/lib/postgresql/data/pgdata`.
- [ ] Do not assign the PostGIS service a public domain or TCP proxy. Enable daily backups and test a
      restore. The app service receives only the `aelpg_app` URL.
- [ ] ClamAV uses the pinned 1.5.5 digest, private networking only, 4 GB/2 CPU ceiling, persistent
      `/var/lib/clamav` signature volume, startup/health-check timeout of at least 900 seconds, and
      bounded scan timeouts. Confirm API upload eligibility fails closed while scanner is down.
- [ ] Do not expose `DIRECT_DATABASE_URL`, `DATABASE_APP_PASSWORD`, or the Postgres admin password
      to the API. Use a temporary migration runner only for an owner-approved migration window.
- [ ] Set resource alerts/spend limits and review CPU, memory, volume, egress and backup use monthly.

## Supabase

- [ ] Create a separate staging Supabase project for Auth and private Storage; use no production
      users, keys, buckets or documents.
- [ ] Enable email confirmation and recovery; use a controlled staging SMTP sender only after
      approval. Keep the API notification `EMAIL_PROVIDER=disabled` until its production/staging adapter
      and recipient policy are approved.
- [ ] Set Site URL to the exact protected staging web origin and allow only exact callback paths and
      the required local development origin. Avoid broad wildcard redirect patterns.
- [ ] Enable TOTP and verify that privileged Admin routes still require AAL2.
- [ ] Create the `supplier-compliance` bucket as private; set 4 MiB maximum and only PDF/JPEG/PNG
      content types. Preserve RLS and server-side tenant authorization.
- [ ] Keep `SUPABASE_SECRET_KEY` server-only. Verify no storage route creates long-lived public
      signed URLs or returns documents to another tenant.

## Application and data

- [ ] Use fictional identities and synthetic test documents; do not enter real supplier/customer
      data or genuine compliance documents.
- [ ] Confirm account suspension, tenant isolation, least-privilege runtime DB role, function ACLs,
      audit logging, rate limits, invitation expiry/replay and notification recipient isolation.
- [ ] Noindex metadata/headers are verified, but all-deployment access protection remains enabled.
- [ ] External email, payments, ordering, checkout, production hosting, public assets, and real LPG
      operations remain disabled until separately approved.
- [ ] Capture a rollback plan, backup/restore result, incident contact, and cost ceiling before
      allowing test activity.
