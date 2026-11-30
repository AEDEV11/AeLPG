# Changelog

All notable AeLPG changes are recorded here.

## Unreleased — AELPG-004

- Extend supplier onboarding, configurable compliance review, private compliance document storage,
  evidence-based operational eligibility, branch scheduling, PostGIS service areas, supplier and
  branch product catalogs, PHP pricing, exchange policy, immutable price history, and Partner/Admin
  workflows.
- Add supplier and branch staff invitations, token rotation and single-use verified acceptance,
  membership/role management, invitation history, recipient-isolated in-app notifications, and a
  transactional email outbox with retry scheduling and local SMTP catcher delivery.
- Quarantine private compliance uploads until the pinned local ClamAV scanner returns `CLEAN` for
  the exact stored bytes and checksum; clean synthetic files, EICAR detection, scan gating and the
  full local Auth/Storage integration passed.
- Add a read-only, local-guarded storage/object metadata reconciliation command; it reported zero
  orphaned or missing objects after integration cleanup. Document unresolved statement-timeout
  evidence and monitoring without loosening database bounds or adding mutation retries.
- Apply and verify ten additive Phase 3 migrations on the isolated local development database
  (20 total). Keep AELPG-004 in progress while authenticated dashboard/MFA and accessibility checks,
  timeout investigation, local DB-target startup safety and production release requirements remain.
- Keep the API's direct database connection optional and operator-only; production runtime uses the
  least-privilege application database role.
- Record the initial local baseline at `984aab0fb29aadfcd69e155f2cd075626fbab825`; it contains an
  unverified Phase 3 implementation and is not a production release.

## 2026-11-30 — AELPG-003A technical closure

- Record owner approval of logo concept 01 as the working identity for continued development.
- Preserve all 19 original artworks, 91 processed derivatives, and shared `@aelpg/assets` and
  `@aelpg/ui` packages. No new artwork was generated.
- Record commercial-use licensing and trademark clearance as pending public-launch requirements.
- Track the missing out-of-stock illustration, favicon refinement, and remaining accessibility review
  as nonblocking backlog items.

## Unreleased — AELPG-003A and Phase 2

- Add brand originals, processed image assets, PWA icons, manifest, local gallery, and ZIP
  packaging/validation workflow.
- Add `@aelpg/assets` and `@aelpg/ui` with shared design tokens, themes, logo/image/status/loading/error
  components, and a reusable dashboard layout; integrate the customer hero, auth artwork, and app icons.
- Implement Phase 2 email authentication with Supabase, verified API sessions, profile management,
  account recovery, TOTP MFA, scoped RBAC, supplier/branch membership policies, PostgreSQL RLS,
  least-privilege runtime role, append-oriented audit functions, and secure super-admin bootstrapping.
- Add local Supabase Auth on isolated ports, local auth pages, database/API integration tests, and CI.
- Retain the Phase 0/1 monorepo, PostGIS foundation, and customer/API app shells.
