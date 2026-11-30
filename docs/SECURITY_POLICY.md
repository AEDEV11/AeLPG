# AeLPG Security Policy

AeLPG is an early development project. Do not use it with real customer, supplier, payment, or
delivery data, and do not treat its current controls as a legal or security certification.

## Reporting

Do not publish suspected vulnerabilities with exploit details. Contact the repository maintainer
through an approved private channel. A dedicated security mailbox and response SLA have not yet been
configured.

## Security expectations

- Never commit secrets, real customer data, or private supplier documents.
- Use local or sandbox credentials for provider testing; rotate exposed credentials immediately.
- Treat tenant isolation, administrator access, LPG supplier authorization, financial integrity, and
  private documents as release-blocking controls.
- Do not weaken security controls to make tests pass or claim tests that were not run.
- Do not enable production payments, production infrastructure, or live LPG operations in the
  foundation phase.
- Document residual risks and report only evidence-backed results.

## Phase 3 boundary

Supplier application and branch writes must pass through the Nest API and narrow database functions
using the transaction-local verified identity. Platform review and requirement configuration require
provider-verified MFA and permission checks in both the API and database. Phase 3 stores document
bytes in private local Supabase Storage; the application database stores metadata, checksum, type,
size, scan state and an opaque key. The runtime role cannot write Phase 3 tables directly, and the
API authorizes reads before streaming files. Local ClamAV 1.5.5 scans immutable stored bytes; scan
outcomes are checksum bound. Scanner failure or unavailable state remains quarantined and cannot
pass review, download, or eligibility. MIME and signature checks are not malware scanning, and neither
malware scanning nor human review proves authenticity. Scanner-backed synthetic-file and full local
integration checks passed. Production scanner operations, retention, backups, monitoring, and key
rotation remain launch requirements.

Eligibility is a software check over configured requirements and verified evidence; it does not
prove legal or regulatory compliance, authorize LPG sales, or establish supplier compliance. Staff
invitations require explicit verified-recipient acceptance and use token hashes plus rotating,
single-use tokens. The local notification outbox can deliver through a development-only SMTP catcher;
production email is disabled and no production provider is configured. Never copy local provider
keys into production settings or send a live invitation during local integration testing.
