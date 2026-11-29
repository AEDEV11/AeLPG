# API Specification

## Conventions

- REST JSON API; business routes use `/api/v1`.
- Inputs are validated, unknown properties are rejected, and API responses do not expose internal
  database or provider errors.
- Authentication is a Supabase bearer access token. Password and recovery endpoints are provided by
  Supabase Auth directly; AeLPG does not proxy or store passwords.
- OpenAPI is available at `/api/docs` when `API_DOCS_ENABLED=true`.

## Health

| Method | Path            | Access | Behavior                                                                                        |
| ------ | --------------- | ------ | ----------------------------------------------------------------------------------------------- |
| GET    | `/health`       | Public | Minimal `{ "status": "ok" }` process response.                                                  |
| GET    | `/health/live`  | Public | Process liveness.                                                                               |
| GET    | `/health/ready` | Public | Bounded application Postgres check; returns 503 `{ "status": "unavailable" }` when unavailable. |

## Customer account routes

All routes below require a provider-verified bearer token unless stated otherwise.

| Method | Path                       | Authorization                                             | Behavior                                                                                                             |
| ------ | -------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/v1/auth/me`          | Verified token; allows unverified account status response | Returns provider identity and app profile. On first verified request, creates the default customer profile and role. |
| GET    | `/api/v1/auth/permissions` | Active, email-verified profile                            | Returns global permissions plus tenant-scoped roles/permissions for active memberships.                              |
| POST   | `/api/v1/auth/logout`      | Verified token                                            | Revokes the current provider refresh session. Returns 204.                                                           |
| GET    | `/api/v1/profile`          | Active, email-verified profile                            | Returns the caller's own profile only.                                                                               |
| PATCH  | `/api/v1/profile`          | Active, email-verified profile                            | Updates first/last name, phone, HTTPS avatar URL, and language. Email, status, and roles cannot be edited here.      |
| GET    | `/api/v1/memberships`      | Active, email-verified profile                            | Returns only the caller's supplier and branch memberships.                                                           |

## Administrative routes

All require an active, email-verified identity with AAL2. Permission and tenant scope are checked
server-side and rechecked by database functions.

| Method | Path                                                                     | Permission                                               | Behavior                                                                                              |
| ------ | ------------------------------------------------------------------------ | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| GET    | `/api/v1/admin/users?limit=&search=`                                     | `user.read`                                              | Searches up to 100 visible user records.                                                              |
| POST   | `/api/v1/admin/users/:userId/suspend`                                    | `user.manage`                                            | Suspends another account, appends audit data, and requests a provider ban.                            |
| POST   | `/api/v1/admin/users/:userId/roles`                                      | `role.assign` plus scope-specific database authorization | Assigns customer or authorized platform roles; no self-assignment or ordinary SUPER_ADMIN assignment. |
| DELETE | `/api/v1/admin/users/:userId/roles/:roleKey`                             | `role.assign` plus scope-specific database authorization | Removes an allowed role; SUPER_ADMIN changes remain CLI-only.                                         |
| POST   | `/api/v1/admin/suppliers/:supplierId/members/:userId`                    | `member.manage` in that supplier                         | Assigns a supplier-scoped role.                                                                       |
| DELETE | `/api/v1/admin/suppliers/:supplierId/members/:userId`                    | `member.manage` in that supplier                         | Revokes a supplier membership.                                                                        |
| POST   | `/api/v1/admin/suppliers/:supplierId/branches/:branchId/members/:userId` | `member.manage` in that supplier/branch                  | Assigns a branch-scoped role.                                                                         |
| DELETE | `/api/v1/admin/suppliers/:supplierId/branches/:branchId/members/:userId` | `member.manage` in that supplier/branch                  | Revokes a branch membership.                                                                          |

No public API creates suppliers or branches in Phase 2. Supplier onboarding and branch management
remain AELPG-004 work.

## Supplier, compliance, branch, and catalog routes (AELPG-004)

These routes require a provider-verified token and active, email-verified account. Tenant mutations
use identity-scoped database functions and RLS. Platform review and shared catalog mutations require
verified administrator MFA. Compliance entries in this initial slice hold metadata only; private
file storage and document upload are not enabled.

| Method    | Path                                                                      | Authorization                                              | Behavior                                                                                   |
| --------- | ------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| GET/POST  | `/api/v1/suppliers/applications`                                          | Active account; creation is bounded by a database function | List the caller's supplier memberships or create a draft application and owner membership. |
| GET/PATCH | `/api/v1/suppliers/:supplierId/application`                               | `supplier.read` / `supplier.manage` in supplier            | Read or edit a draft/returned application.                                                 |
| POST      | `/api/v1/suppliers/:supplierId/application/submit`                        | `supplier.manage` in supplier                              | Submit a complete application for platform review.                                         |
| GET/POST  | `/api/v1/suppliers/:supplierId/branches`                                  | `branch.read` / `branch.manage` in supplier                | List or create a supplier branch with its address and contact details.                     |
| GET       | `/api/v1/suppliers/:supplierId/branches/:branchId`                        | `branch.read` in supplier or that branch                   | Read a branch visible to the authorized supplier or branch member.                         |
| PATCH     | `/api/v1/suppliers/:supplierId/branches/:branchId`                        | `branch.manage` in supplier or that branch                 | Update branch profile or suspend/reactivate it.                                            |
| GET/POST  | `/api/v1/suppliers/:supplierId/compliance-records`                        | `supplier.read` / `supplier.manage` in supplier            | Read or submit compliance record metadata; no document file is accepted.                   |
| PATCH     | `/api/v1/suppliers/:supplierId/compliance-records/:recordId`              | `supplier.manage` in supplier                              | Correct a pending or returned metadata record.                                             |
| GET       | `/api/v1/suppliers/:supplierId/catalog`                                   | `supplier.read` in supplier                                | List the supplier's selected shared catalog items.                                         |
| PATCH     | `/api/v1/suppliers/:supplierId/catalog/:productId`                        | `catalog.manage` in supplier                               | Add or deactivate a shared product in the supplier catalog.                                |
| GET       | `/api/v1/catalog/products`                                                | Active account                                             | List active shared catalog entries.                                                        |
| GET       | `/api/v1/admin/suppliers/applications`                                    | `supplier.read` and verified MFA                           | List the platform review queue.                                                            |
| GET       | `/api/v1/admin/suppliers/:supplierId/application`                         | `supplier.read` and verified MFA                           | Read supplier application details in the platform review interface.                        |
| GET       | `/api/v1/admin/suppliers/:supplierId/compliance-records`                  | `supplier.read` and verified MFA                           | Read compliance record metadata in the platform review interface.                          |
| POST      | `/api/v1/admin/suppliers/:supplierId/review`                              | `supplier.verify` and verified MFA                         | Approve, return for changes, or reject a submitted application with a reason.              |
| POST      | `/api/v1/admin/suppliers/:supplierId/compliance-records/:recordId/review` | `supplier.verify` and verified MFA                         | Record a compliance metadata review decision and reason.                                   |
| GET       | `/api/v1/admin/catalog/products`                                          | `catalog.manage` and verified MFA                          | List active products in the platform catalog administration interface.                     |
| POST      | `/api/v1/admin/catalog/products`                                          | `catalog.manage` and verified MFA                          | Create a shared product master record.                                                     |

No route in this slice enables orders, prices, inventory, payments, delivery, or live LPG sales.

## Provider-managed flows

- Registration: Supabase `signUp`, with first/last name metadata and a verification callback.
- Login: Supabase `signInWithPassword`.
- Password recovery: Supabase `resetPasswordForEmail`, callback code exchange, and `updateUser`.
- Session refresh: `@supabase/ssr` cookie refresh through the Next.js proxy.
- TOTP: Supabase MFA enroll/challenge/verify; AAL2 is required for sensitive administration.

See [AUTHENTICATION.md](./AUTHENTICATION.md) for lifecycle and provider details.
