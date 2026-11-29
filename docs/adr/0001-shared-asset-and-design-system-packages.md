# ADR 0001: Shared brand assets and web design system

- Status: Accepted for Phase 2.5 implementation; logo approval remains pending.
- Date: 2026-11-29

## Context

The customer app had handwritten brand initials and a single app-local stylesheet. The project is a
pnpm monorepo and will later add partner, delivery, and admin surfaces. Nineteen existing
ElevenCreative images were available, but there was no source registry, reusable logo component, or
documented design token package. The project must not add future app shells or change the Phase 2
authentication and tenant-security boundaries.

## Decision

- Keep unmodified generation downloads under the top-level `assets/originals/elevencreative/` tree.
- Keep processed brand artwork, metadata, and documentation in the top-level `assets/` directory.
- Add `@aelpg/assets` for typed, verified local asset paths and dimensions.
- Add `@aelpg/ui` for web-facing shared tokens and React components; native applications may reuse
  token values and asset metadata without adopting the web component package.
- Serve processed asset categories in Customer Web through directory symlinks under
  `apps/customer-web/public/assets`; do not expose original downloads, the manifest, license record,
  or preview gallery. This avoids maintaining duplicate image copies.
- Use the existing customer app as the only active application. Reuse shared branding and auth
  illustration components without changing auth API calls, provider sessions, database schemas, or
  RLS policies.
- Keep logo concept 01 provisional. Use the inspected logo variation sheet as guidance and expose
  approval and commercial-use status in the asset manifest.
- Use VTracer as a pinned development dependency for SVG path conversion; validate output as
  path-only XML and keep high-resolution PNGs as source-of-truth derivatives.

## Consequences

- Future React web apps can consume the same token and component packages without copying assets.
- Native applications can use the typed registry metadata and shared color values, with native
  wrappers for presentation.
- Public asset URLs resolve to processed canonical files in a local monorepo checkout; deployments
  must preserve the repository symlinks and their root targets.
- Generated SVGs remain raster-derived and provisional until owner design review. The asset package
  does not establish commercial rights, trademark status, or legal clearance.
- The verified asset build, download process, and manual review exceptions are recorded in
  [`../ASSET_REGISTRY.md`](../ASSET_REGISTRY.md) and `assets/ASSET_MANIFEST.json`.

## Alternatives considered

- Copy every image into `apps/customer-web/public/`: rejected because it creates duplicate sources
  that can drift.
- Add separate app shells for partner, admin, delivery, and native apps: rejected because those
  phases are not active.
- Treat the generated logo as an approved trademark: rejected because owner approval and legal
  review are not documented.
