# Threat Model

## Scope and status

This is an implementation-focused threat model for the Phase 2 identity/tenant foundation and the
locally verified Phase 3 supplier, compliance, branch, catalog, invitation, and notification workflows. It does not establish
production safety or legal/regulatory compliance. The marketplace still has no ordering, payment,
inventory reservation, or delivery dispatch workflow.

## Assets

- Supabase user credentials, email verification state, refresh sessions, and TOTP factors
- AeLPG profiles, roles, permissions, supplier/branch memberships, and account status
- Tenant-owned supplier and branch records
- Private supplier compliance files and their metadata, review state, checksums, and expiry
- Branch schedules, date overrides, PostGIS service areas, branch catalogs, and price history
- Audit events, local provider keys, database credentials, and service availability
- Single-use invitation tokens and short-lived encrypted email payloads
- Recipient-scoped notification and retry state

## Trust boundaries

1. Browser to Supabase Auth: public publishable key and provider-managed auth flows.
2. Browser to AeLPG API: bearer token; no cookie-based API authorization.
3. API to Supabase Auth: server-only secret key, provider-verified claims and current user lookup.
4. API to application Postgres: least-privilege role with RLS and transaction-local identity.
5. Supabase Auth database to application database: separate stores; UUID linkage is application
   managed and has no cross-database foreign key.
6. Nest API to private Supabase Storage: a server-only credential accesses a private bucket after
   the API verifies provider identity and supplier/document ownership. Browsers receive no storage
   credential or public/signed object URL.

## Main threats and current controls

| Threat                                         | Impact                                                 | Phase 2 control                                                                                                                                   | Remaining exposure                                                                                                  |
| ---------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Stolen, forged, expired, or wrong-audience JWT | Account takeover or unauthorized API access            | Supabase claim verification, issuer/audience/expiry/subject checks, current provider user lookup                                                  | Existing access JWTs may remain valid until expiry after refresh-session revocation                                 |
| Unverified or suspended account use            | Access before email verification or after suspension   | Provider email confirmation, current profile status guard, provider ban on suspension                                                             | Provider and application state synchronize on API requests; no deletion webhook                                     |
| Customer self-promotion                        | Privilege escalation                                   | Server permission guard, database assignment function, self-assignment prohibition, SUPER_ADMIN-only bootstrap                                    | Production operator procedure and recovery ownership remain to be approved                                          |
| Cross-supplier or cross-branch access          | Private tenant data disclosure                         | RLS policies, scoped SQL permission functions, composite foreign keys, real local RLS test                                                        | API process can set the trusted user context; host compromise is outside this boundary                              |
| Private supplier file disclosure               | Exposure of compliance and identity material           | Private bucket, generated opaque paths, content signature/type/size checks, API tenant checks, no-store streaming                                 | Production lifecycle, backups, monitoring and access alerting remain unconfigured                                   |
| Approval/eligibility misrepresentation         | Unauthorized or premature supplier activation          | AAL2 platform review, database state checks, expiry and verified-document gate, explicit non-legal UI copy                                        | Human review quality and legal authority remain external controls                                                   |
| Malformed coverage or price mutation           | Incorrect service coverage or catalog values           | DTO validation, PostGIS validity/bounds/area checks, server numeric bounds, tenant functions, immutable history                                   | No checkout or customer price capture is active in Phase 3                                                          |
| Audit forgery or deletion                      | Loss of accountability                                 | Runtime role cannot insert/update/delete audit rows directly; constrained denial writer; append-oriented functions                                | Database owners and direct migration credentials remain privileged                                                  |
| Password/account enumeration                   | User discovery                                         | Provider signup/recovery and generic UI responses                                                                                                 | Provider-specific email configuration is local only                                                                 |
| Brute force and request abuse                  | Account compromise or service degradation              | Supabase provider limits and in-process API limits                                                                                                | API limiter is not distributed; no WAF/monitoring                                                                   |
| Secret disclosure                              | Provider or database compromise                        | Secret/publishable key separation, ignored mode-0600 local files, no secret logging in sync script                                                | Production secret storage and rotation are not configured                                                           |
| Invitation token theft/replay                  | Unauthorized supplier or branch membership             | High-entropy token, SHA-256 hash at rest, single use, resend rotation, verified matching email, atomic acceptance, no-store/no-referrer page      | Mailbox compromise, production email provider and distributed abuse controls remain external risks                  |
| Cross-tenant invitation or role escalation     | Unauthorized membership or expanded tenant scope       | Branch/supplier composite keys, server/database permission rechecks, role-scope checks, no platform role assignment, concurrency-safe transaction | Process-local rate limit; human owner-transfer operations remain a separate workflow                                |
| Notification recipient enumeration             | Business and staff activity disclosure                 | Recipient-only RLS/API scope, deduplication, minimal event content, destination reauthorization                                                   | Production logging/retention and multi-instance rate controls remain open                                           |
| Unscanned document upload                      | Malware storage, reviewer exposure, eligibility bypass | Private quarantine, checksum-bound ClamAV scan of persisted bytes, clean-scan gate for review/download/eligibility; scanner failure fails closed  | Production scanner and Storage operations are not verified; cleanup reconciliation and retention policy remain open |

## Security validation

The local suite exercises real Supabase signup/login/recovery/refresh/TOTP/logout, private Storage
upload/download/review, malformed and tampered tokens, AAL2 restrictions, suspension, application
review/activation, evidence expiry/eligibility, schedules, PostGIS areas, branch price history,
least-privilege role behavior, RLS, concurrency, function ACLs, and pooled identity reset. See
[TEST_RESULTS.md](./TEST_RESULTS.md) for actual results.

## Deferred review

Revisit this model before production identity, staff invitation/email delivery, supplier documents,
ordering, payments, inventory, or delivery. The local invitation and outbox implementation does not
remove the need for production provider review. Add abuse cases, incident response, privacy retention,
qualified LPG/legal review, production Storage lifecycle, and operational safety procedures with
each relevant phase.
