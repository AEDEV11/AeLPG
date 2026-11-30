# Supplier Staff Invitations

## Scope and status

Supplier invitations are implemented for active supplier accounts and authorized branches. Creating
an invitation does not create membership. The recipient must authenticate with Supabase Auth, have a
verified matching email, have an active AeLPG profile, and explicitly accept. Invitations are
available to existing accounts and new accounts through the existing verified sign-up flow.

## Lifecycle

The server controls `PENDING`, `ACCEPTED`, `DECLINED`, `EXPIRED`, `REVOKED`, and `CANCELLED` states.
Only pending invitations may transition. Resend rotates the random bearer token and replaces its
hash, making the earlier link unusable. Expired invitations are marked expired at resolution or by
the acceptance function. Transition history is append-only and records actor, state change, request
id, and timestamp.

Tokens are generated with Node's cryptographic random generator and persisted only as SHA-256
hashes. The raw URL uses the URL fragment, is built from the configured `APP_URL`, and is never
returned by invitation listing or resolution. A short-lived AES-GCM encrypted email payload is
stored in the delivery queue; it is cleared on provider acceptance or terminal failure. Logs omit
message content, tokens, URLs, and provider diagnostics.

## Scope and authorization

Owners and supplier administrators may invite roles within their server-enforced authority. A branch
manager may invite only into a branch where their membership grants `member.manage`; branch
invitations cannot create supplier-wide memberships. Platform roles are not assignable through this
flow. Owner transfer is not an invitation operation. Supplier-wide and branch-wide duplicate active
invitations are prevented within their respective email and scope keys.

Email is trimmed and lowercased for matching. No provider-specific alias equivalence (such as dot or
plus-address removal) is applied. On acceptance, the service rechecks verified provider identity,
profile activity, invitation status/expiry, supplier and branch state, inviter authority, intended
role, and membership conflicts in the same transaction as membership creation. An existing
applicable membership blocks acceptance; the invitation does not silently replace a role. The
current implementation does not offer owner transfer or automatic role merging.

## API and UI

- `POST /api/v1/suppliers/:supplierId/invitations`
- `GET /api/v1/suppliers/:supplierId/invitations` and `GET .../:invitationId`
- `POST .../:invitationId/resend`, `/revoke`, and `/cancel`
- Branch-scoped equivalents under `/branches/:branchId/invitations`
- `POST /api/v1/invitations/resolve`, `/accept`, and `/decline`
- Staff directory and role/revocation routes are listed in `API_SPECIFICATION.md`.

Partner pages provide staff list, invitation history, invite, role, branch assignment and revoke
controls. Invitation review is at `/invitation`. Resolution returns only limited supplier, branch,
and role context and uses `no-store`, `no-referrer`, and `noindex` headers. The web flow preserves
the token through an authentication redirect and uses a fixed local route rather than an arbitrary
return URL.

## Verification and remaining work

`pnpm db:test:invitations` and `pnpm auth:local:staff-integration` passed on the local stack. They
cover token hash-only storage, role/scope checks, replay, duplicate/concurrent acceptance, inviter
authority revocation, resend invalidation, verified identity, branch membership and revocation.
Real provider email is intentionally disabled in production; local SMTP is documented in
`EMAIL_CONFIGURATION.md`.
