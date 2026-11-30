# Supplier Onboarding

## Implemented flow

An authenticated, verified and active account creates or resumes its supplier application, edits
business details, and submits it for review. Submission and subsequent review transitions are
server-controlled and audited. Platform users with supplier verification authority review the
application, request information, approve, or reject it. Approval and activation remain distinct
state changes with database checks. The initial owner becomes the supplier owner membership through
the authorized application path.

The Partner dashboard presents application status and authorized supplier operations. The Admin
dashboard provides supplier/application review and compliance work. UI access does not replace API
and database authorization. Notifications are written transactionally for supported application
events; email dispatch uses the local outbox adapter in development.

## Eligibility and documents

Configured evidence requirements, private compliance documents, expiry states and supplier/branch
eligibility checks feed software access controls. Every uploaded document is quarantined until a
configured scanner returns `CLEAN`. The scanner was not available in the verified local environment,
so the local integration verified that pending documents cannot be reviewed or downloaded and do
not satisfy eligibility. That is a fail-closed result, not malware clearance or regulatory approval.

## Verification and boundaries

The local Supabase/Auth/Postgres integration workflow passed using fictional test identities. It
verified email confirmation, application submission, authorized admin review, compliance workflow,
supplier activation/eligibility, and audit events. Production onboarding is not open. Legal review,
actual document requirements, scanner operation, privacy retention and release authorization remain
open. This software does not establish legal or regulatory compliance.
