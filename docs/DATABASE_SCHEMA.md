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

| Table                          | Purpose and constraints                                                                                                                      |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `suppliers`                    | Tenant identity, business contact/address fields, application review lifecycle, and `PENDING_VERIFICATION`, `ACTIVE`, or `SUSPENDED` status. |
| `supplier_members`             | One membership per `(supplier_id,user_id)`, status and invitation/revocation timestamps.                                                     |
| `supplier_member_roles`        | Supplier role assignments tied by composite `(supplier_member_id,supplier_id)` FK.                                                           |
| `branches`                     | Branch identity, address/contact fields, and status tied to one supplier. Composite unique `(id,supplier_id)` supports tenant-aware FKs.     |
| `branch_members`               | Branch assignment with one role and one `(branch_id,user_id)` row; composite branch/supplier FK rejects cross-tenant relationships.          |
| `compliance_records`           | Supplier-scoped evidence metadata, issue/expiry dates, and platform review state. Does not contain file bytes or object URLs.                |
| `compliance_documents`         | Supplier/record-scoped MIME type, size, SHA-256, private object key, review state, and reviewer; object key is API-only.                     |
| `compliance_requirements`      | Platform-configured unique evidence code, display name, required/active flags, and creator.                                                  |
| `products`                     | Shared product master with SKU, brand, display name, package capacity, and active/archive state; no price or inventory.                      |
| `supplier_products`            | Supplier-scoped selection of shared catalog entries; no price or inventory values.                                                           |
| `branch_operating_hours`       | One row per branch/day, with explicit closed or valid open/close times; composite branch/supplier FK.                                        |
| `branch_schedule_overrides`    | One row per branch/date with schedule/closed state and a required reason.                                                                    |
| `branch_service_areas`         | Named branch delivery coverage as `geography(MultiPolygon,4326)` with GiST index and validated PH bounds.                                    |
| `branch_products`              | Branch-scoped active listing, PHP unit price, exchange requirement/discount/notes, composite branch/supplier FK.                             |
| `branch_product_price_history` | Append-only PHP price transitions; composite FK to its listing and `ON DELETE RESTRICT`.                                                     |

### Staff invitations and notifications

| Table                        | Purpose and constraints                                                                                                                                                                                                                   |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `supplier_invitations`       | Supplier/optional branch scope, normalized invited email, role scope, inviter, token hash, expiry and server-controlled state; composite branch/supplier and role/scope foreign keys; active-scope uniqueness; raw token is never stored. |
| `supplier_invitation_events` | Append-only state transitions with actor, request ID and timestamp, tenant-aware FK to invitation.                                                                                                                                        |
| `notifications`              | Per-recipient event, minimal message/resource context, optional supplier/branch IDs, read timestamp and unique deduplication key. RLS limits access to recipient identity.                                                                |
| `notification_deliveries`    | Transactional outbox queue with recipient, template, state, retry timestamps/count, failure class and optional short-lived AES-GCM encrypted payload; restricted to worker functions.                                                     |

Invitation lifecycle values are `PENDING`, `ACCEPTED`, `DECLINED`, `EXPIRED`, `REVOKED`, and
`CANCELLED`. Delivery status values are `PENDING`, `PROCESSING`, `PROVIDER_ACCEPTED`, `DELIVERED`,
and `FAILED`; local SMTP records provider acceptance only, not final delivery.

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
- `supplier_invitation_status`: `PENDING`, `ACCEPTED`, `DECLINED`, `EXPIRED`, `REVOKED`, `CANCELLED`
- `compliance_scan_status`: `PENDING_SCAN`, `CLEAN`, `INFECTED`, `FAILED`
- `notification_delivery_status`: `PENDING`, `PROCESSING`, `PROVIDER_ACCEPTED`, `DELIVERED`, `FAILED`

## Database access controls

- RLS is enabled on Phase 2 identity/RBAC/tenant tables and all Phase 3 supplier, compliance,
  document-metadata, branch-operations, service-area, catalog, price-history, invitation, event,
  notification and delivery tables.
- The API connects as `aelpg_app`, a local runtime role with `NOSUPERUSER`, `NOBYPASSRLS`,
  `NOCREATEDB`, and `NOCREATEROLE`.
- The API establishes `aelpg.user_id` transaction-locally only after verifying the provider token.
- Runtime writes to account status, role assignments, memberships, and audit records use
  constrained security-definer functions; profile updates have column-level grants.
- Phase 3 business tables grant the runtime role reads only. Mutations use narrow security-definer
  functions with explicit permission, identity, tenant, input, and audit checks; PUBLIC execution is
  revoked and the safe search path is pinned. Price-history rows reject UPDATE/DELETE.
- Draft and
  returned supplier applications are accessible only to their assigned supplier members; platform
  review requires `supplier.verify` and API-verified AAL2.
- Compliance file bytes are held in the private local Supabase Storage bucket, not Postgres or Git.
  The API derives opaque paths and serves bytes only after checking the verified account and
  supplier/record/document relationship. The local bucket is private, size-limited, and restricted
  to PDF/JPEG/PNG; production storage lifecycle and review are not configured.
- Software eligibility requires an active/approved supplier plus every active required evidence
  record to be verified, unexpired, and backed by a verified private document. This is not proof of
  legal or regulatory compliance.
- Invitation transitions, membership creation, notifications and invitation event history use
  transactional database functions. Only token hashes are persisted on invitations. Delivery
  functions use bounded worker leases and retry state; temporary invitation email payloads are
  encrypted and cleared after provider acceptance or terminal failure.
- `DIRECT_DATABASE_URL` is reserved for local migrations and the explicit administrator bootstrap
  command. It must not be used by the running API.

See the additive migration history under `packages/database/prisma/migrations/` and the tenant
access proof in `pnpm db:test:rls`.
