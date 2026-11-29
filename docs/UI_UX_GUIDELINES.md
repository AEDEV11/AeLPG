# AeLPG UI/UX guidelines

## Scope

These guidelines cover the existing Customer Web and shared design foundation. They do not enable ordering, payments, supplier onboarding, delivery operations, or future app shells. The Phase 2.5 visual and responsive audit is recorded in [UI_UX_AUDIT.md](./UI_UX_AUDIT.md).

## Brand and typography

- Use the provisional concept 01 logo and shared navy/orange palette. Owner approval remains pending.
- Use Manrope for headings, Inter for interface and body copy, and JetBrains Mono for technical values when they appear. The fonts are bundled by `next/font`; use the declared system fallbacks.
- Use `#C2410C` for primary actions and links, `#0F172A` for primary text and keyboard focus, `#64748B` for muted text and control boundaries, and `#E2E8F0` for quiet grouping borders.
- Keep `#EA5808` to artwork and non-text emphasis. Do not use the accent, status green, or warning amber for normal-size text on white.
- Use text plus a shape or label for status. Do not communicate status by color alone.

## Customer experience

- Keep the current homepage explicit that ordering is not available. Do not add purchase controls, placeholder statistics, or supplier claims without verified data and a working action.
- Use direct labels, short instructions, and helpful recovery paths on forms. Keep validation and error messages adjacent to their action and announced with an appropriate status role.
- Keep brand artwork illustrative. It does not represent a real supplier, employee, service area, product certification, or compliance claim.
- Use one clear page heading, semantic regions and navigation labels, visible keyboard focus, and useful alternative text for informative images.
- Maintain 44px touch targets for primary controls and standalone links where practical. Keep input outlines distinct from their surfaces.

## Responsive layouts

- Use the existing 52rem breakpoint for the auth and dashboard shell transition and 36rem for compact shared states. Recheck content at 320, 360, 390, 430, 768, 1024, 1280, 1440, and 1920 CSS pixels.
- On narrow auth pages, keep the logo and a small, non-interactive illustration in one short row above the form. The form should be visible without scrolling on common phone heights.
- Stack two-column name fields at compact widths. Let home actions wrap without changing their destinations.
- Keep page shells and cards `min-width: 0`; allow long content to wrap and avoid fixed-width controls.
- Use intrinsic image dimensions and responsive `sizes`. Priority-load only the homepage hero; keep other illustrations lazy by default.
- Respect `prefers-reduced-motion`; the shared loading spinner stops animating for reduced-motion users.

## Shared components and future dashboards

- Reuse `BrandLogo`, `AuthPageFrame`, `LoadingState`, `ErrorState`, `EmptyState`, `StatusIndicator`, and `DashboardLayout` from `@aelpg/ui`.
- Keep current buttons and fields aligned to shared design tokens. Do not create a new CSS framework or duplicate shared logos and assets in application folders.
- `DashboardLayout` is a foundation shell, not a complete dashboard. Follow [DASHBOARD_DESIGN_GUIDELINES.md](./DASHBOARD_DESIGN_GUIDELINES.md) before adding Partner or Admin workflows.
- Build table, dialog, breadcrumb, upload, and wizard components only when an active page needs them and can supply their real behavior.

## Accessibility and validation status

- The audit measured key palette combinations and ran browser DOM checks for headings, image alternatives, control names, labels, duplicate IDs, target size, and viewport overflow. Sign-in keyboard order and focus visibility were checked.
- No axe-core package or equivalent automated WCAG scanner is installed in this workspace. The custom checks and visual review are not a full WCAG 2.2 AA certification.
- Screen-reader testing, 200%/400% zoom, and authenticated account-screen review remain manual follow-ups. The account routes redirect to sign-in without an authenticated session.
- Run `pnpm assets:validate` and `pnpm check` after changing shared assets or customer UI.
