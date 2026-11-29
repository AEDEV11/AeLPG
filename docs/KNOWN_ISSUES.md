# Known Issues and Open Questions

## Implementation limitations

- Auth identities and AeLPG profiles are stored in separate databases. The first verified API
  request creates/activates the profile; deleting a provider user does not yet cascade to AeLPG.
  Add a trusted provider event or a controlled reconciliation process before production.
- The custom PostgreSQL identity setting is established by trusted API code after token verification.
  A compromised API process can impersonate an identity at the database connection layer; the RLS
  boundary protects against query mistakes, not a compromised application host.
- Rate limits are in-memory per API process and reset on restart. Production multi-instance
  deployments need a shared limiter or trusted edge enforcement.
- Supplier onboarding, compliance metadata, branch management, and catalog APIs are being introduced
  in AELPG-004. No customer purchase or live sales flow is available.
- The AELPG-004 additive migration has not been applied or exercised. The configured database target
  was not confirmed as loopback-only, so migration commands were withheld; use the isolated local
  Supabase/Postgres development stack for migration review.
- Private supplier document storage and upload are not configured. Current compliance records store
  metadata only. A metadata review state does not establish regulatory compliance.
- Supabase's local email catcher is not a production email service. Real email deliverability,
  sender authentication, and provider settings remain unconfigured.
- API unexpected exceptions are returned generically by Nest, while internal server logging and
  production log redaction/retention are not configured.

## External and project blockers

- No production Supabase project, production credentials, payment/email provider, deployment target,
  backups, monitoring, or alerting are configured.
- No legal or regulatory review has been completed. Software controls do not establish compliance.
- A private vulnerability-reporting contact and response SLA have not been configured.
- The earlier Phase 2 master prompt is not available in this checkout and was not reconstructed. The
  exact Phase 3 prompt supplied for AELPG-004 is preserved in
  `docs/prompts/PHASE_03_SUPPLIER_MANAGEMENT.md`.
- There is no configured Git remote or commit; hosted CI and hosted secret scanning have not run.

## Local environment notes

- The existing AeLPG application Postgres/PostGIS remains on `127.0.0.1:5432`.
- AeLPG local Supabase Auth uses loopback ports 54420–54429 to avoid the unrelated default-port
  Supabase stack already running on this workstation.
- Local provider keys are generated into ignored, mode-0600 environment files. Never copy them into
  tracked files or production settings.

## AELPG-003A brand and asset review

- Logo concept 01 is approved as the working identity for continued development. This does not make
  it an officially cleared mark or confirm trademark status.
- ElevenCreative output rights depend on the account plan and applicable terms. The connected usage
  response reported an active `starter` tier but did not attest to commercial-use rights for these
  generations. Commercial release remains unapproved pending owner verification.
- The 4×4 LPG line icons are transparent PNGs. They were not converted to 24×24 SVGs because a
  faithful Lucide-like line trace could not be established from the raster sheet.
- The empty-state sheet has no matching out-of-stock illustration. The cell in that position shows
  stocked LPG cylinders and is cataloged as `inventory-stock.webp`; the out-of-stock target remains
  missing.
- Supplier, customer, delivery, and marketing scenes are generated illustrations, not records of
  actual AeLPG partners, employees, certifications, endorsements, or compliant operating practices.
- Vector logos are path-only VTracer derivatives of raster generation output. They preserve the
  inspected geometry at web display sizes, but the generated type treatment may need review for
  print use.
- No public website origin is configured. Set `NEXT_PUBLIC_SITE_URL` to the real site origin before
  deployment so Open Graph metadata resolves to public absolute URLs; the local build origin is not a
  production domain.

## AELPG-003A audit follow-ups

- The authenticated account dashboard, profile settings, and security settings redirect to sign-in in the audit browser. Their source and route guards were reviewed, but their signed-in visual states still need a controlled test session before release review.
- No axe-core package or equivalent automated WCAG scanner is installed. Browser DOM checks and keyboard review found no missing labels/names/alt text or undersized controls after the fixes, but screen-reader testing and 200%/400% zoom checks remain manual work. Do not claim WCAG 2.2 AA certification from this audit.
- The workspace has no persisted prior execution log or signed download URL. Expiration of a temporary signed asset URL that may have appeared in earlier execution output could not be independently confirmed from this checkout. The manifest stores no such URL.
- Commercial-use licensing remains unverified until the owner checks the applicable ElevenCreative
  plan and terms; this is a public-launch requirement.
- The out-of-stock illustration is still missing. The matching source panel depicts a stocked shelf;
  keep `inventory-stock.webp` labeled accurately. This is a nonblocking backlog item.
- Favicon geometry and contrast at 16px and against dark browser chrome need refinement; this is a
  nonblocking backlog item.
- Signed-in visual review, screen-reader testing, and 200%/400% zoom checks remain incomplete. These
  are nonblocking for Phase 3 and must be completed before accessibility release review.
- The narrow mobile screenshot surface did not consistently preserve the emulated CSS viewport. The nine-size responsive results are based on measured DOM geometry; screenshot pixel dimensions should not be treated as viewport measurements.
