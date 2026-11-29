# Development Progress

## Current phase

Phase 3 implementation — Supplier Onboarding, Compliance Management, Branch Management, and Product
Catalog (AELPG-004).

## Task status

| ID         | Status      | Evidence                                                                                                                                                                                                                                                                                                |
| ---------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AELPG-001  | COMPLETED   | Requirements, repository assessment, MVP, architecture, data model, threat/compliance review, UX plan, and backlog are documented.                                                                                                                                                                   |
| AELPG-002  | COMPLETED   | Monorepo, customer web, API, shared packages, PostGIS foundation, CI, tests, and local checks are in place.                                                                                                                                                                                             |
| AELPG-003  | COMPLETED   | Supabase Auth, profiles/RBAC, database RLS, account API/UI, administrative MFA, and local integration checks pass; evidence is recorded in TEST_RESULTS.md.                                                                                                                                             |
| AELPG-003A | COMPLETED   | Technical implementation and audit completed; 19 originals and 91 derivatives preserved, shared packages retained, and logo concept 01 approved as the working identity. Commercial-use licensing, favicon refinement, out-of-stock artwork, and remaining accessibility review are tracked separately. |
| AELPG-004  | IN_PROGRESS | Phase 3 started after owner approval of the working identity. Implement supplier onboarding, compliance management, branch management, and product catalog using existing shared UI and server/database authorization.                                                                                  |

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

- The initial Git baseline records an initial, unverified AELPG-004 implementation. It is not a
  production-ready release and does not enable LPG sales.
- AELPG-004 is active. Its implementation must keep verified identity, tenant authorization, RLS,
  private-document handling, and audit controls enforced by the API/database.
- Partner and Admin experiences reuse `@aelpg/ui`, `@aelpg/assets`, and the dashboard guidance. UI
  visibility does not replace server authorization.
- Product catalog work in this phase does not enable branch pricing, inventory movements, checkout,
  ordering, or live LPG sales; those remain later release-gated capabilities.
- Initial implementation now includes additive supplier application, compliance metadata, branch,
  product master, and supplier catalog schema/API work, with Partner and Admin routes reusing
  `@aelpg/ui`. Branch details can be created, read, and updated under supplier or branch-scoped
  authorization. Private document upload/storage remains explicitly unimplemented until an
  authorized private storage design is configured.
- The additive AELPG-004 migration has not been applied. The configured database target was not
  verified as loopback-only, so no migration command was run. Apply and exercise it against the
  isolated local Supabase/Postgres development stack before treating this slice as complete.
- The session-referenced Phase 3 master prompt is not present in the checkout. Work is based on the
  checked-in business, API, security, role, and dashboard specifications; no missing prompt content
  is being represented as verified acceptance criteria. The exact Phase 3 baseline/continuation
  prompt supplied on 2026-11-30 is now preserved in `docs/prompts/PHASE_03_SUPPLIER_MANAGEMENT.md`.

## Repository baseline

- The original workspace files were untracked when Phase 2 began; no commit or remote exists.
- Node.js 22.23.1 is the selected local version, recorded in `.nvmrc`; CI reads the same file. The
  default shell pnpm shim is not the project-pinned version, so repository commands use pnpm 12.23.0.
- The complete master prompt was provided as a session attachment, but `docs/MASTER_PROMPT.md` is
  absent. No replacement copy was fabricated.
- An unrelated Supabase stack was already running on its default ports. AeLPG uses ports 54420–54429
  and a separate loopback Docker network; the existing stack was left running and unchanged.

## Verification status

The verification commands and their latest actual outcomes are recorded in
[TEST_RESULTS.md](./TEST_RESULTS.md). Hosted GitHub Actions have not run because no Git remote is
configured.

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
- AELPG-004 is still in progress. The new database migration needs local application and database
  verification; private supplier document storage has not been configured.
- AELPG-003A uses logo concept 01 as the owner-approved working identity. Commercial-use licensing
  and public-launch review remain pending; no trademark registration or release clearance is claimed.
- Authenticated account screens were source-reviewed but not visually captured without a test
  session. Screen-reader and zoom testing remain manual follow-ups; no axe-core scanner was available.
- The out-of-stock illustration target was omitted after visual review because the corresponding
  source panel depicts stocked cylinders. This nonessential image does not block AELPG-004.
