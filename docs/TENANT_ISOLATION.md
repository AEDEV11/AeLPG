# Tenant Isolation

## Tenant model

- Platform roles have no supplier tenant ID.
- Supplier roles are assigned through a `supplier_members` row and supplier-scoped role rows.
- Branch roles are assigned to one `branch_members` row and one branch only.
- Customers can read and update only their own profile and preferences.
- The server resolves tenant access from persisted memberships and permissions. It does not trust a
  client-provided tenant ID by itself.

## Database enforcement

All Phase 2 profile, RBAC, preference, supplier, branch, membership, and audit tables and all Phase
3 compliance, document metadata, branch-operations, service-area, catalog, price-history,
invitation, invitation-event, notification and delivery tables
have RLS enabled. The API uses the non-superuser `aelpg_app` role without `BYPASSRLS`. A verified
API request sets `aelpg.user_id` with transaction-local `set_config(..., true)` inside the same
transaction as the query.

RLS policy helpers check active account status and global, supplier, or branch role grants. Scoped
management and role changes go through security-definer functions that repeat authorization checks.
Direct runtime writes to role rows, memberships, account status, and audit rows are denied.
Invitation and membership operations use narrow functions that check inviter authority, intended role
scope, supplier/branch state, verified recipient email, membership conflicts, and invitation state in
the same transaction that creates membership. Invitation history is append-only. Notifications are
readable/updateable only by the recipient; tenant identifiers in notification rows do not grant
membership or resource access. Delivery queue access is limited to worker functions.

Composite constraints enforce tenant consistency:

- `supplier_members` has one `(supplier_id,user_id)` pair.
- `supplier_member_roles` references `(supplier_member_id,supplier_id)`.
- `branches` exposes `(id,supplier_id)` as a composite unique key.
- `branch_members` references `(branch_id,supplier_id)`.

AELPG-004 supplier application drafts and returned applications remain tied to their supplier
membership. The database permits only scoped onboarding permissions while a supplier is pending
verification; approval decisions require the platform `supplier.verify` permission and API-verified
AAL2. Phase 3 tables are read-only to `aelpg_app`; writes use narrow functions that repeat identity,
permission, tenant, input, and audit checks. Branch schedules, service areas, listings, and prices
carry supplier/branch constraints. Price history rejects direct writes, updates, and deletes.

Compliance bytes live in the private local Supabase Storage bucket and are quarantined until an
antivirus scanner returns `CLEAN`. The application database stores metadata, checksum, type, size,
scan result and an opaque object key. The scan result is bound to the checksum and length of bytes
read back from private storage. The key is omitted from API responses. The API verifies the caller
and tenant relationship before streaming private bytes; public and signed object URLs are not used.
The local bucket permits PDF/JPEG/PNG up to 4 MiB. Local ClamAV 1.5.5 tests and a real local Auth/
Storage integration passed. Production scanner, retention, backups and key rotation remain open.
Eligibility requires a verified, unexpired record with a verified private document and clean scan;
this is a software workflow rule, not legal compliance.

## Revocation behavior

RLS permission functions evaluate active profile, supplier, branch, and membership state during each
query. Revoking/suspending a membership, supplier, or branch removes its sensitive access immediately
for the next API/database transaction. Suspending a profile blocks protected API requests and
provider refresh through a provider ban request.

## Verification

`pnpm db:test:rls` connects to the real local database using `DATABASE_URL` as `aelpg_app`, then
checks supplier and branch isolation, application transitions/review authorization, document and
compliance isolation, schedule/service-area/listing writes, direct-table restrictions, immutable
price history, function ACLs, audit integrity, revoked/suspended access, concurrent approval
serialization, AAL2 guard dependency, and pooled identity reset.

The local provider integration additionally exercises API guards and suspension using Supabase Auth.
See `docs/TEST_RESULTS.md` for exact current outcomes.

## Security limitation

The API process is trusted to set the transaction-local user ID only after provider verification. A
compromised API host can set another UUID. This RLS design prevents accidental tenant-filter omissions
and provides defense in depth; it is not a cryptographic boundary against application-host
compromise. No browser, user, or public client receives the database connection string.
