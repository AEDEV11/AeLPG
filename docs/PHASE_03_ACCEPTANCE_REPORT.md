# AeLPG Phase 3 final acceptance report

**Task:** AELPG-004  
**As of:** 2026-11-30  
**Status:** IN_PROGRESS — local scanner and end-to-end service workflow are verified; authenticated dashboard and accessibility acceptance remain incomplete.

## Repository baseline

- Initial baseline commit: `984aab0fb29aadfcd69e155f2cd075626fbab825`. At the start of the later
  AELPG-INFRA-001 staging-preparation task, `main` was clean at `9b4c5b1` and tracked `origin/main`;
  GitHub repository privacy and branch protections were not independently verified.
- Node.js 22.23.1 and pinned pnpm 12.23.0.
- Local application database: `aelpg` on PostgreSQL 16/PostGIS 3.5.2. The actual runtime role `aelpg_app` can log in and is neither superuser nor `BYPASSRLS`.
- Local AeLPG Supabase Auth and Storage are separate from the application database. The unrelated Supabase stack was not changed.
- The local target guard verified the AeLPG container, persistent data volume, loopback mapping, database/schema identity, 20 successful migrations and runtime-role connectivity before database commands. No hosted database was migrated.

## Acceptance matrix

| Area                                                         | Result              | Evidence / remaining work                                                                                                                                                                                                                       |
| ------------------------------------------------------------ | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Supplier onboarding, review, activation and eligibility      | PASS locally        | Full local Auth/API/DB workflow exercised with fictional records and audit assertions. No genuine supplier was activated.                                                                                                                       |
| Private compliance storage and malware scanning              | PASS locally        | Private 4 MiB PDF/JPEG/PNG bucket; actual ClamAV 1.5.5; clean synthetic files and EICAR detection; exact stored bytes/checksum bound to scan; quarantine/review/download/eligibility gates verified. Production scanner operations remain open. |
| Compliance human review                                      | PASS locally        | Full local API integration used a verified TOTP AAL2 compliance/admin session, reviewed the clean synthetic document, and checked eligibility/audit. Browser UI review remains open.                                                            |
| Branches, schedules, service areas, catalog, pricing/history | PASS locally        | Authenticated local integration verified branch and PostGIS operations, product listings, PHP price changes and immutable history.                                                                                                              |
| Staff invitations and memberships                            | PASS locally        | DB and Auth integration cover supplier/branch scope, new/existing recipients, resend token invalidation, acceptance, role limits, expiration, authority revalidation, concurrency and revocation.                                               |
| Notifications and local email                                | PASS locally        | Recipient isolation, deduplication, read authorization, retry state and local SMTP catcher acceptance through the private Docker-network address were verified. Host SMTP 54425 is not mapped; production email is disabled.                    |
| Database migrations, RLS and function security               | PASS locally        | 20 migrations are current; Prisma validation/generation; actual `aelpg_app`; tenant/RLS tests; function ACL/search-path/audit checks passed.                                                                                                    |
| Partner dashboard browser acceptance                         | PARTIAL             | A previous development report records a fictional authenticated Partner visual review. This closure run did not recapture or repeat it; required role/viewport and operation matrix remains open.                                               |
| Admin dashboard and browser MFA                              | NOT VERIFIED        | API integration exercised provider TOTP/AAL2 and review permissions, but no privileged Admin browser dashboard or browser MFA workflow was captured. Unprivileged route denial was previously observed.                                         |
| Responsive and accessibility acceptance                      | PARTIAL             | Exact viewport DOM checks were performed only on public sign-up at seven sizes through 1440×900. Requested 1920×1080 was clamped to 1024×768. Authenticated dashboards, axe, zoom, screen reader and full WCAG 2.2 AA remain unverified.        |
| Database timeout investigation                               | OPEN / INTERMITTENT | Two DB cancellation log entries in the review window; exact request/query not logged. Three recent full integrations completed revocation in 36–91 ms. Root cause is not established; no timeout change/retry was made.                         |
| Production release                                           | NOT READY           | Production scanner, email, storage lifecycle/backup/monitoring, hosting, legal/privacy review, artwork licensing and release authorization remain open.                                                                                         |

## Scanner and document evidence

- At the time of the scanner run, the reviewed official image was `docker.io/clamav/clamav:1.5.5_base-debian13-slim`, platform `linux/amd64`, image ID `sha256:523277ba4a20c7b854babe0dbe9ca92d771d3119fc96f71b0b31e34d37924b15`.
- Daemon health: healthy; ClamAV `1.5.5/28196`. FreshClam logs reported daily 28196, main 63 and bytecode 339 up to date.
- Runtime: `clamav` user, 4 GiB memory, 2 CPU, all capabilities dropped, loopback-only `127.0.0.1:3310`, persistent signatures, startup health period.
- Scanner boundary: synthetic PDF/JPEG/PNG returned CLEAN; the harmless standard EICAR signature returned INFECTED.
- Application: upload fixture was private and quarantined, stored object was read back and SHA-256/length compared before scanning, the result was persisted against that version, and only the clean document was eligible for AAL2 manual review. Scanner-unavailable and pending states remain blocked.
- This demonstrates malware processing only. It does not prove a test document is authentic or establish legal/regulatory compliance.

The official image tag was republished on 2026-11-30 after the original local scan. The updated
manifest is pinned in the staging-preparation working tree and its `linux/amd64` image was pulled and
inspected. The previous scanner test results above do not verify the refreshed image; a new scanner
runtime and Auth/Storage integration run remains pending.

## Database timeout investigation

`aelpg_app` and API pool statement timeouts remain 1,500 ms. The pool maximum is 10, connection timeout 1,000 ms and idle timeout 30 seconds. The revocation function's authorization, last-owner guard, supplier/branch updates, audit writes and transactional notification triggers were reviewed. Relevant indexes exist. At the diagnostic snapshot there were no waiting locks, active application statements or deadlocks. Tiny local fixture tables explain planner sequential scans; no mutation `EXPLAIN ANALYZE` or schema change was justified.

PostgreSQL logs contain two timeout cancellation entries at 2026-11-30 05:02 UTC and 06:49 UTC. Query text and duration logging were disabled, so neither event can be confidently attributed to a specific operation. Three subsequent measured local integrations succeeded: branch/supplier revocation was 55.56/52.28 ms, 42.71/36.14 ms, and 59.33/91.21 ms. This bounds current evidence but does not establish resolution. See [DATABASE_PERFORMANCE.md](./DATABASE_PERFORMANCE.md).

## Latest verification

The following passed on the verified local target during this closure run: `db:validate`, `db:generate`, `db:migrate:deploy` (no pending migrations), `db:test:rls`, `db:test:invitations`, `db:test:notifications`, `scanner:local:test`, `auth:local:integration`, and the read-only `storage:local:reconcile` check (zero missing or orphaned objects). The Auth/Storage run completed signup/email verification, authentication/TOTP AAL2, supplier application/review, real scan-gated compliance processing, branch/catalog/pricing history, invitation email and acceptance for existing/new accounts, notification isolation, membership revocation, suspension, audit and logout. It measured branch revocation at 59.33 ms and supplier revocation at 91.21 ms. The final `pnpm check`, asset validation and production dependency audit passed; exact results are recorded in `TEST_RESULTS.md`.

## Git and security review

At the AELPG-004 closure snapshot, the working tree was uncommitted and no remote was configured.
The later AELPG-INFRA-001 task found a clean `main` at `9b4c5b1` tracking `origin/main`; repository
privacy and branch rules remain unverified. That task's current staging-preparation files are local
and uncommitted. Its separate Gitleaks and Git integrity results are recorded in
`docs/TEST_RESULTS.md`. No new commit, push, hosted migration or deployment was performed.

## Closure decision

Keep AELPG-004 `IN_PROGRESS`. Required privileged Admin browser/MFA verification, authenticated Partner role workflows, full Phase 3 dashboard viewport sweep and automated accessibility checks are still unverified. The local ClamAV gap is closed for development verification, not for production operations. Do not begin Phase 4 or enable live LPG operations.
