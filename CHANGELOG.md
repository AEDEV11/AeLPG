# Changelog

## Unreleased — AELPG-004 initial baseline

- Record owner approval of logo concept 01 as the working identity; trademark clearance and
  commercial-use licensing remain pending.
- Add an initial supplier onboarding, compliance metadata, branch management, and product catalog
  implementation using the existing shared packages. This baseline remains unverified against the
  local database and is not production-ready.
- Preserve the original and processed brand assets and shared `@aelpg/assets` and `@aelpg/ui`
  packages. No artwork was regenerated.

All notable changes to AeLPG are recorded here.

## Unreleased

- Add AELPG-003A brand originals, processed image assets, PWA icons, manifest, local gallery, and ZIP
  packaging/validation workflow. No new image generation was requested or run.
- Add `@aelpg/assets` and `@aelpg/ui` with shared design tokens, themes, logo/image/status/loading/error
  components, and a reusable dashboard layout; integrate the customer hero, auth artwork, app icons,
  and favicon without changing authentication flows.
- Record the concept 01 logo as provisional, leave commercial-use approval pending, and omit a
  mismatched out-of-stock illustration rather than mislabeling stocked inventory art.
- Implement Phase 2 email authentication with Supabase, verified API sessions, profile management,
  account recovery, and TOTP MFA.
- Add scoped RBAC, supplier/branch membership policies, PostgreSQL RLS, least-privilege runtime role,
  append-oriented audit functions, and secure super-admin bootstrapping.
- Add local Supabase Auth on isolated ports, local auth pages, database/API integration tests, and
  update project documentation and CI.
- Retain the Phase 0/1 monorepo, PostGIS foundation, and customer/API app shells.
