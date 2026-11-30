# Architecture Decision Records

## ADR-001: Start with a modular monolith

- Status: Accepted
- Decision: Build a modular NestJS API before considering service extraction.
- Reason: The pilot needs coherent transactions across supplier, inventory, order, and delivery
  flows. A monolith limits operational and deployment complexity.
- Revisit when: measured scale or team ownership requires independent deployment.

## ADR-002: Use a pnpm/Turborepo TypeScript monorepo

- Status: Accepted
- Decision: Keep active apps and shared packages in one workspace with a lockfile and task graph.
- Reason: API and web foundations share types and validation.
- Revisit when: build time, ownership, or release isolation shows a material need.

## ADR-003: Use PostgreSQL/PostGIS with Prisma migrations

- Status: Accepted for the foundation
- Decision: Configure a local PostGIS database and version-controlled Prisma migrations.
- Reason: Relational integrity and geographic queries are expected MVP needs.
- Limitation: No business tables, data-access module, or production database is implemented yet.

## ADR-004: Initialize only active-phase applications

- Status: Accepted
- Decision: Create customer web and API foundations; document future apps without empty shells.
- Reason: The project brief says to initialize only applications needed in the active phase.
- Revisit when: partner, delivery, or administration development begins.

## ADR-005: Keep Supabase Auth separate from the application database

- Status: Accepted for Phase 2
- Decision: Supabase Auth owns credentials, email confirmation, provider sessions, token signing,
  password recovery, and TOTP factors. PostgreSQL/PostGIS remains canonical for AeLPG profiles,
  roles, permissions, memberships, account status, tenant data, and audit events.
- Identity key: The Supabase UUID is the `profiles.id` value. There is no cross-database foreign key.
  A verified authenticated API request provisions or synchronizes the profile. Provider deletion
  reconciliation remains open.
- Reason: This preserves the existing application database and uses the specified authentication
  provider without creating two competing application data stores.
- Local setup: Supabase runs on ports 54420–54429 and a separate loopback Docker network to avoid
  the existing PostGIS database and unrelated local Supabase stack.
- Revisit when: production provider setup, account deletion lifecycle, or provider event handling is
  designed.

## ADR-006: Use provider-verified API identity with RLS transactions

- Status: Accepted for Phase 2
- Decision: Nest verifies each bearer token with Supabase `getClaims()` and fetches the current user
  with `getUser()`. It then opens a bounded PostgreSQL transaction and sets a transaction-local
  `aelpg.user_id` used by RLS policies and tenant authorization functions. The API connects as
  `aelpg_app`, which is neither superuser nor `BYPASSRLS`.
- Reason: Prisma's normal server connection does not carry a per-customer database identity; the
  transaction-local context prevents accidental cross-tenant queries while retaining a least-
  privilege server role.
- Limitation: The API process can set the context, so this protects against query mistakes, not a
  compromised application host. No client connects directly as `aelpg_app`.
- Revisit when: a stronger cryptographic database identity channel or per-tenant database role
  model is warranted.

## ADR-007: Require verified TOTP and an explicit CLI for SUPER_ADMIN

- Status: Accepted for Phase 2
- Decision: Public signup only creates customer identities. The first platform super administrator
  is assigned by a CLI after provider email confirmation and verified TOTP. The CLI requires an
  explicit `--confirm`, is idempotent, uses a direct database URL only for that command, and records
  an audit event. Production invocation additionally requires `--production-confirm`.
- Reason: There is no public administrator registration or default privileged password/account.
- Revisit when: a controlled production operator runbook is approved.

## ADR-008: Keep supplier onboarding and catalog mutations behind scoped database functions

- Status: Accepted for AELPG-004 implementation.
- Decision: Store supplier application state, compliance metadata, branch details, shared product
  masters, and supplier product selections in the application database. Route writes through narrow
  `SECURITY DEFINER` functions that use the transaction-local verified identity and append audit
  records. Apply RLS to tenant-scoped reads and require API-verified AAL2 for platform review.
- Reason: The existing `aelpg_app` role is intentionally least-privilege; supplier onboarding must
  not gain direct membership, tenant, or audit write access. Workflow decisions belong to the API and
  database, not dashboard visibility.
- Boundary: Compliance review and eligibility are internal workflow controls, not legal or
  regulatory certification. Catalog prices are partner-entered administrative values and do not
  enable customer checkout or sales.
- Revisit when: production operations or later ordering requirements are designed. Staff invitations
  and notification delivery have since been implemented under ADR-010.

## ADR-009: Store supplier evidence in private Supabase Storage

- Status: Accepted for local Phase 3 implementation; production lifecycle remains open.
- Decision: Keep uploaded compliance bytes in a private Supabase Storage bucket. Store only
  supplier/record-linked metadata, SHA-256, size, MIME type, review state, and an opaque object key
  in the separate application database. The API authorizes ownership and streams bytes with private
  no-store headers; it does not expose public or signed object URLs.
- Validation: The local bucket is private, accepts PDF/JPEG/PNG up to 4 MiB, and the API signature-
  sniffs bytes, requires declared MIME equality, records metadata through an audited DB function,
  and removes uploaded bytes if metadata registration fails.
- Boundary: Production bucket policies, retention, backups, monitoring, incident response, and
  credentials are not configured. Evidence review does not establish legal compliance.
- Revisit when: production storage and document-retention operations are approved.

## ADR-010: Keep invitations and notification delivery transactional

- Status: Accepted for local Phase 3 implementation; production providers remain open.
- Decision: Store supplier/branch invitations, append-only invitation events, recipient notifications,
  and email delivery attempts in PostgreSQL. Create notifications/outbox rows in the domain
  transaction, claim deliveries with bounded worker leases, and retry only classified transient
  provider failures. Persist only token hashes in invitation rows; keep the raw link in a temporary
  authenticated-encryption payload that is erased after terminal delivery handling.
- Reason: Membership activation, invitation state and the recipient's audit/notification evidence
  must not diverge under process interruption. Queue leases and deduplication allow safe worker
  recovery without Redis.
- Boundary: Local SMTP is development-only and records provider acceptance, not inbox delivery.
  Production email is disabled. There is no delivery webhook, push or SMS provider. Invite acceptance
  is explicit, verified-email-bound, atomic and rechecks inviter authority. Owner transfer remains a
  separate controlled workflow.
- Revisit when: a production email provider and delivery webhook, distributed abuse control, or
  push/SMS channel is approved.

## ADR-011: Scan persisted compliance bytes in an isolated local ClamAV service

- Status: Accepted for local Phase 3 verification; production scanner operations remain open.
- Decision: Keep supplier files private and quarantined, persist metadata before scanning, read the
  stored object back, and bind the scan outcome to its checksum and document version. Use a reviewed,
  digest-pinned official ClamAV container for local development with loopback-only access, resource
  limits, persistent signature data and fail-closed API behavior. Keep a read-only storage/database
  reconciliation command; do not automatically purge historical documents.
- Reason: A format signature is not malware detection. Review, download and eligibility need evidence
  that the exact private object version passed a real scanner before a human review step.
- Boundary: Local ClamAV and synthetic test evidence do not establish authenticity or legal
  compliance. Production scanner hosting, monitoring, update policy, retention, incident response,
  and Storage backup/restore remain separately reviewed release requirements.
- Revisit when: a production scanning service, deployment environment, retention policy or approved
  alternative scanner is selected.
