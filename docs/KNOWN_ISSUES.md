# Known Issues and Open Questions

## Phase 3 blockers and limitations

- The local ClamAV 1.5.5 scanner is now pinned, loopback-only, health checked and verified with clean
  PDF/JPEG/PNG fixtures, EICAR detection, and a full real scanner-backed Auth/Storage integration.
  Unavailable, failed, infected and timed-out scans remain quarantined. Production scanner
  deployment, signature monitoring, retention, alerting and incident response remain required.
- Authenticated fictional Partner dashboard was visually inspected. A fresh local Admin browser
  sign-in reached the protected Admin route and displayed the expected `Administrator access
required` gate for a user without a platform role. No privileged Admin dashboard state was
  captured, and browser MFA enrollment was not completed. A later stale browser session, after its
  local test identity was revoked, redirected repeatedly; this does not establish a fresh-login
  failure. The Phase 3 responsive/accessibility sweep was not completed. No axe-core scanner,
  screen-reader verification or 200%/400% zoom results are available.
- Local SMTP catcher delivery is implemented and verified. Supabase Inbucket web UI is mapped on
  loopback port 54424, but its configured SMTP host port 54425 is not mapped in the running
  container. The integration runner safely reached internal port 1025 on the AeLPG Docker network;
  the full local delivery test passed. The stack was not restarted because that would interrupt
  running Auth/Storage sessions and the integration path works. Direct host SMTP remains unavailable.
  Local provider acceptance is not inbox delivery. Production email remains disabled; Resend is only
  a candidate.
- An early `pnpm dev` launch showed Turbo strict environment filtering could drop an explicit local
  database override. One read-only `/auth/me` request reached the hosted `DATABASE_URL` from ignored
  `.env` and failed because that schema lacked the profile table. The process was stopped; no
  migration or write was issued to the hosted target. Local startup now rejects non-loopback or
  non-`aelpg_app` runtime targets before launching Turbo, and the API-only Turbo task declares
  `DATABASE_URL` so the validated override reaches the API. Accepted and rejected URL shapes were
  checked locally.
- PostgreSQL logs contain two `statement_timeout` cancellations in the reviewed 96-hour window
  (2026-11-30 05:02 UTC and 06:49 UTC). One previously surfaced to the integration run during
  supplier membership revocation; the other event cannot be attributed because statement/duration
  logging is disabled. The `aelpg_app` role and API pool both enforce 1,500 ms. Three subsequent full
  integrations succeeded with branch/supplier revocation latencies of 55.56/52.28 ms,
  42.71/36.14 ms, and 59.33/91.21 ms. The cause remains unconfirmed; no timeout change or mutation
  retry is justified. Separately, one Prisma CLI provisioning run produced a transient Node/WASM
  `memory access out of bounds` failure; subsequent runs passed, and the cause remains unknown.
  See `DATABASE_PERFORMANCE.md` and monitor correlated query, pool and connection diagnostics.
- Auth identities and AeLPG profiles live in separate databases. Verified API access provisions the
  profile; no cross-database foreign key or provider deletion webhook exists. Use a trusted provider
  event or controlled reconciliation before production.
- Transaction-local `aelpg.user_id` is trusted only after API provider-claim verification. A
  compromised API process could set the context; database RLS protects against missing tenant filters
  and application query mistakes, not a compromised API host.
- API rate limiting is process-local and resets on restart. Multi-instance deployments need a shared
  limiter or trusted edge enforcement.
- Local private Storage is configured and tested only on local Supabase. The read-only
  `storage:local:reconcile` command found zero orphan/missing objects after integration cleanup.
  Automated repair, production Storage access, retention, deletion, backup/restore, monitoring and
  credential rotation are not configured.
- No production Auth project, production email, hosted database, deployment, backups, monitoring,
  incident response or live supplier approval exists. Software controls do not establish regulatory
  compliance.

## Phase 3 state

- Supplier onboarding/review, compliance workflow, branches, hours, service areas, product catalog,
  PHP pricing/history, staff invitations/memberships and notifications have local implementation and
  automated regression coverage. Twenty migrations are applied locally in total, including ten
  Phase 3 migrations; hosted databases were not migrated.
- AELPG-004 remains `IN_PROGRESS` until authenticated Admin/MFA browser verification, the Partner
  role/browser matrix, and authenticated responsive/accessibility checks are complete. Local
  scanner-backed testing passed. The local development database routing incident has a fail-closed
  startup guard. See `PHASE_03_ACCEPTANCE_REPORT.md`.
- No checkout, ordering, payments, transactional inventory, dispatch, GPS tracking, production
  deployment or live LPG operations are enabled.

## External and project blockers

- No legal, privacy, or regulatory review has been completed. Supplier eligibility is an application
  control, not a compliance certification.
- Commercial-use licensing and trademark clearance for the owner-approved working logo remain
  unverified. The asset collection contains generated illustrations, not real suppliers, staff or
  compliance evidence.
- No private vulnerability-reporting contact or response SLA is configured.
- GitHub Actions run `46381506820` failed before Auth/Storage integration because CI did not start
  the required local ClamAV service. Merged PR #10 added scanner startup, readiness and cleanup. The
  follow-up Actions run `46403856750` pulled the immutable manifest and reached healthy state, then
  failed before fixture scanning because `.env.example` sets `SMTP_HOST=` and the environment
  validator rejected it even though `EMAIL_PROVIDER=disabled`. The current fix treats blank optional
  SMTP host values as unset and still requires a host when SMTP delivery is enabled. Regression
  tests cover both paths. Scanner pin verification now compares `RepoDigests` and platform separately
  from Docker's image config ID. Four pin tests, full `pnpm check`, pinned pull/verification, and
  isolated clean/infected fixture runs against both the upstream and Railway Dockerfile images pass.
  PR [#11](https://github.com/AEDEV11/AeLPG/pull/11), commit `337e9de`, is open; its Quality checks
  (`46411306041`) and Secret scan (`46411305959`) passed. No reviewer response has been recorded.
- Private GitHub staging has a plan constraint: current GitHub docs require Team or Enterprise for
  protected branches on private organization repositories, and Enterprise Cloud for required-reviewer
  environment gates on private repositories. The owner has not confirmed the account plan. Without
  the Enterprise gate, keep promotion manual and put no provider credentials in GitHub Actions.
- The earlier Phase 2 master prompt is unavailable and was not reconstructed. The original saved
  Phase 3 prompt and AELPG-004 completion acceptance report are preserved under `docs/`.
- Initial baseline commit: `984aab0fb29aadfcd69e155f2cd075626fbab825`. PR #10 merged to `main` at
  `7f0f63b`; GitHub reports repository visibility is public. Branch protection has not been
  independently verified. PR #11 contains the published CI fix; no cloud deployment was made.
- Gitleaks reported eight historical false positives on the `API plan` wording in
  `docs/DEVELOPMENT_PROGRESS.md`. The reviewed matches contain no credentials; only those exact
  commit/file/rule/line fingerprints are ignored in `.gitleaksignore`. The changed-file scan is clean.
- AELPG-INFRA-002 is blocked by the owner-authorized `$0/month` spend limit. Vercel CLI is logged
  out and Railway CLI is unauthenticated. The authenticated Supabase CLI lists an existing `AeLPG`
  project in Tokyo; it is not confirmed as staging and has not been linked or changed. No hosted
  services, migrations, email or deployment were configured. GitHub confirms the source repository
  is public; branch rules remain unverified. The cost estimate for the proposed stack is about
  `$110/month` before tax, backups and usage overages. The local PostGIS image digest remains pinned
  in preparation because the existing migration requires `postgis_tiger_geocoder`, which the current
  upstream PostGIS 3.7 image release notes say is no longer included.

## Local environment notes

- AeLPG Postgres/PostGIS is the local container at `127.0.0.1:5432`, database `aelpg`. Runtime
  integration tests use `aelpg_app` with RLS and without superuser or `BYPASSRLS`.
- AeLPG Supabase Auth/Storage uses loopback ports 54420–54429, separate from application Postgres and
  the unrelated Supabase stack on default ports.
- Local keys are generated into ignored environment files; never copy them into tracked files or
  production settings.

## AELPG-003A brand and asset follow-ups

- Logo concept 01 is approved for continued development only; trademark status and commercial rights
  are not cleared. Confirm the applicable ElevenCreative terms before public release.
- The out-of-stock illustration remains omitted because the inspected panel depicts stocked LPG
  cylinders. Keep `inventory-stock.webp` labeled accurately.
- Refine favicon geometry/contrast at 16px and against dark browser chrome before public release.
- Earlier customer/auth browser checks do not substitute for the missing Phase 3 privileged Admin
  dashboard, full viewport, screen-reader and zoom review.
