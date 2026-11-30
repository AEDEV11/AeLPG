# AeLPG asset registry

## Source retrieval

ElevenCreative access is available through the connected MCP server. The read-only flow `FLZMwnBZwBD6eWQeq5nc` was verified on 2026-11-29. All 19 requested generation IDs reported completed image outputs. Full-resolution PNGs were downloaded from fresh `full_res_url` values, with HTTP status, content type, PNG signature, Pillow decode, dimensions, and SHA-256 checked. The generation records and local source paths are in [`../assets/ASSET_MANIFEST.json`](../assets/ASSET_MANIFEST.json).

The flow currently reports 17 generation nodes plus the working master static asset; the requested 19 historical generation IDs were independently retrieved through `creative_get_generations` in five batches (4, 4, 4, 4, and 3). No generation endpoint was called.

| Category      | Generation IDs                                                                                 | Preserved source files                                                                               |
| ------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Logo concepts | `l8vYn2hsr714Yrf5k9Q1`, `ZO5wtK0lDvzIPEn4toaa`, `CKIStKgqch8SmNu0Vkwj`, `uj0syYazxyCxVHhd3BRA` | `logos/logo-concept-01.png` through `logo-concept-04.png`                                            |
| Branding      | `h5zTac9ACYhedkS392W9`, `hVUoyU1e3yQ4dWYcMcQH`, `UgFolz7gd7nhj3eLg3Zm`                         | `branding/brand-symbol.png`, `branding/logo-variations-sheet.png`, `branding/brand-guidelines.png`   |
| Application   | `9EYBthngG57rP2GWPA47`, `os4zgRhuYjdY29hZCrwD`, `aJwUNrms1gdhkcgItH52`                         | `application/app-icon.png`, `application/ecosystem-icons-sheet.png`, `application/splash-screen.png` |
| Website       | `6lbKiDwp1hz4eoDyDhyo`                                                                         | `website/hero-homepage.png`                                                                          |
| Illustrations | `OXMOVViZkOwOsAGaA3SP`, `8GT0GKr87jJlppzDYpy9`, `HWEDqfjPKLOOEkDFihM4`, `0MmfNvhDA096VapxIIoR` | authentication, LPG icon, empty-state, and supplier/delivery sheets                                  |
| Product       | `IksG0iwE2Qm0IagGmO5Z`                                                                         | `products/generic-lpg-cylinder.png`                                                                  |
| Marketing     | `Med68ENlWictc64IbhTs`, `uHBpVC0UpGLNvHFd1B5w`, `jdHS4lgr9Hlkb6ls7eXJ`                         | Facebook cover, supplier recruitment, and customer launch PNGs                                       |

## Processed paths

The typed path registry is [packages/assets](../packages/assets/src/index.ts), and reusable web components are in [packages/ui](../packages/ui/src/index.ts). Customer Web serves the canonical repository `assets/` directory through the `apps/customer-web/public/assets` symlink, so there is no second copy of the image library.

- Logos: `assets/branding/aelpg/` contains concept 01 full-color, stacked, dark-background, white, black, and orange PNGs plus seven path-only SVGs.
- Brand references: `assets/branding/guidelines/` contains optimized guideline and variation sheets.
- App icons: `assets/icons/application/` has six visually confirmed crops from the 3×2 sheet.
- LPG icons: `assets/icons/lpg/` has sixteen transparent PNGs from the 4×4 sheet. They remain PNG because a small vector trace could not be trusted to preserve Lucide-like strokes at 24×24.
- Auth art: `assets/illustrations/authentication/` has six crops from the 3×2 sheet.
- Empty states: `assets/illustrations/empty-states/` has fourteen matching state crops plus `inventory-stock.webp`. The top-row fifth cell shows shelves full of cylinders, not an out-of-stock state; `out-of-stock.webp` is intentionally omitted.
- Supplier and business scenes: `assets/illustrations/suppliers/`, `assets/illustrations/delivery/`, and `assets/illustrations/business/` contain six exact crops.
- Images: `assets/images/hero/` contains the original-as-WebP hero, responsive widths up to 1920px, and a right-side scene crop that avoids duplicating the embedded poster headline. `assets/images/products/` contains the generic cylinder placeholder.
- PWA: `assets/pwa/` and `assets/mobile/icons/` contain the required PNG/ICO sizes, adaptive icon layers, and notification mark.
- Marketing: optimized artwork is under `assets/marketing/{facebook,recruitment,launch}/`.

## Commands

`pnpm assets:download` reads fresh MCP generation metadata from stdin. `pnpm assets:process` extracts and optimizes assets and generates path-only logo SVGs. `pnpm assets:validate` checks dimensions, decodes, checksums, manifest paths, SVG content, local web references, and secret-like URL patterns. `pnpm assets:package` packages the actual files and validates ZIP integrity. None of these commands runs automatically during production builds.

The local preview gallery is [`../assets/preview/index.html`](../assets/preview/index.html). It contains only local project assets and is not routed from the public website.

## AELPG-003A UI/UX audit

The original four logo concepts and the current variation sheet were reviewed visually. The owner approved concept 01 as the working AeLPG identity for continued development; this is not trademark clearance or confirmation of commercial-use licensing. AELPG-003A's technical implementation and audit are complete. Customer Web uses concept 01 derivatives for the wordmark, favicon, and app icon. The homepage uses the scene-only WebP and the auth routes use the matching login, registration, recovery, and verification illustrations. Their alt text describes the artwork rather than claiming a real supplier or service. Preserve all 19 original artworks and 91 processed derivatives; keep the generated ZIP out of Git.

The production asset boundary was checked after build: curated logo and auth illustration paths returned HTTP 200; original masters, `ASSET_MANIFEST.json`, `assets/preview/index.html`, and `LICENSES.md` returned HTTP 404. Public category symlinks do not include `originals/` or the preview gallery. The manifest contains no URL fields or secret-like credential keys. Asset validation also checked SVG content, checksums, dimensions, decodability, and references; see [TEST_RESULTS.md](./TEST_RESULTS.md).

The local manifest and workspace do not retain the temporary signed download URLs or a persisted prior execution log, so the expiry of a previously exposed URL could not be rechecked from this checkout. No new signed URL was requested. Commercial-use licensing remains a public-launch requirement pending owner verification of the applicable account plan and terms; generated artwork is not a trademark or legal clearance.
