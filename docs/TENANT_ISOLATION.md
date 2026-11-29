# Tenant Isolation

## Tenant model

- Platform roles have no supplier tenant ID.
- Supplier roles are assigned through a `supplier_members` row and supplier-scoped role rows.
- Branch roles are assigned to one `branch_members` row and one branch only.
- Customers can read and update only their own profile and preferences.
- The server resolves tenant access from persisted memberships and permissions. It does not trust a
  client-provided tenant ID by itself.

## Database enforcement

All Phase 2 profile, RBAC, preference, supplier, branch, membership, and audit tables have RLS
enabled. The API uses the non-superuser `aelpg_app` role, which has no `BYPASSRLS` privilege. A
verified API request sets `aelpg.user_id` with transaction-local `set_config(..., true)` inside the
same Prisma transaction as the query.

RLS policy helpers check active account status and global, supplier, or branch role grants. Scoped
management and role changes go through security-definer functions that repeat authorization checks.
Direct runtime writes to role rows, memberships, account status, and audit rows are denied.

Composite constraints enforce tenant consistency:

- `supplier_members` has one `(supplier_id,user_id)` pair.
- `supplier_member_roles` references `(supplier_member_id,supplier_id)`.
- `branches` exposes `(id,supplier_id)` as a composite unique key.
- `branch_members` references `(branch_id,supplier_id)`.

AELPG-004 supplier application drafts and returned applications remain tied to their supplier
membership. The database permits only the scoped onboarding permissions needed while a supplier is
pending verification; approval decisions require the platform `supplier.verify` permission and the
API's provider-verified AAL2 check. Compliance metadata and supplier catalog selections use the same
tenant context and permission helper. No file object is stored or exposed by this initial slice.

## Revocation behavior

RLS permission functions evaluate active profile, supplier, branch, and membership state during each
query. Revoking/suspending a membership, supplier, or branch removes its sensitive access immediately
for the next API/database transaction. Suspending a profile blocks protected API requests and
provider refresh through a provider ban request.

## Verification

`pnpm db:test:rls` connects to the real local database using `DATABASE_URL` as `aelpg_app`, then
checks supplier A/B row isolation, branch-only visibility, own-profile visibility, revoked membership,
direct write denial, self-role escalation denial, cross-branch assignment denial, duplicate
membership constraints, cross-tenant branch foreign keys, and role `BYPASSRLS`/superuser flags.

The local provider integration additionally exercises API guards and suspension using Supabase Auth.
See `docs/TEST_RESULTS.md` for exact current outcomes.

## Security limitation

The API process is trusted to set the transaction-local user ID only after provider verification. A
compromised API host can set another UUID. This RLS design prevents accidental tenant-filter omissions
and provides defense in depth; it is not a cryptographic boundary against application-host
compromise. No browser, user, or public client receives the database connection string.
