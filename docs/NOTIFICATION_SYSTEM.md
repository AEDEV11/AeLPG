# Notification System

## Current design

PostgreSQL stores per-user in-app notifications and a transactional email-delivery queue. Domain
triggers create notifications in the same transaction as supplier application, compliance, and
staff-invitation changes. A unique deduplication key prevents duplicate event records. Recipient
RLS and API identity scoping restrict reads and read-state updates to the recipient. Tenant IDs on a
notification are context only; they do not grant access to the linked resource.

The delivery worker claims bounded batches with `FOR UPDATE SKIP LOCKED`, a per-claim lease,
attempt counting, exponential retry scheduling, a five-attempt limit, classified failures, and
lease recovery. An accepted SMTP response is recorded as `PROVIDER_ACCEPTED`; it is not evidence of
inbox delivery. No current provider callback promotes that state to `DELIVERED`. Encrypted invitation
payloads are erased on provider acceptance or terminal failure. No token or full invitation URL is
logged.

Supported event types include supplier application submission/review/request/approval/rejection and
activation/suspension, compliance approval/rejection/expiry/revocation, and staff invitation
creation/acceptance/decline/revocation and membership revocation. Email previews avoid document
contents and internal review notes.

## API and UI

- `GET /api/v1/notifications?limit=...&cursor=...`
- `GET /api/v1/notifications/unread-count`
- `PATCH /api/v1/notifications/:notificationId/read`
- `PATCH /api/v1/notifications/read-all`

The dashboard notification center provides unread count, cursor pagination, mark-read, mark-all-read,
empty states and internal resource links. Resource access is revalidated by the destination route.
The first implementation uses polling on page load and does not require real-time infrastructure.

## Verification and limits

`pnpm db:test:notifications` and `pnpm auth:local:staff-integration` passed, including tenant and
recipient isolation, deduplication, read-state authorization, email queueing, SMTP acceptance, and
invitation retry/replay checks. The `EmailProvider` interface and local SMTP provider exist; a
production provider adapter, delivery webhook, push and SMS channels do not. Do not configure a
production relay or claim delivery before those controls are reviewed.
