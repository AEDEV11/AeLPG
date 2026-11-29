# AeLPG brand assets

This directory is the canonical source for the AeLPG brand asset set. Original ElevenCreative PNGs are preserved byte-for-byte under `originals/elevencreative/`. Processed derivatives, the machine-readable manifest, and a local visual gallery live alongside them.

## Structure

- `originals/elevencreative/` — 19 full-resolution source images grouped by type.
- `branding/aelpg/` — logo PNG/SVG variants and standalone symbol.
- `branding/guidelines/` — optimized visual reference sheets.
- `icons/application/` and `icons/lpg/` — extracted application and LPG icon assets.
- `illustrations/` — authentication, business, delivery, supplier, and empty-state imagery.
- `images/` — homepage hero and generic cylinder placeholder.
- `mobile/` and `pwa/` — app icon, splash, favicon, and installable web app icon outputs.
- `marketing/` — Facebook, supplier recruitment, and customer launch artwork.
- `ASSET_MANIFEST.json` — source IDs, paths, dimensions, file sizes, checksums, processing notes, approval, and rights status.
- `LICENSES.md` — source attribution and release limitations.
- `preview/index.html` — local, development-only gallery generated from the manifest.

## Processing

Use Node.js 22 and the workspace-pinned pnpm 12.23.0. Install Python asset tooling with `python3 -m pip install -r scripts/requirements-assets.txt` if Pillow is not available.

- `pnpm assets:process` creates the processed derivatives and local preview. It uses the pinned `@visioncortex/vtracer` package for path-only SVG output.
- `pnpm assets:validate` decodes assets, checks format and dimensions, verifies manifest hashes and paths, scans SVG safety, checks the local public mapping, and reports intentionally omitted mismatches.
- `pnpm assets:package` validates, builds `exports/AeLPG-Brand-Assets.zip`, then checks its CRC and extraction contents.
- `pnpm assets:download` accepts one JSON response object from `creative_get_generations` on stdin. The object must contain the approved flow ID and fresh `full_res_url` values for all 19 expected generation IDs. Request generations in batches of four from ElevenCreative, combine only the returned metadata, and pass it through stdin. Do not save signed URLs in the repository, terminal logs, documentation, or archive; use a temporary file outside the repository if the MCP client cannot pipe directly, then remove it.

Downloading is explicit and is not part of build, lint, typecheck, or tests. Never run an image generation tool to retry a failed download.

## Customer Web delivery

`apps/customer-web/public/assets` contains directory symlinks only for processed categories (`branding`, `icons`, `illustrations`, `images`, `marketing`, `mobile`, and `pwa`). Next.js serves `/assets/...` without copying files. The original PNGs, manifest, license record, README, and preview gallery are not linked into the public tree. Verify the mapping with `pnpm assets:validate` before a web build or deployment.

Brand usage in React should go through `@aelpg/assets` and `@aelpg/ui`. Keep alt text specific to the visible artwork. Do not present generated people or storefronts as real AeLPG suppliers or employees.
