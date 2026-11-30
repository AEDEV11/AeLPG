# Database performance investigation — AELPG-004

## Scope and configuration

The reported failure was a PostgreSQL `SQLSTATE 57014` statement timeout during supplier membership
revocation. Local configuration remains bounded at 1,500 ms both in the `aelpg_app` role and the
API's `pg` pool. The API pool is capped at 10 connections, has a 1,000 ms connection timeout and a
30 second idle timeout. Prisma uses the single application-owned `pg` pool; shutdown calls Prisma
disconnect and then closes the pool. No automatic retry was added to membership mutations.

The supplier revocation function rechecks tenant permission, prevents removal of the last active
owner, revokes the supplier row and its active branch rows, and writes transactional audit events.
Database triggers enqueue recipient notifications and delivery rows in the same transaction.
Relevant membership, role, and audit indexes exist. The function and trigger path was reviewed; no
authorization, RLS, or audit step was removed.

## Diagnostics and results

The local PostgreSQL log contained two statement-cancellation entries during the 96 hour review
window (2026-11-30 05:02 UTC and 06:49 UTC). The logs did not include statement-duration or query
text because `log_min_duration_statement` is disabled, so the events cannot be attributed with
confidence to a particular statement or request. The previously surfaced application error occurred
during supplier-member revocation; the two database log entries do not independently establish that
both were membership revocations.

At the latest read-only diagnostic snapshot, there were no waiting locks, no active application
queries, no deadlocks and no temporary files. The local fixture tables are small; non-ANALYZE
`EXPLAIN` plans chose sequential scans for the membership predicates, which is expected at this size.
The supplier, branch, owner-role and audit indexes remain in place. No mutation was run under
`EXPLAIN ANALYZE`, and no timeout setting or index was changed without evidence of a production-like
query plan problem.

Three recent complete local Auth/Storage integration runs completed supplier and branch revocation
successfully with measured latencies:

| Run | Branch revocation | Supplier revocation | Result |
| --- | ----------------: | ------------------: | ------ |
| 1   |          55.56 ms |            52.28 ms | Passed |
| 2   |          42.71 ms |            36.14 ms | Passed |
| 3   |          59.33 ms |            91.21 ms | Passed |

Concurrent invitation acceptance/revocation checks passed on repeated local runs; measured races
included 17.91 ms, 21.43 ms and 208.25 ms. Each result had one valid terminal transition and matching
membership/event state. Those tests do not prove membership revocation cannot time out under other
load.

## Conclusion and monitoring

The timeout remains intermittent and its exact cause is unknown. No performance correction is
justified by the available evidence. Keep the 1,500 ms bound and transactional behavior. Before a
production rollout, enable safe duration/error correlation without logging bind values or sensitive
SQL payloads, record pool saturation and transaction timing, alert on repeated `57014`, and reproduce
with a representative local fixture before tuning. A separate single Prisma CLI provisioning attempt
once ended in a Node/WASM `memory access out of bounds` error; later provisioning runs passed and no
database, memory, CPU, or lock cause was established. Do not conflate that separate observation with
the SQL statement-timeout report.
