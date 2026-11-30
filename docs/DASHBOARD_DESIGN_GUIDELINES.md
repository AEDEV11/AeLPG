# Partner and Admin dashboard design guidelines

**Status:** Phase 3 guidance applied to the AELPG-004 Partner and Admin workspaces. Remaining keyboard, screen-reader, zoom, and signed-in visual checks are still required before release review.

## Design goals

- Keep operational work easy to scan, with one clear primary action per view.
- Reuse the customer-facing tokens and existing `DashboardLayout`; do not add another CSS framework or app shell before its phase is active.
- Show operational or compliance claims only from verified server data. Avoid sample totals, placeholder approval states, or fake supplier records in production UI.
- Keep tenant, permission, and workflow decisions enforced by the API/database. UI visibility is not authorization.

## Dashboard shell

- **Desktop:** use a fixed-width left navigation rail of about 15–17rem and a flexible `min-width: 0` content area. Keep the active destination visible by text and a non-color cue.
- **Top area:** show the page title, one breadcrumb trail where it adds context, and only actions available to the current role. Place tenant/business identity and the account menu in a consistent location.
- **Tablet and phone:** collapse the rail into a compact top navigation with a working menu control. Keep the selected page and primary action visible without horizontal scrolling. Do not add inert menu buttons.
- **Page width:** constrain dense forms and long reading views; allow tables and review queues to use the remaining width. Keep action buttons and focus outlines inside the viewport.

The shared `DashboardLayout` provides the brand, optional navigation, title, actions, and theme. The current Partner and Admin route navigation remains destination-based and server-rendered. Add mobile-menu or role-aware navigation only with a working accessible behavior and an active requirement.

## Page patterns

| Pattern                      | Guidance                                                                                                                                                                                                                                                 |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard summaries          | Use a small number of verified, time-bounded summaries. Include the period and definition; link to the underlying list. Use text labels and restrained status color.                                                                                     |
| Responsive data tables       | Keep column headings associated with values. On phones, use labeled row summaries or an explicitly scrollable table with keyboard access; do not silently clip columns. Provide empty, loading, and error states.                                        |
| Search and filters           | Keep search, status, branch, and date filters close to the result count. Preserve filters when navigating back. Label clear/reset actions and expose active filters as text.                                                                             |
| Supplier onboarding wizard   | Show named steps and current progress; save drafts only when the server supports it. Explain required evidence before upload and distinguish incomplete, submitted, and returned states.                                                                 |
| Business profile forms       | Group related fields, use visible labels and examples, preserve entered values after recoverable errors, and summarize server validation beside the affected field.                                                                                      |
| Compliance document upload   | State accepted file types, size limits, required fields, and document visibility before selection. Show upload progress, retryable errors, and a clear submitted state. Store private documents through authorized storage paths only.                   |
| Approval queues              | Make status, age, branch/business, and missing information scannable. Keep approve, reject, and request-changes actions separate and require a reason where the workflow requires one. Do not imply an approval occurred before server confirmation.     |
| Document review              | Keep the document preview and metadata together. Provide keyboard-accessible zoom/download controls only when authorized; show version, submitter, and review history as text.                                                                           |
| Product catalog              | Use a searchable list with clear product identity, package size, and active state. Treat supplier-supplied values as untrusted until validated by the API. Do not present prices or inventory as current without a live source.                          |
| Branch management            | Make the owning business and branch relationship explicit. Provide a compact list/map choice only when location data is available and authorized.                                                                                                        |
| Employee management          | Show role and branch scope as text. Keep invitation, suspension, and role changes behind server authorization and a confirmation step. Never infer permission from a client-side role label.                                                             |
| Status indicators            | Pair color with a word label and, where useful, an icon. Use the shared success/warning/danger foreground tokens on their matching surfaces.                                                                                                             |
| Confirmation dialogs         | State the affected business, record, and consequence. Give cancel a clear path, move focus into the dialog, trap focus while open, return focus to the trigger, and announce errors. Destructive or high-impact actions must be confirmed by the server. |
| Administrative audit history | Use an append-only, read-oriented view with actor, action, affected record, time, and reason. Respect authorization and avoid exposing secrets or private document contents in event summaries.                                                          |

## Accessibility and responsive rules

- Target WCAG 2.2 AA, but verify with both automated checks and manual assistive-technology testing before release.
- Keep a single logical H1, semantic navigation landmarks, visible keyboard focus, associated labels, and status/error announcements.
- Use the shared 44px control/link target and focus tokens. Check contrast for each foreground/background pair, including disabled and selected states.
- Test at the nine viewport sizes in [UI_UX_GUIDELINES.md](./UI_UX_GUIDELINES.md), at 200% and 400% zoom, and with keyboard-only navigation. Keep table alternatives usable without a pointer.
- Respect `prefers-reduced-motion`; avoid animation as the only way to reveal a state.

## Reuse and implementation boundary

Use `@aelpg/ui` for `BrandLogo`, common status/empty/error/loading feedback, and the existing dashboard shell. Use `@aelpg/assets` for verified artwork paths. Add a shared table, breadcrumb, dialog, upload, or wizard component only when an active acceptance criterion needs it and its behavior can be implemented and tested. Keep business rules, tenant ownership, and approval outcomes on the server/database.

The AELPG-004 Partner workspace covers supplier application, compliance evidence upload, branch hours and schedule overrides, PostGIS service areas, supplier/branch product listings, PHP prices and immutable history. The Admin workspace covers application and evidence review, requirement configuration, and software eligibility. These routes reuse `DashboardLayout`, `StatusIndicator`, shared type, color, focus, and asset packages. Server actions call authenticated API operations; route visibility does not confer supplier or platform permissions. The UI distinguishes evidence/workflow status from legal compliance and does not enable checkout or live sales.
