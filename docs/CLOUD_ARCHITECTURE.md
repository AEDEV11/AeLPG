# Proposed private staging architecture

**Status:** Proposed staging architecture only. Vercel and Railway access is unauthenticated; an
existing Supabase `AeLPG` project was discovered in Tokyo but was not linked or changed. The
AELPG-INFRA-002 spend authorization is `$0/month`; no billable resources or hosted migrations were
created. This is not a production architecture approval.

```mermaid
flowchart LR
  B[Authorized staging user] -->|Vercel Authentication| W[One Next.js app<br/>Customer, Partner, Admin]
  W -->|HTTPS, bearer token| A[Railway NestJS API]
  W -->|Auth SDK, publishable key| S[Dedicated Supabase staging project<br/>Auth + private Storage]
  A -->|Verify claims, Storage operations| S
  A -->|Private service network| D[Railway PostgreSQL 16<br/>PostGIS 3.5.2]
  A -->|Private TCP 3310| C[Railway ClamAV 1.5.5<br/>no public domain]
```

## Service boundaries

- **Vercel:** one project rooted at `apps/customer-web`. Customer, Partner, invitation, Admin,
  authentication, and notification routes stay in the existing Next.js app. Vercel Authentication
  protects every deployment. Staging has no public custom domain.
- **Railway API:** `apps/api/Dockerfile` builds the existing NestJS workspace from the repository
  root. The API needs an HTTPS domain because browsers call it directly. CORS is restricted to the
  exact staging web origin; CORS is not an authorization control. Provider-verified identity,
  server-side permission checks, RLS, and tenant ownership remain authoritative.
- **Railway application database:** a separate Postgres service uses the locally verified
  `postgis/postgis:16-3.5` amd64 image digest, `sha256:94146ac37bc61e2322f88016056c5920729cb8c64c8542ed590af8fc2abdac07`.
  The current local image reports PostgreSQL 16.9, PostGIS 3.5.2 and all four migration extensions.
  Do not follow the newer PostGIS 3.7 tag: the upstream image release notes say the tiger geocoder
  is no longer included, while an existing AeLPG migration creates it. Recheck versions and
  `pg_available_extensions` before any hosted migration.
- **Railway ClamAV:** `infra/clamav/Dockerfile` pins the locally verified ClamAV 1.5.5 amd64 digest.
  Expose only the Railway private service DNS on scanner TCP port 3310. The health probe on the
  platform `PORT` must answer only inside the Railway deployment; do not assign a public domain.
  Mount persistent storage at `/var/lib/clamav` for signature databases and keep scanning
  fail-closed.
- **Supabase:** create a dedicated staging project for Auth and private Storage. Do not put AeLPG
  application tables in that project's Auth database. The application DB and Supabase project are
  separate database/provider boundaries; no cross-database foreign key exists.

## Database roles and migration boundary

The API receives only `DATABASE_URL` for `aelpg_app`. It must remain `NOSUPERUSER`,
`NOBYPASSRLS`, and without database/role creation privileges. `DIRECT_DATABASE_URL` and
`DATABASE_APP_PASSWORD` belong only to a manually started, one-shot staging migration/bootstrap
runner after owner approval. Never place them in the API service. The API startup does not migrate.

Before the first staging migration, back up the empty staging volume, verify the Railway service,
private hostname, database name, PostgreSQL and PostGIS versions, and all required extensions. Then
create the runtime role, apply the reviewed migrations from the one-shot runner, verify the 20
migration records, RLS, function ACLs/search paths, tenant tests and audit behavior, and remove the
operator connection from the runner. No staging target is currently available, so this compatibility
check remains pending.

The pinned PostGIS container is a single-node, operator-managed service. Railway volume persistence
is not a substitute for scheduled backups, tested restores, patch planning, or high availability.
Configure a daily backup and exercise a restore before keeping staging data. Keep database public
TCP proxy disabled.

## Staging limits

No production email provider, real customer/supplier data, real compliance evidence, payments,
checkout, inventory, live sales, delivery dispatch, or production domain is configured. Use only
fictional test identities and documents. Keep email delivery disabled until an owner approves a
controlled staging SMTP sender and recipient set. Commercial-use licensing for generated assets is
still pending; since a monorepo build source would transmit files outside the app root to the host,
no Git/Vercel source import or hosted build may occur until the owner confirms staging rights or
approves a filtered source bundle.

## Provider references

- [Vercel monorepos](https://vercel.com/docs/monorepos) and [build configuration](https://vercel.com/docs/builds/configure-a-build)
- [Vercel deployment protection](https://vercel.com/docs/deployment-protection)
- [Railway monorepo deployment](https://docs.railway.com/deployments/monorepo), [private networking](https://docs.railway.com/networking/private-networking/how-it-works), and [Dockerfiles](https://docs.railway.com/builds/dockerfiles)
- [Railway volume backups](https://docs.railway.com/volumes/backups)
- [Supabase Auth redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls), [private buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals), and [upload limits](https://supabase.com/docs/guides/storage/uploads/file-limits)
- [PostGIS Docker image and version notes](https://hub.docker.com/r/postgis/postgis)
