# Database Schema

## Current application schema

The application database is PostgreSQL/PostGIS. Auth credentials and provider session records are
not copied into this database. `profiles.id` equals the provider's Supabase Auth UUID, but the
provider database is separate and there is no cross-database foreign key.

### Identity and authorization

| Table              | Purpose and constraints                                                                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles`         | Provider UUID, provider email, user-supplied first/last name, optional phone/avatar, `account_status`, language, UTC timestamps. Email is unique. |
| `roles`            | Seeded role definitions with unique key and explicit `PLATFORM`, `CUSTOMER`, `SUPPLIER`, or `BRANCH` scope.                                       |
| `permissions`      | Seeded permission registry with unique keys.                                                                                                      |
| `role_permissions` | Composite primary key connecting roles and permissions.                                                                                           |
| `user_roles`       | Composite primary key connecting a profile and a global platform/customer role; role scope is a composite FK to the role definition.              |
| `user_preferences` | One row per profile; marketing email and push-notification preferences.                                                                           |

### Tenant boundary tables

| Table                   | Purpose and constraints                                                                                                                      |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `suppliers`             | Tenant identity, business contact/address fields, application review lifecycle, and `PENDING_VERIFICATION`, `ACTIVE`, or `SUSPENDED` status. |
| `supplier_members`      | One membership per `(supplier_id,user_id)`, status and invitation/revocation timestamps.                                                     |
| `supplier_member_roles` | Supplier role assignments tied by composite `(supplier_member_id,supplier_id)` FK.                                                           |
| `branches`              | Branch identity, address/contact fields, and status tied to one supplier. Composite unique `(id,supplier_id)` supports tenant-aware FKs.     |
| `branch_members`        | Branch assignment with one role and one `(branch_id,user_id)` row; composite branch/supplier FK rejects cross-tenant relationships.          |
| `compliance_records`    | Supplier-scoped compliance metadata and platform review state. Does not contain document bytes or upload URLs.                               |
| `products`              | Shared product master with SKU, brand, display name, package capacity, and active/archive state; no price or inventory.                      |
| `supplier_products`     | Supplier-scoped selection of shared catalog entries; no price or inventory values.                                                           |

### Audit

`audit_logs` stores actor, optional supplier, action, resource, request ID, outcome, sanitized JSON
metadata, and UTC timestamp. It has actor/supplier/action time indexes. The runtime role cannot
insert, update, or delete audit rows directly; audited security-definer functions append records.
The database generates audit UUIDs.

## Enumerations

- `account_status`: `ACTIVE`, `PENDING_VERIFICATION`, `SUSPENDED`, `DEACTIVATED`
- `role_scope`: `PLATFORM`, `CUSTOMER`, `SUPPLIER`, `BRANCH`
- `membership_status`: `PENDING`, `ACTIVE`, `REVOKED`, `SUSPENDED`
- `supplier_status`: `PENDING_VERIFICATION`, `ACTIVE`, `SUSPENDED`
- `branch_status`: `ACTIVE`, `SUSPENDED`

## Database access controls

- RLS is enabled on all Phase 2 identity, RBAC, tenant, membership, preference, and audit tables.
- The API connects as `aelpg_app`, a local runtime role with `NOSUPERUSER`, `NOBYPASSRLS`,
  `NOCREATEDB`, and `NOCREATEROLE`.
- The API establishes `aelpg.user_id` transaction-locally only after verifying the provider token.
- Runtime writes to account status, role assignments, memberships, and audit records use
  constrained security-definer functions; profile updates have column-level grants.
- AELPG-004 mutations use narrow security-definer functions and permission-aware RLS. Draft and
  returned supplier applications are accessible only to their assigned supplier members; platform
  review requires `supplier.verify` and API-verified AAL2.
- Compliance file storage is not configured. Do not place private supplier documents in this
  database or Git; document metadata alone does not prove regulatory compliance.
- `DIRECT_DATABASE_URL` is reserved for local migrations and the explicit administrator bootstrap
  command. It must not be used by the running API.

See the additive migration history under `packages/database/prisma/migrations/` and the tenant
access proof in `pnpm db:test:rls`.
