# AeLPG shared design system

## Status and scope

Phase 2.5 (AELPG-003A) established the core customer-facing brand system and reusable web components. The owner approved concept 01 as the working AeLPG identity for continued development. This approval is not trademark clearance or confirmation of commercial-use licensing. Phase 3 may reuse these tokens and components for Partner and Admin experiences; do not introduce another design system.

The system lives in `packages/assets` and `packages/ui`. The same brand tokens apply to Customer Web, future Partner/Admin/Delivery dashboards, and can be translated into native design tokens when a native app phase begins. React web components are for web apps; native applications should reuse the colors, typography, asset metadata, and approved artwork with native components.

## Brand palette

```css
:root {
  --brand-primary: #c2410c;
  --brand-primary-hover: #9a3412;
  --brand-secondary: #0f172a;
  --brand-accent: #ea5808;
  --color-success: #16a34a;
  --color-warning: #d97706;
  --color-danger: #dc2626;
  --color-background: #f8fafc;
  --color-surface: #ffffff;
  --color-text: #0f172a;
  --color-text-muted: #64748b;
  --color-border: #e2e8f0;
  --color-dark-background: #020617;
}
```

Use deep navy for body text and primary text surfaces. Use the primary orange for buttons and emphasis, with white button text. Keep the brighter accent for non-text marks and decorative details. Use dark foreground tokens for success, warning, and danger text so each state remains legible against a light surface.

WCAG contrast ratios calculated for the defined light surfaces: deep navy on white is 17.85:1, muted text on `#F8FAFC` is 4.55:1, primary orange on white is 5.18:1, and hover orange on white is 7.31:1. The brighter accent `#EA5808` is 3.56:1 on white, so it is reserved for non-text details. Success green `#16A34A` is 3.30:1 on white and warning amber `#D97706` is 3.19:1; use their dark foreground tokens (`#166534` and `#92400E`) for text. Danger red `#DC2626` is 4.83:1 on white; `#B91C1C` is used as the text foreground for additional margin.

The customer app uses `--color-control-border: #64748B` for text-field and secondary-button boundaries (4.76:1 against white). Use `--color-border: #E2E8F0` for grouping and card boundaries, not as the only visible edge of a form control. `--color-focus-ring: #0F172A` gives a 3px keyboard focus outline with 17.85:1 contrast on white, 17.06:1 on the page background, and 3.45:1 against the primary orange button fill. Keep the brighter orange out of focus indicators.

## Typography

- Headings: Manrope.
- Body and interface: Inter.
- Technical values: JetBrains Mono.

Customer Web loads the fonts with `next/font/google`; the production build bundles local font files and makes no runtime requests to Google Fonts. Inter and Manrope are used on current screens and were confirmed loaded in the browser. JetBrains Mono remains available through the shared token and a monospace fallback, but is not preloaded until a screen actually uses technical text.

## Themes

`ThemeProvider` accepts `customer`, `partner`, `delivery`, `admin`, `business`, and `insights`. These are application identities over the same brand palette, not competing color systems. Add an application-specific color only after a documented product need and contrast review.

## Components

`@aelpg/ui` exports:

- `BrandLogo` for the owner-approved working identity (concept 01); commercial-use rights remain
  pending and the identity is not trademark-cleared.
- `AelpgIcon` for the visually matched LPG icon PNGs.
- `EmptyState`, `StatusIndicator`, `LoadingState`, and `ErrorState` for common feedback states.
- `AuthPageFrame` for responsive auth artwork and content composition.
- `DashboardLayout` for future web dashboard navigation and content framing.
- `ThemeProvider` for shared app theme identity.

Use `@aelpg/assets` for actual verified paths and dimensions. Keep meaningful alt text on informative artwork; use empty alt text only when an icon is decorative beside equivalent text. Do not reference a missing `out-of-stock` illustration; the inspected sheet contains an inventory shelf with stocked cylinders.

The auth layout keeps the logo and a small illustration in one row on narrow screens so the form appears in the initial viewport. Use 44px minimum buttons, fields, and standalone text links. Honor `prefers-reduced-motion` for loading animation. Buttons and form-field wrappers are currently styled in Customer Web rather than exported as separate React components; keep that distinction clear when future apps need shared components.

`DashboardLayout` is the current shared shell foundation. There are not yet shared breadcrumb, dialog, data-table, or form-field components. Add those only when an active flow needs them, and keep partner/admin screens on these tokens and semantic variants rather than introducing a second palette.

## Accessibility and safety

- Preserve keyboard focus rings and visible action labels.
- Use `#C2410C` for white-on-orange buttons; do not use `#EA5808` for normal-size text on white.
- Use text colors appropriate to the background for status labels; a green/orange/red icon alone must not communicate status.
- Use responsive image sizes, intrinsic dimensions, and `priority` only for the homepage hero. Other images use Next.js lazy loading by default.
- Generated supplier, customer, and delivery scenes are illustrations. They do not verify real suppliers, staff, LPG handling practices, or legal compliance.
