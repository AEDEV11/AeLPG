# Development Backlog

Statuses: NOT_STARTED, IN_PROGRESS, BLOCKED, IN_REVIEW, TESTING, COMPLETED.

| ID         | Priority | Task                                                                                                  | Dependencies                    | Status      |
| ---------- | -------- | ----------------------------------------------------------------------------------------------------- | ------------------------------- | ----------- |
| AELPG-001  | P0       | Phase 0 requirements, repository assessment, architecture, ERD, threat/compliance review, and backlog | None                            | COMPLETED   |
| AELPG-002  | P0       | Phase 1 monorepo, tooling, active app shells, shared packages, PostGIS migration, tests, and CI       | AELPG-001                       | COMPLETED   |
| AELPG-003  | P0       | Authentication, roles, sessions, tenant isolation, and security tests                                 | AELPG-002                       | COMPLETED   |
| AELPG-003A | P0       | Phase 2.5 brand assets, shared design foundation, and customer-web integration                        | AELPG-003                       | COMPLETED   |
| AELPG-004  | P0       | Supplier onboarding, compliance management, branch management, product catalog, and approval controls | AELPG-003A technical completion | IN_PROGRESS |
| AELPG-005  | P0       | Branch pricing, inventory ledger, and concurrency safety                                              | AELPG-004                       | NOT_STARTED |
| AELPG-006  | P0       | Customer discovery, service areas, checkout, and order state machine                                  | AELPG-005                       | NOT_STARTED |
| AELPG-007  | P0       | Authorized delivery assignment, confirmation, and incident handling                                   | AELPG-006                       | NOT_STARTED |
| AELPG-008  | P0       | Cash-on-delivery reconciliation, audit, support, notifications, and basic reporting                   | AELPG-007                       | NOT_STARTED |
| AELPG-009  | P0       | Security hardening, operational readiness, and MVP acceptance tests                                   | AELPG-003 through AELPG-008     | NOT_STARTED |
| AELPG-010  | P0       | Controlled pilot preparation and approval gates                                                       | AELPG-009                       | NOT_STARTED |
| AELPG-011  | P1       | Validated subscription and supplier billing capabilities                                              | AELPG-010                       | NOT_STARTED |
| AELPG-012  | P2       | Native customer and delivery applications                                                             | Pilot validation                | NOT_STARTED |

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

## AELPG-004 initial implementation

- Implemented in this work slice: supplier application draft/edit/submit and platform review;
  compliance metadata create/edit/review; branch create/read/update; shared product master and
  supplier catalog selection; Partner and Admin pages built on `@aelpg/ui`.
- Security boundary: API permission and MFA guards, database permission checks, identity-scoped
  transactions, audit entries, RLS, and least-privilege `aelpg_app` reads remain in force.
- Still required: apply and exercise the additive migration only on the isolated local stack; complete
  focused workflow and RLS verification; configure a private document-storage design before any
  document upload is accepted. AELPG-004 remains `IN_PROGRESS`.
