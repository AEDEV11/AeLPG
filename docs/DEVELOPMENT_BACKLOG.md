# Development Backlog

Statuses: NOT_STARTED, IN_PROGRESS, BLOCKED, IN_REVIEW, TESTING, COMPLETED.

| ID              | Priority | Task                                                                                                                          | Dependencies                            | Status      |
| --------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ----------- |
| AELPG-001       | P0       | Phase 0 requirements, repository assessment, architecture, ERD, threat/compliance review, and backlog                         | None                                    | COMPLETED   |
| AELPG-002       | P0       | Phase 1 monorepo, tooling, active app shells, shared packages, PostGIS migration, tests, and CI                               | AELPG-001                               | COMPLETED   |
| AELPG-003       | P0       | Authentication, roles, sessions, tenant isolation, and security tests                                                         | AELPG-002                               | COMPLETED   |
| AELPG-003A      | P0       | Phase 2.5 brand assets, shared design foundation, and customer-web integration                                                | AELPG-003                               | COMPLETED   |
| AELPG-004       | P0       | Supplier onboarding, compliance, branches, catalog/pricing, staff lifecycle, notifications, security and dashboard acceptance | AELPG-003A technical completion         | IN_PROGRESS |
| AELPG-INFRA-001 | P1       | Private Vercel/Railway/Supabase staging preparation and deployment security gates                                             | AELPG-004 local Phase 3; owner approval | IN_PROGRESS |
| AELPG-005       | P0       | Branch pricing, inventory ledger, and concurrency safety                                                                      | AELPG-004                               | NOT_STARTED |
| AELPG-006       | P0       | Customer discovery, service areas, checkout, and order state machine                                                          | AELPG-005                               | NOT_STARTED |
| AELPG-007       | P0       | Authorized delivery assignment, confirmation, and incident handling                                                           | AELPG-006                               | NOT_STARTED |
| AELPG-008       | P0       | Cash-on-delivery reconciliation, audit, support, notifications, and basic reporting                                           | AELPG-007                               | NOT_STARTED |
| AELPG-009       | P0       | Security hardening, operational readiness, and MVP acceptance tests                                                           | AELPG-003 through AELPG-008             | NOT_STARTED |
| AELPG-010       | P0       | Controlled pilot preparation and approval gates                                                                               | AELPG-009                               | NOT_STARTED |
| AELPG-011       | P1       | Validated subscription and supplier billing capabilities                                                                      | AELPG-010                               | NOT_STARTED |
| AELPG-012       | P2       | Native customer and delivery applications                                                                                     | Pilot validation                        | NOT_STARTED |

## AELPG-003 acceptance tracking

- Implemented: Supabase email identity, verification and recovery flows; verified JWT guard; active
  account checks; profile API; centralized permissions; supplier/branch membership authorization;
  administrative AAL2; CLI-only super-admin provisioning; audit procedures; database RLS and tenant
  constraints; local integration coverage; responsive auth pages.
- Verified: frozen install, formatting/lint/type/test/build checks, local migration deployment,
  real local Supabase end-to-end run, RLS integration checks, OpenAPI contract, and production
  dependency audit. See [TEST_RESULTS.md](./TEST_RESULTS.md).
- Deferred by phase scope: supplier onboarding and entity creation, phone/social login, ordering,
  payments, inventory, and delivery.

Phase 3 is authorized to proceed. The working identity approval satisfies the design-owner gate for
continued development; it does not satisfy the separate trademark or commercial-use licensing gate
for public launch.

## AELPG-003A acceptance tracking

- Retrieve and preserve all 19 existing ElevenCreative generation files; do not generate new artwork.
- Process the inspected brand, app-icon, authentication, LPG icon, empty-state, supplier/delivery,
  product, and marketing sheets. Keep the stocked-shelf image labeled as inventory and record the
  unmatched out-of-stock state as omitted.
- Add typed assets and reusable design components under `packages/`, integrate the homepage and
  existing authentication pages, and preserve Supabase auth/session behavior.
- Run `pnpm assets:validate` and applicable formatting, lint, typecheck, tests, and production builds.
- Keep AELPG-003A marked technically complete. Owner approval is recorded for concept 01 as the
  working identity only; do not claim trademark clearance or commercial-use licensing.
- Commercial-use licensing remains a public-launch requirement. Missing nonessential artwork and
  remaining visual/accessibility follow-ups do not block AELPG-004.
- The AELPG-003A visual, responsive, and accessibility audit is recorded in
  [UI_UX_AUDIT.md](./UI_UX_AUDIT.md); its browser sweep covered all ten routes at nine viewports,
  and verified issues in mobile auth framing, control contrast, focus contrast, target sizes, and
  the homepage heading were corrected. Remaining follow-ups are nonblocking for Phase 3.

## AELPG-003A nonblocking follow-ups

| ID            | Priority | Task                                                                                  | Status      |
| ------------- | -------- | ------------------------------------------------------------------------------------- | ----------- |
| AELPG-003A-F1 | P2       | Create a matching out-of-stock illustration; preserve the stocked shelf label         | NOT_STARTED |
| AELPG-003A-F2 | P2       | Refine favicon geometry/contrast for 16px and dark browser chrome                     | NOT_STARTED |
| AELPG-003A-F3 | P2       | Review signed-in account screens and complete screen-reader and 200%/400% zoom checks | NOT_STARTED |

Commercial-use licensing verification is a separate public-launch requirement, not a Phase 3
development blocker.

## AELPG-004 verification and remaining closure work

- Implemented and verified on the local development stack: application state/review/activation;
  configurable evidence requirements; private compliance storage and document review; expiry and
  document-backed software eligibility; branch details, weekly hours, schedule exceptions, and
  PostGIS service areas; product master and supplier catalog; branch listings, PHP pricing,
  exchange-policy fields, and append-only price history; audit events; Partner and Admin dashboards.
- Verification: all 20 migrations applied locally; Prisma validation/generation, API/web tests and
  production builds, local RLS/security tests, invitation/notification database tests, Auth/Storage
  integration, asset validation and production dependency audit passed. Evidence is in
  `docs/TEST_RESULTS.md` and `docs/PHASE_03_ACCEPTANCE_REPORT.md`.
- The local `pnpm dev` entry point now rejects non-loopback, non-`aelpg`, or non-`aelpg_app`
  database targets before starting Turbo. The API dev task explicitly receives the validated
  `DATABASE_URL`; a real local startup was verified against the runtime role.
- Implemented: invitations and membership transitions, notification outbox and UI, local SMTP catcher
  delivery, private compliance quarantine, supplier/branch operations, catalog/pricing and audit.
- Remaining closure work: capture privileged Admin dashboard/MFA and complete Partner role workflows
  in an authenticated browser; complete authenticated dashboard viewport, axe and zoom checks.
  Production hosting, email provider, scanner operations, Storage lifecycle/backup, legal/privacy
  review and commercial artwork licensing remain release gates.
- Release boundary: private Storage is configured only for local development. Production secrets,
  storage lifecycle/backups, email delivery, legal review, licensing, and operational readiness
  remain unconfigured. AELPG-004 stays `IN_PROGRESS`; no real LPG sales are enabled.

## AELPG-004 closure blockers and follow-ups

| ID           | Priority | Task                                                                                            | Status                             |
| ------------ | -------- | ----------------------------------------------------------------------------------------------- | ---------------------------------- |
| AELPG-004-B1 | P0       | Run scanner-backed malware/quarantine verification and document production scanner operations   | COMPLETED locally; production open |
| AELPG-004-B2 | P1       | Privileged Admin dashboard capture, Partner role matrix and Phase 3 accessibility/browser sweep | IN_PROGRESS                        |
| AELPG-004-B3 | P0       | Fail closed on unsafe local dev database target and verify environment pass-through             | COMPLETED                          |
| AELPG-004-B4 | P1       | Diagnose intermittent bounded statement timeout during supplier membership revocation           | IN_PROGRESS                        |
| AELPG-004-R1 | P1       | Configure and verify production email adapter and delivery semantics                            | NOT_STARTED; production release    |
| AELPG-004-R2 | P1       | Production Storage access, retention, backup/restore, monitoring and legal/privacy review       | NOT_STARTED; production release    |

Do not start AELPG-005 or Phase 4 while AELPG-004 remains in progress.

## AELPG-INFRA-001 staging preparation

- Prepared locally: Next.js/Vercel workspace settings, deterministic public asset copying, API and
  pinned ClamAV/PostGIS Dockerfiles, staging environment inventory, cost assumptions, provider
  dashboard steps, private-service boundaries, and an owner-gated migration procedure.
- Not verified: GitHub repository privacy/branch rules, cloud account settings, Vercel build or
  protection, Railway service health/networking, hosted Supabase redirects/storage/email, live costs,
  hosted PostGIS extension availability, or any hosted migration.
- Owner decision needed: select GitHub Team or Enterprise for private branch protections. A GitHub
  required-reviewer gate for a private staging environment requires Enterprise Cloud; otherwise keep
  promotion manual and do not put provider credentials in Actions. The cost estimate excludes the
  seat-based GitHub plan until the owner chooses the access model.
- Owner-gated next work: review the existing `fix/staging-deployment` branch; verify private GitHub
  settings, the selected plan and artwork usage rights; then explicitly approve resource creation,
  controlled email, and the one-shot staging migration before any provider action.
