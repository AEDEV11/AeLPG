# Test Results

## AELPG-003 verification — 2026-11-29

Toolchain: Node.js 22.23.1 and pnpm 12.23.0. The pinned pnpm binary was invoked through npm exec
because pnpm was not on the initial shell PATH.

| Command or scenario                                   | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm install --frozen-lockfile`                      | Passed; workspace lockfile was current.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `pnpm check`                                          | Passed: Prettier, ESLint, TypeScript, tests, NestJS build, and Next.js production build.                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| API Jest suite                                        | Passed: 5 suites, 17 tests covering health/readiness, guards, claim requirements, environment validation, and OpenAPI paths/security.                                                                                                                                                                                                                                                                                                                                                                                                |
| Customer web Vitest suite                             | Passed: 3 files, 6 tests covering sign-in/sign-up behavior, session-aware home navigation, and protected-route proxy redirects.                                                                                                                                                                                                                                                                                                                                                                                                      |
| `pnpm db:validate`                                    | Passed: Prisma schema valid.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `pnpm db:generate`                                    | Passed: Prisma Client generated.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `pnpm db:migrate:deploy`                              | Passed; 10 migrations found and no pending local migrations.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Local PostGIS extension query                         | Passed: the existing application database retains the `postgis` extension; migrations were additive.                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `pnpm db:test:rls`                                    | Passed against PostgreSQL using the real `aelpg_app` role. Verified supplier/branch visibility, active/suspended/revoked membership behavior, self-role escalation denial, append-only audit constraints, tenant foreign keys, duplicate membership constraint, and no superuser/RLS-bypass privilege.                                                                                                                                                                                                                               |
| `pnpm auth:local:integration`                         | Passed against the isolated local Supabase/Auth and application database. Exercised signup with a real local confirmation email link from Inbucket, PKCE confirmation exchange, password login, tampered-token rejection, profile provisioning/update, password recovery, refresh, TOTP AAL2, scoped permissions, admin bootstrap/idempotence, platform role assignment/removal, supplier/branch membership assignment and cascading revocation, account suspension/provider ban, audit events, and logout refresh-token revocation. |
| `docker compose -f docker-compose.yml config --quiet` | Passed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `pnpm exec supabase config validate`                  | Passed: local Supabase configuration is valid.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `pnpm audit --prod --audit-level=high`                | Passed: no known production dependency vulnerabilities.                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Local API `/health/ready`                             | Passed: HTTP 200 while application Postgres was available. Unit/e2e coverage verifies the unavailable response without leaking database details.                                                                                                                                                                                                                                                                                                                                                                                     |
| Local Supabase Auth health                            | Passed: Auth health endpoint returned HTTP 200 during local setup.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

## AELPG-003A verification — 2026-11-30

| Command or scenario                  | Result                                                                                                                                                                                                                                                                                         |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ElevenCreative MCP access            | Passed: connected MCP exposed `creative_get_flow`, `creative_get_generations`, `creative_get_flow_node`, and `creative_get_flow_run_status`. Read access to flow `FLZMwnBZwBD6eWQeq5nc` succeeded; account usage reported active `starter` tier. No generation or editing endpoint was called. |
| Requested generation retrieval       | Passed: all 19 requested generation IDs reported `completed` image output with a fresh full-resolution URL. Retrieved in batches of 4, 4, 4, 4, and 3.                                                                                                                                         |
| Original image downloads             | Passed: 19/19 HTTP 200; every response had `image/png`, a PNG signature, successful Pillow decode, matching dimensions, nonzero file size, and recorded SHA-256. Original files remain unchanged under `assets/originals/elevencreative/`.                                                     |
| `pnpm assets:process`                | Passed: 91 processed assets, including seven path-only SVGs, responsive hero images, app/PWA icons, and extracted sheet assets. Four logo concepts and all source sheets were visually inspected.                                                                                              |
| `pnpm assets:validate`               | Passed: 19 originals and 91 derivatives validated; 110 files resolved. The manifest has 111 records, including one explicit `omitted-mismatch` record for the unmatched out-of-stock target.                                                                                                   |
| `pnpm assets:package`                | Passed: archive contains 19 originals and 91 processed assets in 134 total files; ZIP CRC and extraction checks succeeded. Archive size: 30,212,266 bytes (28.8 MiB).                                                                                                                          |
| Customer layout and public delivery  | Passed: built Customer Web served the logo SVG and authentication WebP with HTTP 200 and `public, max-age=86400, stale-while-revalidate=604800`. `/manifest.webmanifest` served the expected 192px, 512px, and maskable icons.                                                                 |
| Public asset boundary                | Passed: processed files resolve through curated category symlinks. Direct requests for originals, preview, and manifest paths returned HTTP 404.                                                                                                                                               |
| Responsive browser check             | Passed: homepage and sign-in inspected at 1440×900 and 390×844. Document width matched viewport at desktop and mobile sizes; hero, logo, and sign-in images loaded.                                                                                                                            |
| Shared design contrast               | Passed: measured deep navy on white 17.85:1, muted text on `#F8FAFC` 4.55:1, primary orange on white 5.18:1, and hover orange on white 7.31:1. Accent orange, status green, and warning amber are not used for normal text on white.                                                           |
| `pnpm check`                         | Passed with `NEXT_PUBLIC_SITE_URL=http://localhost:3000`: formatting, ESLint, typecheck, 5 API suites / 17 tests, 3 customer-web files / 6 tests, Nest build, and Next production build.                                                                                                       |
| Database and authentication boundary | No database, RLS, Supabase Auth configuration, or auth request logic changed. No migrations were run.                                                                                                                                                                                          |

### AELPG-003A outstanding review

- The owner approved logo concept 01 as the working identity for continued development. This does
  not confirm trademark status or commercial-use licensing.
- Commercial use remains pending confirmation of the account plan and applicable terms. The connected
  usage response's `starter` tier is not sufficient evidence by itself.
- The source sheet contains no matching out-of-stock illustration; the stocked shelf is retained as
  `inventory-stock.webp` and the missing target does not invalidate the asset package.
- The Next.js build was verified with a local `NEXT_PUBLIC_SITE_URL`. Configure the actual public
  origin before deployment; no production domain is configured in this workspace.

## Environment limits

- The provider integration used local Supabase Auth and Inbucket only; no production email, Auth,
  payment, or deployment provider was configured.
- Supabase email was confirmed through its actual local confirmation link. Production deliverability
  and sender configuration remain unverified.
- GitHub-hosted CI, secret scanning, and remote branch protection have not run because this
  workspace has no configured remote.
- The initial baseline is committed locally as `984aab0fb29aadfcd69e155f2cd075626fbab825`; a
  staged-content secret scan passed before commit. No remote is configured, so remote CI and branch
  protection have not run.
- Tests use synthetic local accounts and fixtures; no production customer or supplier data was used.

## AELPG-003A UI/UX audit verification — 2026-11-30

| Check                            | Result                                                                                                                                                                                                                                 |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm assets:validate`           | Passed: 19 originals, 91 processed files, 111 manifest records, 110 resolved files, zero errors. The only warning is the visually confirmed, intentionally omitted `out-of-stock` illustration.                                        |
| Customer production build        | Passed with `NEXT_PUBLIC_SITE_URL=http://localhost:3000`; all customer routes compiled and rendered.                                                                                                                                   |
| `pnpm check`                     | Passed with `NEXT_PUBLIC_SITE_URL=http://localhost:3000`: Prettier, ESLint, TypeScript, API tests (5 suites / 17 tests), customer-web tests (3 files / 6 tests), Nest build, and Next production build.                                |
| Browser responsive sweep         | Passed: ten requested routes/redirect paths × nine CSS viewports (90 checks). No horizontal overflow, clipped controls, or targets under 24×24px after the fixes. Protected account routes redirected to sign-in without a session.    |
| Browser DOM accessibility checks | Passed: one H1 per rendered page, no missing image alt attributes, no unlabeled form controls or unnamed visible controls, and no duplicate IDs. This is not a substitute for axe or screen-reader testing.                            |
| Keyboard navigation              | Passed on sign-in: logo, email, password, submit, forgot-password, create-account. All focused controls showed the 3px dark outline; standalone links measured 44px high after the fix.                                                |
| Contrast                         | Measured after the fix: control border 4.76:1 on white; focus ring 17.85:1 on white, 17.06:1 on the page background, and 3.45:1 against primary orange. Primary button text 5.18:1; muted text 4.55:1 on the page background.          |
| Fonts and requests               | Inter and Manrope loaded from local build assets. JetBrains Mono is not preloaded while unused. No external font origin appeared in the measured production page resources.                                                            |
| Local performance sample         | At configured 390×844 CSS, warm browser cache, no throttling: response start 59ms, DOMContentLoaded 126ms, load 252ms. Path-grouped resource estimate was 243,788 encoded bytes. LCP was unavailable; no Lighthouse score is claimed.  |
| Public asset boundary            | Passed after production build: curated logo/auth artwork returned HTTP 200; original masters, manifest, preview gallery, and license file returned HTTP 404.                                                                           |
| Security and scope               | No authentication/API/database/RLS code changed; no migrations or account submissions were run. The prior temporary signed URL’s expiration could not be rechecked because no URL or persisted execution log exists in this workspace. |

The local Python virtual environment is excluded from Prettier and ESLint scans; it contains third-party packages rather than project source. No dependency was added.

Screenshots and per-page findings are linked from [UI_UX_AUDIT.md](./UI_UX_AUDIT.md). The full audit records authenticated-screen and manual accessibility limits.

## AELPG-004 local verification — 2026-11-30

This section records the initial AELPG-004 verification before the final scanner closure. The
20-migration and real scanner results in the later final local closure section supersede its earlier
18-migration and scanner-unavailable statements.

The initial local baseline commit is `984aab0fb29aadfcd69e155f2cd075626fbab825`. It contains an
initial, unverified Phase 3 implementation and is not a production release. Gitleaks 8.30.1 scanned
the staged baseline successfully. The repository has no configured remote.

| Check or command                        | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Git baseline review                     | Passed: staged tree was reviewed with `git status --short`, `git diff --cached --stat`, `git diff --cached --check`, and `git ls-files --cached`. No credential-bearing environment files, private supplier/customer data, signed URLs, generated archives, dependencies, build output, temporary logs, or unnecessary agent-session files were committed. Tracked `.agents/skills` consists of Supabase guidance, not session or credential data. Sanitized `.env.example` files were allowed. |
| Node.js and package manager             | Passed: actual Node.js 22.23.1 satisfies the repository's `>=22.12.0 <23` engine; `.nvmrc` and CI agree. The repository pins pnpm 12.23.0, invoked through `npm exec` because the shell shim reported pnpm 11.                                                                                                                                                                                                                                                                                  |
| Application database target             | Passed: AeLPG's local Postgres container was identified directly, resolved to loopback `127.0.0.1:5432`, database `aelpg`, with the intended local development role boundary. The unrelated Supabase stack and hosted database were not used.                                                                                                                                                                                                                                                   |
| `pnpm db:validate` / `pnpm db:generate` | Passed against the workspace schema.                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `pnpm db:migrate:deploy`                | Passed against the verified local AeLPG database. Eight additive Phase 3 migrations are applied (four original supplier-phase migrations plus four AELPG-004 migrations); 18 total migrations are in sync.                                                                                                                                                                                                                                                                                      |
| Database verification                   | Passed: PostGIS 3.5.2 remains enabled, required Phase 3 relations/indexes/constraints exist, pre-Phase 3 migration files remain unchanged, and pre-existing role/audit data remained present (18 role rows and 4 audit rows). The initial Phase 3 migration was reviewed and amended before its first local application. Readiness returned successfully; `aelpg_app` is neither superuser nor `BYPASSRLS`.                                                                                     |
| `pnpm db:test:rls`                      | Passed against local PostgreSQL using the actual least-privilege `aelpg_app` role. Covers supplier/profile/branch isolation, ownership, transitions, admin-review denial, product and compliance isolation, direct table restrictions, function ACL and audit integrity, suspension/revocation, AAL2 dependency, connection context reset, and concurrent approval.                                                                                                                             |
| `pnpm auth:local:integration`           | Passed against local Supabase Auth/Storage and the local application database. Covers prior Phase 2 auth/MFA regressions plus supplier application, private document quarantine and scanner-gated review/download/eligibility, branch operations, service areas, catalog pricing/history, invitations, local SMTP, notifications, tenant denial, revocation, audit, suspension, and logout.                                                                                                     |
| `pnpm assets:validate`                  | Passed: 19 originals and 91 processed derivatives retained; 111 manifest records, 110 resolved files, zero errors; the intentionally omitted out-of-stock illustration is the only warning.                                                                                                                                                                                                                                                                                                     |
| Database function audit                 | Passed local RLS/security suites: privileged functions use explicit restricted search paths, PUBLIC execution is revoked, runtime grants are restricted, and transactional audits are enforced. Invitation authorization/state functions and delivery-queue functions are included in the AELPG-004 checks. Price-history immutability constraints and indexes exist.                                                                                                                           |
| Private Storage                         | Passed against local Supabase: `supplier-compliance` is private, capped at 4 MiB, accepts PDF/JPEG/PNG, and test objects were cleaned. Hosted Storage was not contacted. No local ClamAV service was available; scanner-pending quarantine blocks review, download, and eligibility.                                                                                                                                                                                                            |
| `pnpm check`                            | Passed: Prettier, ESLint (zero warnings), 14 Turbo typecheck tasks, 20 API tests in 6 suites, 6 web tests in 3 files, 8 build tasks, Nest build, and Next production build.                                                                                                                                                                                                                                                                                                                     |
| `pnpm audit --prod --audit-level=high`  | Passed: no known production dependency vulnerabilities.                                                                                                                                                                                                                                                                                                                                                                                                                                         |

An earlier repeat of `pnpm auth:local:integration` failed during local super-admin bootstrap when a
Prisma direct connection closed unexpectedly. It has not recurred in the latest full local Auth
integration. The cause remains unconfirmed and is recorded in [KNOWN_ISSUES.md](./KNOWN_ISSUES.md).

Production API configuration now treats `DIRECT_DATABASE_URL` as an operator-only local migration
and bootstrap connection. The runtime schema does not require or synthesize it in production; it
requires the least-privilege `DATABASE_URL`, explicit `APP_URL`, `API_CORS_ORIGINS`, `SUPABASE_URL`,
and Supabase keys. It no longer embeds password-bearing local database URL defaults. Focused
environment-schema tests cover these production requirements.

### AELPG-004 latest acceptance verification

- `pnpm db:test:invitations`: passed with local database integration coverage for token-hash-only
  persistence, scope/role authorization, duplicate/concurrent acceptance, expiry, revocation,
  inviter authority revalidation, token rotation, branch limits and notification recipient isolation.
- `pnpm db:test:notifications`: passed with local notification/outbox checks for recipient isolation,
  deduplication/read authorization, bounded retry state and failure handling.
- `pnpm auth:local:staff-integration`: passed with local Supabase Auth/Storage plus application DB/API.
  It verified provider email confirmation, application submission/review, quarantine-gated documents,
  branch operations, catalog price history, existing-account and new-account invitations, resend,
  replacement token acceptance, local SMTP catcher acceptance, notification read, cross-tenant
  denial, membership revocation, suspension, audit and logout. Storage assertions also verified
  unauthenticated upload/download denial, MIME/signature mismatch rejection, 4 MiB size enforcement,
  public-bucket denial and quarantine blocking. No external recipient was contacted.
- `pnpm check`: passed after formatting changed source/test/docs: formatting, ESLint, TypeScript,
  20 API tests in 6 suites, 6 web tests in 3 files, and production builds for API and customer web.
- `pnpm db:validate`, `pnpm db:generate`, `pnpm db:migrate:deploy`, `pnpm db:test:rls`,
  `pnpm assets:validate`, and `pnpm audit --prod --audit-level=high`: passed; local migration status
  is up to date at 18 migrations. The production dependency audit reported no known high-severity
  vulnerabilities.
- The authenticated fictional Partner dashboard was visually inspected, including staff/invitation
  controls. A fresh local Admin browser login reached the protected route and rendered its expected
  role/AAL2 gate for an account without a platform-admin grant. The privileged Admin dashboard and
  browser MFA enrollment were not verified. A later redirect loop occurred only after that test
  identity was revoked while its browser session was still open. The Phase 3 viewport sweep, axe
  scan, screen-reader and 200%/400% zoom review remain unverified; no WCAG conformance claim is made.
- No ClamAV service was available. Quarantine behavior fails closed and was exercised, but a scanner
  backed clean/infected test and production scanner deployment remain outstanding. Production
  storage retention/backup, email provider, hosting, legal/regulatory review, trademark clearance,
  and commercial-use licensing are not verified. No live LPG sales, checkout, payments, inventory,
  or dispatch workflow was activated.

An early `pnpm dev` server launch used Turbo strict environment filtering, which dropped an explicit
local DB override. One read-only API account lookup reached the hosted `DATABASE_URL` from ignored
root `.env` and failed on a missing profile relation; the process was stopped. No migration or write
was issued to that target. All subsequent database tests used the verified local database. Local
startup now rejects non-loopback or non-`aelpg_app` database targets before invoking Turbo, and the
API-only dev task declares `DATABASE_URL` for pass-through. Accepted and rejected URL shapes were
checked locally.

The final migration checksum review matched all 20 successful migration records with their current
files and found no pending migrations. Two failed attempts are retained as rolled-back metadata: the
first was blocked by the local database lacking an `anon` role, and an early private-storage migration
attempt had a SQL syntax error. Both were corrected before successful application; no rolled-back
schema was left active, and all successful migration checksums match the repository files.

Two timeout cancellation entries were present in the database log during the reviewed 96-hour window
(2026-11-30 05:02 UTC and 06:49 UTC). One prior application failure surfaced during membership
revocation. PostgreSQL statement text and duration logging were disabled, so the entries cannot be
confidently attributed to statements or requests. The `aelpg_app` role and API pool both use a bounded
1,500 ms statement timeout. The local database remained healthy; no waiting locks or deadlocks were
seen at the later diagnostic snapshot. Three complete integration reruns then measured successful
branch/supplier revocations at 55.56/52.28 ms, 42.71/36.14 ms, and 59.33/91.21 ms. The exact cause is
still unknown; see `DATABASE_PERFORMANCE.md`.

The authenticated Admin browser identity created solely for route verification was deleted from local
Supabase Auth and its isolated application profile was removed after confirming it had no supplier or
branch membership and had created no invitations. The separate database test fixtures were cleaned by
the integration lifecycle.

The baseline secret scan did not inspect or print local runtime credentials. During later local Supabase
status inspection, a CLI output formatter briefly emitted local-only development key assignments to
the terminal once; no hosted or production credential was fetched, no value was copied into the
repository, and the local secrets remain ignored. The current review found an empty staging index and
ran `git diff --check`. A redacted pattern scan covered 92 changed or untracked non-binary files;
its two URL-pattern matches were the intentional local placeholder database URLs in `.env.example`.
No configured credential patterns were found, and no environment file is tracked. This is a limited
pattern scan, not a full secret scan. Gitleaks is unavailable in the current shell; the committed
baseline had passed Gitleaks 8.30.1 before commit.

### AELPG-004 final local closure run — 2026-11-30

| Check or scenario                                         | Actual result                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Node.js / pnpm                                            | Node 22.23.1; pinned pnpm 12.23.0.                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Local database target                                     | Guard verified AeLPG `aelpg` on PostgreSQL 16/PostGIS 3.5.2, 20 successful migrations, expected local persistent volume, and `aelpg_app` login without superuser or `BYPASSRLS`.                                                                                                                                                                                                                                                                                   |
| `pnpm db:validate`                                        | Passed.                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `pnpm db:generate`                                        | Passed; Prisma Client 7.10.1 generated.                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `pnpm db:migrate:deploy`                                  | Passed through the local target guard; 20 migrations found, no pending migrations.                                                                                                                                                                                                                                                                                                                                                                                 |
| `pnpm db:test:rls`                                        | Passed: actual least-privilege runtime role, tenant isolation, privilege/function ACLs, audit, AAL2 dependency and pooled identity reset.                                                                                                                                                                                                                                                                                                                          |
| `pnpm db:test:invitations` / `pnpm db:test:notifications` | Passed twice; invitation state/security, concurrent accept/revoke and notification isolation/deduplication/read/retry checks passed. Concurrent race measurements observed 17.91 ms, 21.43 ms and 208.25 ms.                                                                                                                                                                                                                                                       |
| `pnpm scanner:local:test`                                 | Passed against real ClamAV: PING ready; synthetic PDF/JPEG/PNG CLEAN; EICAR scanner-boundary fixture INFECTED.                                                                                                                                                                                                                                                                                                                                                     |
| `pnpm auth:local:integration`                             | Passed against local Supabase Auth/Storage and guarded local Postgres with `CLAMAV_HOST=127.0.0.1`, `CLAMAV_PORT=3310`. Covered signup/verification, TOTP AAL2, application/review, persisted-file scan/checksum, compliance review/eligibility, branch/catalog/pricing history, invitations for existing/new accounts, local SMTP acceptance, notification isolation, revocation, suspension, audit and logout. Branch revoke 59.33 ms; supplier revoke 91.21 ms. |
| `pnpm db:local:verified -- storage:local:reconcile`       | Passed read-only against local AeLPG database and Supabase Storage: zero unregistered objects and zero metadata rows without objects. No object content or key was printed or deleted.                                                                                                                                                                                                                                                                             |
| `pnpm check`                                              | Passed after removing unused scanner symbols: Prettier, ESLint with zero warnings, 14 typecheck/build tasks, 25 API tests across 7 suites, 6 web tests across 3 files, and production builds for API/customer web. Next emitted a nonblocking `metadataBase` fallback warning in the local build.                                                                                                                                                                  |
| `pnpm assets:validate`                                    | Passed: 19 original assets, 91 processed files, 111 manifest entries, 110 resolved files, no errors; the intentionally omitted out-of-stock asset remains one warning.                                                                                                                                                                                                                                                                                             |
| `pnpm audit --prod --audit-level=high`                    | Passed: no known vulnerabilities.                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Authenticated browser / accessibility                     | Not completed in this closure run. The separate partial audit lists the public sign-up measurements and exact remaining screens/tests; no axe, full dashboard viewport, zoom or screen-reader claim is made.                                                                                                                                                                                                                                                       |

The `db:local:verified` script initially rejected pnpm's literal `--` forwarding. Its argument parser was
corrected to accept the documented separator while keeping the allowlist and local identity checks;
the root alias then successfully ran the notification verification. No database reset, hosted write,
or production email was used.

## AELPG-INFRA-001 local staging-preparation verification — 2026-11-30

Toolchain: Node.js 22.23.1 and repository-pinned pnpm 12.23.0. All database tests used the guarded
local AeLPG target; no hosted service was contacted or changed.

| Check or scenario                                | Actual result                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check`                                     | Passed after staging changes: Prettier, ESLint, TypeScript, 25 API tests across 7 suites, 6 web tests across 3 files, and production builds for API and customer web. Next emitted the existing nonblocking `metadataBase` fallback warning because no public site origin is configured locally.                                                                                                     |
| `pnpm db:validate` / `pnpm db:generate`          | Passed; Prisma schema validated and Prisma Client 7.10.1 generated.                                                                                                                                                                                                                                                                                                                                  |
| Guarded local database identity                  | Passed: `aelpg`, PostgreSQL 16/PostGIS 3.5.2, 20 successful migrations, and `aelpg_app` without superuser or `BYPASSRLS`. No migration was needed or applied.                                                                                                                                                                                                                                        |
| `db:local:verified -- db:test:rls`               | Passed against the actual local runtime role; tenant isolation, restricted functions, audit integrity, AAL2 dependency, and pooled identity reset were verified.                                                                                                                                                                                                                                     |
| `db:local:verified -- auth:local:integration`    | Passed with local Supabase Auth/Storage and local Postgres. Covered signup/verification, TOTP AAL2, supplier review/compliance, branch/catalog/pricing history, staff invite resend/acceptance and new-account branch invite, local SMTP delivery, recipient notifications, tenant denial, revocation, suspension and audit.                                                                         |
| Guarded invitation and notification DB tests     | Both passed. Verified hash-only tokens, resend invalidation, duplicate/concurrent acceptance, expiry, revocation, inviter authority revalidation, branch isolation, recipient isolation, read authorization and transition history.                                                                                                                                                                  |
| `scanner:local:test`                             | Passed against the existing local ClamAV service: synthetic PDF/JPEG/PNG CLEAN and EICAR test fixture INFECTED. No additional scanner container was started.                                                                                                                                                                                                                                         |
| `pnpm assets:validate`                           | Passed with 74 registered public files copied as regular files, no extra public files, no errors; one existing warning remains for visually omitted `out-of-stock` artwork.                                                                                                                                                                                                                          |
| `pnpm audit --prod --audit-level=high`           | Passed: no known production dependency vulnerabilities.                                                                                                                                                                                                                                                                                                                                              |
| Docker Compose configuration                     | `docker compose -f docker-compose.yml config --quiet` passed.                                                                                                                                                                                                                                                                                                                                        |
| API container                                    | `docker build -f apps/api/Dockerfile -t aelpg-api-staging-check .` passed: pinned pnpm install, Prisma generation, workspace build and production deploy. Prisma's install hook warned before the Dockerfile installed OpenSSL 3; generation then completed without warning. pnpm deploy emitted its expected legacy workspace deploy warning. The image was built locally and not run or published. |
| Scanner and PostGIS container builds             | Both Docker builds passed using the pinned ClamAV 1.5.5 and locally verified PostgreSQL 16/PostGIS 3.5.2 digests. No public or second service instance was started.                                                                                                                                                                                                                                  |
| Staging noindex config                           | Passed a local staging-mode production build and loopback HTTP request: `/` returned 200, `X-Robots-Tag: noindex, nofollow, noarchive`, matching robots metadata, and an Open Graph image resolved against the configured `.test` site origin. Vercel Authentication protection itself cannot be verified without a Vercel project.                                                                  |
| Git integrity and secret scan                    | `git diff --check` passed. Gitleaks 8.30.1 passed both the changed-file scan and the full 11-commit history scan. Eight historical false positives in `docs/DEVELOPMENT_PROGRESS.md` (“API plan”) were reviewed and narrowly ignored by exact fingerprints; no credentials were found.                                                                                                               |
| Hosted provider and authenticated browser checks | Not run: no staging resources were created and the user could not complete the required local sign-in step. Repository privacy, protected deployment access, remote redirects/storage, hosted migration/extensions, costs, and authenticated dashboard accessibility remain unverified.                                                                                                              |

Cloud configuration remains a staging proposal. At final inspection, source was present on
`fix/staging-deployment` at `020f3ee`, tracking `origin/fix/staging-deployment`; no pull request or CI
result was found for the branch. No cloud provisioning, hosted migration, external email, real
supplier data, or public deployment occurred.

### GitHub Actions CI failure review — 2026-11-30

The supplied screenshot of Actions run `46381506820` shows tenant-isolation verification passing and
`auth:local:integration` failing before the API starts because `127.0.0.1:3310` has no ClamAV
listener. This is an incomplete CI service setup: the integration deliberately requires the real
scanner, while the workflow previously started only PostgreSQL and local Supabase. The workflow now
starts the repository's digest-verified ClamAV service, waits up to 20 minutes for Compose health,
runs the real clean/infected scanner fixtures, then runs Auth/Storage integration and schedules
scanner cleanup even after a failed integration. The local Compose CLI supports the `--wait` and
`--wait-timeout` flags. The local scanner-backed integration passed independently as recorded
above. The repository already has a separate `Secret scan` workflow; the screenshot only shows the
`Quality checks` workflow's failing job. The current branch tracks `origin/fix/staging-deployment`,
but no pull request or associated Actions run was found. Review of current GitHub plan documentation
also found that private branch protection needs Team/Enterprise and private environment
required-review gates need Enterprise Cloud. The owner's plan and selected approval model remain
unverified.

A subsequent CI log showed the scanner startup step pulling a changed image ID (`sha256:ef1f3c…`)
against the old expected ID (`sha256:523277…`). The official Docker Hub tag metadata confirmed that
`1.5.5_base-debian13-slim` was republished on 2026-11-30 and that the pinned digest corresponds to
the `linux/amd64` image. The working tree now pins that exact manifest in the scanner Dockerfile and
local startup script. Pulling by immutable digest and inspecting the resulting image ID passed; the
Dockerfile build passed, and the built image reports `ClamAV 1.5.5` via `clamd --version`. Updated
image daemon health, clean/infected fixtures and API integration remain pending. After the pin
update, `pnpm check`, scanner Compose validation, `node --check scripts/scanner-local.mjs`, and
`git diff --check` passed. The already-running local scanner remains untouched, and no GitHub rerun
was found.
