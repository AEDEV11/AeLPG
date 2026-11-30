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

Supplier and branch creation are covered by the AELPG-004 routes below; no public route can create
platform roles or bypass review and tenant authorization.

## Supplier, compliance, branch, and catalog routes (AELPG-004)

These routes require a provider-verified token and active account. Tenant mutations use
identity-scoped database functions and RLS. Platform review, requirement configuration, and shared
catalog mutations require verified administrator MFA. Compliance files use a private Storage bucket
and opaque metadata records; the API serves authorized bytes and does not expose public or signed
object URLs. Eligibility requires a verified, unexpired record and at least one verified private
document for each active required evidence code. It is a software check, not a legal determination.

| Method    | Path                                                                                             | Authorization                                              | Behavior                                                                                                                                |
| --------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| GET/POST  | `/api/v1/suppliers/applications`                                                                 | Active account; creation is bounded by a database function | List the caller's supplier memberships or create a draft application and owner membership.                                              |
| GET/PATCH | `/api/v1/suppliers/:supplierId/application`                                                      | `supplier.read` / `supplier.manage` in supplier            | Read or edit a draft/returned application.                                                                                              |
| POST      | `/api/v1/suppliers/:supplierId/application/submit`                                               | `supplier.manage` in supplier                              | Submit a complete application for platform review.                                                                                      |
| GET/POST  | `/api/v1/suppliers/:supplierId/branches`                                                         | `branch.read` / `branch.manage` in supplier                | List or create a supplier branch with its address and contact details.                                                                  |
| GET       | `/api/v1/suppliers/:supplierId/branches/:branchId`                                               | `branch.read` in supplier or that branch                   | Read a branch visible to the authorized supplier or branch member.                                                                      |
| PATCH     | `/api/v1/suppliers/:supplierId/branches/:branchId`                                               | `branch.manage` in supplier or that branch                 | Update branch profile or suspend/reactivate it.                                                                                         |
| GET/POST  | `/api/v1/suppliers/:supplierId/compliance-records`                                               | `supplier.read` / `supplier.manage` in supplier            | Read or submit compliance record metadata; no document file is accepted.                                                                |
| PATCH     | `/api/v1/suppliers/:supplierId/compliance-records/:recordId`                                     | `supplier.manage` in supplier                              | Correct a pending or returned metadata record.                                                                                          |
| GET       | `/api/v1/suppliers/:supplierId/catalog`                                                          | `supplier.read` in supplier                                | List the supplier's selected shared catalog items.                                                                                      |
| PATCH     | `/api/v1/suppliers/:supplierId/catalog/:productId`                                               | `catalog.manage` in supplier                               | Add or deactivate a shared product in the supplier catalog.                                                                             |
| GET       | `/api/v1/catalog/products`                                                                       | Active account                                             | List active shared catalog entries.                                                                                                     |
| GET       | `/api/v1/suppliers/:supplierId/branch-operations`                                                | `branch.read` in supplier                                  | Read branch schedules, overrides, service areas, and branch listings; pricing appears only when the caller also has catalog permission. |
| GET/PUT   | `/api/v1/suppliers/:supplierId/branches/:branchId/hours`                                         | `branch.read` / `branch.manage` in branch or supplier      | Read or replace the validated seven-day operating schedule.                                                                             |
| GET/POST  | `/api/v1/suppliers/:supplierId/branches/:branchId/schedule-overrides`                            | `branch.read` / `branch.manage` in branch or supplier      | Read future exceptions or add a date-specific schedule and reason.                                                                      |
| GET/PUT   | `/api/v1/suppliers/:supplierId/branches/:branchId/service-areas`                                 | `branch.read` / `branch.manage` in branch or supplier      | Read or validate and save a GeoJSON Polygon/MultiPolygon as PostGIS geography.                                                          |
| GET       | `/api/v1/suppliers/:supplierId/branches/:branchId/catalog`                                       | `catalog.manage` in branch or supplier                     | Read branch-specific product listings, prices, and exchange policy.                                                                     |
| PATCH     | `/api/v1/suppliers/:supplierId/branches/:branchId/catalog/:productId`                            | `catalog.manage` in branch or supplier                     | Activate/deactivate a branch listing and set price/exchange terms; price changes append history.                                        |
| GET       | `/api/v1/suppliers/:supplierId/branches/:branchId/catalog/:productId/price-history`              | `catalog.manage` in branch or supplier                     | Read append-only PHP price history for a branch listing.                                                                                |
| GET       | `/api/v1/suppliers/:supplierId/compliance-requirements`                                          | `supplier.read` in supplier                                | List active platform-configured evidence requirement codes.                                                                             |
| GET       | `/api/v1/suppliers/:supplierId/eligibility`                                                      | `supplier.read` in supplier                                | Return software eligibility and missing/expired required evidence.                                                                      |
| GET       | `/api/v1/suppliers/:supplierId/compliance-documents`                                             | `supplier.read` in supplier                                | List supplier document metadata without storage keys.                                                                                   |
| GET/POST  | `/api/v1/suppliers/:supplierId/compliance-records/:recordId/documents`                           | `supplier.read` / `supplier.manage` in supplier            | List metadata or upload a supported PDF/JPEG/PNG file (4 MiB maximum) to private Storage.                                               |
| GET       | `/api/v1/suppliers/:supplierId/compliance-records/:recordId/documents/:documentId/content`       | `supplier.read` in supplier                                | Stream authorized private bytes with no-store and nosniff headers.                                                                      |
| GET       | `/api/v1/admin/suppliers/applications`                                                           | `supplier.read` and verified MFA                           | List the platform review queue.                                                                                                         |
| GET       | `/api/v1/admin/suppliers/:supplierId/application`                                                | `supplier.read` and verified MFA                           | Read supplier application details in the platform review interface.                                                                     |
| GET       | `/api/v1/admin/suppliers/:supplierId/compliance-records`                                         | `supplier.read` and verified MFA                           | Read compliance record metadata in the platform review interface.                                                                       |
| GET       | `/api/v1/admin/compliance-requirements`                                                          | `supplier.verify` and verified MFA                         | List active and inactive configurable evidence requirements.                                                                            |
| POST      | `/api/v1/admin/compliance-requirements`                                                          | `supplier.verify` and verified MFA                         | Create a configurable evidence requirement.                                                                                             |
| PATCH     | `/api/v1/admin/compliance-requirements/:requirementId`                                           | `supplier.verify` and verified MFA                         | Update requirement name, description, required state, or active state.                                                                  |
| GET       | `/api/v1/admin/suppliers/:supplierId/eligibility`                                                | `supplier.read` and verified MFA                           | Read the same non-legal software evidence/expiry check in the Admin dashboard.                                                          |
| GET       | `/api/v1/admin/suppliers/:supplierId/compliance-documents`                                       | `supplier.read` and verified MFA                           | Read authorized document metadata for supplier review.                                                                                  |
| GET       | `/api/v1/admin/suppliers/:supplierId/compliance-records/:recordId/documents/:documentId/content` | `supplier.read` and verified MFA                           | Stream authorized private document bytes for review.                                                                                    |
| POST      | `/api/v1/admin/suppliers/:supplierId/compliance-records/:recordId/documents/:documentId/review`  | `supplier.verify` and verified MFA                         | Verify, return, or reject an uploaded document with a review note.                                                                      |
| POST      | `/api/v1/admin/suppliers/:supplierId/review`                                                     | `supplier.verify` and verified MFA                         | Approve, return for changes, or reject a submitted application with a reason.                                                           |
| POST      | `/api/v1/admin/suppliers/:supplierId/compliance-records/:recordId/review`                        | `supplier.verify` and verified MFA                         | Record a compliance metadata review decision and reason.                                                                                |
| GET       | `/api/v1/admin/catalog/products`                                                                 | `catalog.manage` and verified MFA                          | List active products in the platform catalog administration interface.                                                                  |
| POST      | `/api/v1/admin/catalog/products`                                                                 | `catalog.manage` and verified MFA                          | Create a shared product master record.                                                                                                  |

## Staff, invitation, and notification routes (AELPG-004)

All authenticated routes require a verified token and active application account. Database
functions recheck supplier/branch permissions. Invitation resolution intentionally exposes only
limited context. Invitation response routes return `Cache-Control: no-store`, `Referrer-Policy:
no-referrer`, and `X-Robots-Tag: noindex, nofollow`. API responses never include token hashes or raw
tokens. Notification resources remain subject to authorization at destination routes.

| Method   | Path                                                                                                | Authorization                          | Behavior                                                                                                          |
| -------- | --------------------------------------------------------------------------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| GET      | `/api/v1/suppliers/:supplierId/staff`                                                               | `member.read` in supplier              | List authorized supplier memberships and branch assignments.                                                      |
| GET      | `/api/v1/suppliers/:supplierId/invitations`                                                         | `member.read` in supplier              | List invitation history without token material.                                                                   |
| GET      | `/api/v1/suppliers/:supplierId/invitations/:invitationId`                                           | `member.read` in supplier              | Read invitation and transition history.                                                                           |
| POST     | `/api/v1/suppliers/:supplierId/invitations`                                                         | `member.invite` in supplier            | Create supplier-scope invitation; new membership is not created until acceptance.                                 |
| POST     | `/api/v1/suppliers/:supplierId/invitations/:invitationId/resend`                                    | `member.manage` in supplier            | Rotate token and enqueue replacement email.                                                                       |
| POST     | `/api/v1/suppliers/:supplierId/invitations/:invitationId/revoke` or `/cancel`                       | `member.manage` in supplier            | End a pending invitation.                                                                                         |
| PATCH    | `/api/v1/suppliers/:supplierId/staff/:userId/role`                                                  | `member.manage` in supplier            | Change an allowed supplier role under authority/owner protections.                                                |
| DELETE   | `/api/v1/suppliers/:supplierId/staff/:userId`                                                       | `member.manage` in supplier            | Revoke supplier membership.                                                                                       |
| GET/POST | `/api/v1/suppliers/:supplierId/branches/:branchId/invitations`                                      | Branch `member.read` / `member.manage` | List history or create a branch-only invitation within branch authority.                                          |
| POST     | `/api/v1/suppliers/:supplierId/branches/:branchId/invitations/:invitationId/{resend,revoke,cancel}` | Branch `member.manage`                 | Rotate or end a branch invitation after verifying its scope.                                                      |
| GET      | `/api/v1/suppliers/:supplierId/branches/:branchId/staff`                                            | Branch `member.read`                   | List only authorized branch members.                                                                              |
| DELETE   | `/api/v1/suppliers/:supplierId/branches/:branchId/staff/:userId`                                    | Branch `member.manage`                 | Revoke the branch membership.                                                                                     |
| POST     | `/api/v1/invitations/resolve`                                                                       | Public; token required                 | Resolve a token to limited invitation context; no membership is created.                                          |
| POST     | `/api/v1/invitations/accept` or `/decline`                                                          | Verified identity; active account      | Explicit recipient decision; acceptance validates verified matching email and creates membership transactionally. |
| GET      | `/api/v1/notifications?limit=&cursor=`                                                              | Own authenticated identity             | Cursor-paginated notification list.                                                                               |
| GET      | `/api/v1/notifications/unread-count`                                                                | Own authenticated identity             | Read only the recipient's unread count.                                                                           |
| PATCH    | `/api/v1/notifications/:notificationId/read` or `/read-all`                                         | Own authenticated identity             | Mark only the caller's notifications read.                                                                        |

Creation/resend rate controls are process-local and require a shared or edge limit before multi-instance
production deployment. Exact DTO contracts are published through the enabled OpenAPI document.

No route in this slice enables orders, prices, inventory, payments, delivery, or live LPG sales.

## Provider-managed flows

- Registration: Supabase `signUp`, with first/last name metadata and a verification callback.
- Login: Supabase `signInWithPassword`.
- Password recovery: Supabase `resetPasswordForEmail`, callback code exchange, and `updateUser`.
- Session refresh: `@supabase/ssr` cookie refresh through the Next.js proxy.
- TOTP: Supabase MFA enroll/challenge/verify; AAL2 is required for sensitive administration.

See [AUTHENTICATION.md](./AUTHENTICATION.md) for lifecycle and provider details.
