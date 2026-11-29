# Threat Model

## Scope and status

This is an implementation-focused threat model for the Phase 2 identity and tenant foundation. It
does not establish production safety or legal/regulatory compliance. The marketplace still has no
ordering, payment, supplier approval, inventory, or delivery workflows.

## Assets

- Supabase user credentials, email verification state, refresh sessions, and TOTP factors
- AeLPG profiles, roles, permissions, supplier/branch memberships, and account status
- Tenant-owned supplier and branch records
- Audit events, local provider keys, database credentials, and service availability

## Trust boundaries

1. Browser to Supabase Auth: public publishable key and provider-managed auth flows.
2. Browser to AeLPG API: bearer token; no cookie-based API authorization.
3. API to Supabase Auth: server-only secret key, provider-verified claims and current user lookup.
4. API to application Postgres: least-privilege role with RLS and transaction-local identity.
5. Supabase Auth database to application database: separate stores; UUID linkage is application
   managed and has no cross-database foreign key.

## Main threats and current controls

| Threat                                         | Impact                                               | Phase 2 control                                                                                                    | Remaining exposure                                                                     |
| ---------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| Stolen, forged, expired, or wrong-audience JWT | Account takeover or unauthorized API access          | Supabase claim verification, issuer/audience/expiry/subject checks, current provider user lookup                   | Existing access JWTs may remain valid until expiry after refresh-session revocation    |
| Unverified or suspended account use            | Access before email verification or after suspension | Provider email confirmation, current profile status guard, provider ban on suspension                              | Provider and application state synchronize on API requests; no deletion webhook        |
| Customer self-promotion                        | Privilege escalation                                 | Server permission guard, database assignment function, self-assignment prohibition, SUPER_ADMIN-only bootstrap     | Production operator procedure and recovery ownership remain to be approved             |
| Cross-supplier or cross-branch access          | Private tenant data disclosure                       | RLS policies, scoped SQL permission functions, composite foreign keys, real local RLS test                         | API process can set the trusted user context; host compromise is outside this boundary |
| Audit forgery or deletion                      | Loss of accountability                               | Runtime role cannot insert/update/delete audit rows directly; constrained denial writer; append-oriented functions | Database owners and direct migration credentials remain privileged                     |
| Password/account enumeration                   | User discovery                                       | Provider signup/recovery and generic UI responses                                                                  | Provider-specific email configuration is local only                                    |
| Brute force and request abuse                  | Account compromise or service degradation            | Supabase provider limits and in-process API limits                                                                 | API limiter is not distributed; no WAF/monitoring                                      |
| Secret disclosure                              | Provider or database compromise                      | Secret/publishable key separation, ignored mode-0600 local files, no secret logging in sync script                 | Production secret storage and rotation are not configured                              |

## Security validation

The local suite exercises real Supabase signup/login/recovery/refresh/TOTP/logout, malformed and
tampered tokens, AAL2 restrictions, account suspension, administrative bootstrap, self-assignment
denial, audit events, least-privilege database role behavior, supplier/branch RLS, and composite
tenant constraints. See [TEST_RESULTS.md](./TEST_RESULTS.md) for actual results.

## Deferred review

Revisit this model before enabling production identity, supplier documents, ordering, payments,
inventory, or delivery. Add abuse cases, incident response, privacy retention, qualified LPG/legal
review, and operational safety procedures with each relevant phase.
