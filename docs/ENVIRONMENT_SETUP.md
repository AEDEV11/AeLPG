# Environment Setup

## Requirements

- Node.js 22.12 or later in the Node 22 major line
- pnpm 12.23.0 (pinned in `package.json`)
- Docker Engine/Compose for local Postgres/PostGIS and local Supabase

## Local setup

1. Copy `.env.example` to `.env` only if `.env` does not already exist. Keep local-only values out
   of version control.
2. Install the exact locked workspace with `pnpm install --frozen-lockfile`.
3. Start application Postgres/PostGIS with `docker compose -f docker-compose.yml up -d postgres`.
4. Create the local least-privilege runtime role and apply append-only migrations:

   ```sh
   pnpm db:bootstrap-app-role
   pnpm db:migrate:deploy
   pnpm db:generate
   ```

   These commands are for the local development database only. Do not point them at a shared or
   production URL.

5. Start the isolated local Supabase Auth stack and generate ignored local keys:

   ```sh
   pnpm auth:local:start
   pnpm auth:local:env
   ```

6. Start the web/API apps with `pnpm dev`. The web app uses port 3000 and the API uses port 4000.
   Auth routes, password recovery, email callback, profile settings, and TOTP setup are available
   from the customer site.

AeLPG Supabase runs on ports 54420–54429 and a separate loopback Docker network. This keeps the
application database on 5432 and avoids conflicts with another Supabase stack already running on
this workstation.

## Environment ownership

- Root `.env`: API database URLs, server-only Supabase secret, publishable key, and local settings.
- `apps/customer-web/.env.local`: Supabase URL and publishable key plus local API URL only.
- `DIRECT_DATABASE_URL`: migrations, runtime-role bootstrap, and explicit administrator CLI only.
- `DATABASE_URL`: API runtime connection as `aelpg_app`.
- `pnpm dev` validates that `DATABASE_URL` targets loopback database `aelpg` as `aelpg_app` before
  launching Turbo. Turbo passes this value only to the API dev task. Set the local runtime URL
  explicitly if the ignored root `.env` contains a hosted or shared target.
- Production API configuration must not include `DIRECT_DATABASE_URL` or the application-role
  bootstrap password. The API environment validator requires the runtime database and Supabase
  server credentials in production and does not require the operator connection.
- `SUPABASE_SECRET_KEY`: server-side only. Never rename it with a `NEXT_PUBLIC_` prefix.
- Local provider key files are ignored and written with mode 0600. Do not copy local keys into tracked
  files or production settings.

## Local verification

```sh
pnpm db:validate
pnpm db:test:rls
pnpm auth:local:integration
pnpm check
```

The authentication integration command builds the database/API packages, starts an isolated API on
port 4101 by default, runs signup/login/recovery/refresh/TOTP/admin/suspension/logout checks, and
stops only the process it started. Set `API_TEST_PORT` to another free port if 4101 is occupied.
The AELPG-004 integration workflow also exercises private compliance uploads and authorized
downloads against local Supabase Storage; the bucket remains private.

## Troubleshooting

- Confirm Node satisfies the Node 22 engine range and pnpm reports 12.23.0.
- Confirm Postgres is healthy and the `aelpg_app` role exists before applying migrations.
- Confirm local Supabase status before running `pnpm auth:local:env`.
- Do not stop unrelated Docker containers or change another stack's ports to make AeLPG start.
- `pnpm auth:local:status` reports local stack status. It does not print generated keys in this
  documentation.
