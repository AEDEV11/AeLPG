# Development Progress

## Current phase

Phase 3 implementation — Supplier Onboarding, Compliance Management, Branch Management, and Product
Catalog (AELPG-004).

## Task status

| ID              | Status      | Evidence                                                                                                                                                                                                                                                                                                |
| --------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AELPG-001       | COMPLETED   | Requirements, repository assessment, MVP, architecture, data model, threat/compliance review, UX plan, and backlog are documented.                                                                                                                                                                      |
| AELPG-002       | COMPLETED   | Monorepo, customer web, API, shared packages, PostGIS foundation, CI, tests, and local checks are in place.                                                                                                                                                                                             |
| AELPG-003       | COMPLETED   | Supabase Auth, profiles/RBAC, database RLS, account API/UI, administrative MFA, and local integration checks pass; evidence is recorded in TEST_RESULTS.md.                                                                                                                                             |
| AELPG-003A      | COMPLETED   | Technical implementation and audit completed; 19 originals and 91 derivatives preserved, shared packages retained, and logo concept 01 approved as the working identity. Commercial-use licensing, favicon refinement, out-of-stock artwork, and remaining accessibility review are tracked separately. |
| AELPG-004       | IN_PROGRESS | Phase 3 started after owner approval of the working identity. Implement supplier onboarding, compliance management, branch management, and product catalog using existing shared UI and server/database authorization.                                                                                  |
| AELPG-INFRA-001 | IN_PROGRESS | Staging deployment configuration and operating guidance are prepared; hosted services, migrations, email and deployment remain outside this preparation task.                                                                                                                                           |
| AELPG-INFRA-002 | BLOCKED     | Actual deployment was authorized, but the owner-set spend limit is $0/month and Vercel/Railway CLI sessions are unauthenticated. No hosted resources were created or changed.                                                                                                                           |

## Phase 2 implementation

- Supabase Auth is the identity and credential authority. Local Auth runs separately from the
  existing application Postgres/PostGIS database.
- The API verifies provider claims and the current provider user, then checks profile state and
  scoped permissions on each protected request.
- PostgreSQL uses the non-superuser `aelpg_app` role, row-level security, composite tenant
  relationships, narrow security-definer procedures, and append-only audit access.
- Customer web supports registration, email verification callback, sign-in, recovery/reset,
  profile/settings, session refresh, logout, and TOTP MFA enrollment/verification.
- Sensitive administration requires provider-verified AAL2. The initial `SUPER_ADMIN` is provisioned
  only by an explicit CLI command after confirmed email and verified TOTP.
- Ordering, supplier onboarding, payments, inventory, and live LPG operations remain out of scope.

## Phase 2.5 implementation

- `@aelpg/assets` centralizes verified paths and intrinsic dimensions; `@aelpg/ui` provides shared
  brand, auth illustration, status, loading, error, empty-state, theme, and dashboard components.
- Customer Web uses the owner-approved concept 01 working logo, homepage scene, authentication illustrations,
  metadata, Open Graph art, and PWA icons. Existing authentication API calls and provider flows were
  not changed.
- All 19 source PNGs are in the master asset directory. Asset processing produced 91 derivatives;
  manifest validation and the 134-file ZIP archive passed. `pnpm check` passed after setting the
  local site origin used for Open Graph resolution.
- AELPG-003A completed the customer UI/UX audit, fixed the verified mobile auth, heading,
  border/focus, and target-size issues, and added [DASHBOARD_DESIGN_GUIDELINES.md](./DASHBOARD_DESIGN_GUIDELINES.md).
  Authentication, API, database, and RLS behavior were not changed.
- Owner approved logo concept 01 as the working identity for continued development. The approval is
  not trademark clearance or commercial-use licensing.
- The existing 19 source artworks, 91 processed derivatives, `@aelpg/assets`, and `@aelpg/ui` are
  preserved. The generated ZIP archive is excluded from Git.
- Missing out-of-stock artwork, small-size favicon refinement, signed-in accessibility review, and
  screen-reader/200%/400% zoom checks are nonblocking follow-ups; they do not block AELPG-004.
- Commercial-use licensing remains a public-launch requirement. Supplier approval and live sales,
  payments, and production operations remain behind their separate release gates.

## Phase 3 implementation

- The initial local Git baseline is `984aab0fb29aadfcd69e155f2cd075626fbab825` and explicitly
  records an initial, unverified Phase 3 implementation. It is not a production-ready release.
- Ten additive Phase 3 migrations are applied to the isolated local `aelpg` database; Prisma reports
  all 20 migrations applied, PostGIS 3.5.2 is available, and pre-existing records were preserved.
  Supabase Auth/Storage remains a separate local service.
- Implemented API and database work covers supplier application submission/review/activation,
  configurable compliance requirements, private evidence upload/review, expiry and evidence-backed
  eligibility, branch details/hours/overrides/PostGIS service areas, shared and supplier catalogs,
  branch listings, PHP pricing, exchange terms, immutable price history, and audit events.
- Partner and Admin dashboards use `@aelpg/ui`, `@aelpg/assets`, shared tokens, and
  `DASHBOARD_DESIGN_GUIDELINES.md`. Mutations call authenticated API operations; UI visibility does
  not replace server/database authorization.
- RLS, composite tenant keys, SECURITY DEFINER ownership/ACL/search-path checks, and least-privilege
  `aelpg_app` remain enabled. Actual local RLS and provider/API supplier workflow tests pass.
- Staff invitations support supplier and branch scope, token rotation, accept/decline/revoke/cancel,
  history, membership role changes and revocation. Database-backed notifications, a transactional
  delivery queue, local SMTP catcher and notification dashboard are implemented and covered by the
  local security and provider integration suites.
- Compliance uploads are private, format/size/signature validated and quarantined. The pinned local
  ClamAV 1.5.5 service now scans the exact stored bytes and SHA-256; clean fixtures, EICAR detection,
  fail-closed quarantine and the full local Auth/Storage integration passed. File signature checks
  are not malware scans. The read-only storage/database reconciliation command found zero missing
  or orphaned local objects. Production scanner operations remain a release requirement.
- The exact Phase 3 prompt supplied on 2026-11-30 is preserved in
  `docs/prompts/PHASE_03_SUPPLIER_MANAGEMENT.md`. Earlier unavailable prompts were not reconstructed.
- No checkout, reservations, inventory movement, payments, delivery dispatch, production hosting,
  or real LPG sales were activated.

## Repository baseline

- Initial local commit `984aab0fb29aadfcd69e155f2cd075626fbab825` records an initial, unverified
  Phase 3 implementation, not a production-ready release. GitHub reports `AEDEV11/AeLPG` is public.
  PR #10 merged to `main` at `7f0f63b`; branch protection and required checks remain unverified.
- Node.js 22.23.1 is the selected local version, recorded in `.nvmrc`; CI reads the same file. The
  default shell pnpm shim is not the project-pinned version, so repository commands use pnpm 12.23.0.
- The earlier Phase 2 master prompt was unavailable and was not reconstructed. The exact Phase 3
  prompt supplied for AELPG-004 is stored at `docs/prompts/PHASE_03_SUPPLIER_MANAGEMENT.md`.
- An unrelated Supabase stack was already running on its default ports. AeLPG uses ports 54420–54429
  and a separate loopback Docker network; the existing stack was left running and unchanged.

## Verification status

The verification commands and their latest actual outcomes are recorded in
[TEST_RESULTS.md](./TEST_RESULTS.md). GitHub Actions run `46403856750` verified tenant isolation and
started the pinned scanner successfully, then failed because a blank optional `SMTP_HOST` was
rejected while email delivery was disabled. A focused fix and regression tests are in progress on
`fix/ci-scanner-runtime`, based on PR #10 merge commit `7f0f63b`; this follow-up has not yet been
committed or run in GitHub Actions. Local validation, production builds and isolated scanner runtime
checks passed. No cloud resource or deployment was created.

## Remaining limitations

- Provider and application records live in separate databases. Profiles are provisioned on a
  verified authenticated request; there is no cross-database foreign key or provider deletion
  webhook yet.
- The database identity setting is trusted only after the API verifies the provider token. A
  compromised API process can set that context; the RLS boundary protects against omitted tenant
  filters and accidental application query errors, not a compromised application host.
- The API rate limiter is process-local. Multi-instance deployments need a shared limiter or a
  trusted edge control.
- There is no production Auth project, email delivery provider, production supplier approval or
  evidence for live operations, legal review, production infrastructure, or live marketplace workflow.
- AELPG-004 remains in progress: privileged Admin browser/MFA, the authenticated Partner role matrix,
  and authenticated dashboard responsive/accessibility checks remain unverified. The local scanner
  acceptance is complete, while production scanner operations, email provider, hosting,
  legal/privacy review and artwork licensing remain release requirements.
- AELPG-INFRA-002 is blocked by the owner's `$0/month` recurring spend cap. Vercel CLI is logged
  out and Railway CLI requires login. Supabase CLI lists an existing `AeLPG` project in Tokyo, but
  it has not been confirmed as staging and was not linked or changed. GitHub confirms the repository
  is public; branch protection remains unverified. No hosted database, Auth/Storage configuration,
  email, or deployment has been changed.
- Current GitHub plan features were checked against official documentation: private branch protection
  needs Team or Enterprise; a required-reviewer environment gate on a private repository needs
  Enterprise Cloud. The repository owner has not selected/verified a plan, so the staging approval
  mechanism and per-seat cost remain an owner decision.
- Actions run `46381506820` lacked the ClamAV service; merged PR #10 fixed scanner startup and
  cleanup. Run `46403856750` subsequently pulled the immutable image and reached healthy state, but
  failed when scanner tests loaded the intentionally blank `SMTP_HOST` from `.env.example` while
  email was disabled. The follow-up makes blank optional SMTP host values unset, retains SMTP-mode
  validation, and adds regression tests. The scanner verifier now checks the registry manifest and
  platform separately from the image config ID. Local tests and isolated runtime scans pass; a
  follow-up Actions run remains outstanding.
- An early dev-server launch used Turbo strict environment filtering, which dropped an explicit local
  database override and caused one read-only `/auth/me` request to reach the hosted `DATABASE_URL`
  from ignored `.env`; it failed on a missing profile relation. No migration or write was issued to
  that target. The process was stopped and all later tests used verified local services. `pnpm dev`
  now validates the loopback database and `aelpg_app` runtime role before Turbo starts; the API task
  explicitly receives the validated URL. Accepted/rejected URL tests and a real local startup passed.
- AELPG-003A uses logo concept 01 as the owner-approved working identity. Commercial-use licensing
  and public-launch review remain pending; no trademark registration or release clearance is claimed.
- The fictional local Partner dashboard was visually inspected in an authenticated browser session.
  A fresh local Admin login rendered the expected protected-route AAL2/role gate, but no privileged
  Admin dashboard capture or browser MFA enrollment was completed. Phase 3 responsive viewport,
  screen-reader and 200%/400% zoom review were not completed; no axe-core scanner was available.
- Two PostgreSQL timeout-cancellation entries are present in the reviewed 96-hour log window. The
  log does not identify their statements; one earlier surfaced during membership revocation. Three
  recent complete integration runs measured successful branch/supplier revocations at 36–91 ms.
  The issue is intermittent and unresolved; the 1,500 ms limit remains and no mutation retry was
  added. A separate transient Prisma/WASM CLI failure also remains unexplained.
- The out-of-stock illustration target was omitted after visual review because the corresponding
  source panel depicts stocked cylinders. This nonessential image does not block AELPG-004.
