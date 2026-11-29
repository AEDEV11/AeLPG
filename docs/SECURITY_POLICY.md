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
using the transaction-local verified identity. Platform review requires provider-verified MFA and
permission checks in both the API and database. The current compliance records store metadata only;
private supplier documents must not be placed in the application database or Git until a private
storage design, access policy, retention lifecycle, and review procedure are implemented. Approval
workflow status does not establish regulatory compliance or enable production sales.
