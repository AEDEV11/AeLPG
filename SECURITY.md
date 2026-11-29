# Security Policy

AeLPG is in development and must not be used to process real customer, supplier, payment, or
delivery data. Local Supabase keys and test accounts are development-only.

## Reporting

Do not publish suspected vulnerabilities with exploit details. Contact the repository maintainer
through a private channel. A dedicated security contact and response SLA have not been configured.

## Security expectations

- Do not commit secrets or real customer data.
- Use sandbox credentials for any future provider integration.
- Treat tenant isolation, financial integrity, LPG supplier authorization, and private documents as
  release-blocking controls. Local RLS tests are not a penetration test or production certification.
- Report only verified security and test results; do not describe this project as production-ready.

## Account and database boundaries

- Supabase Auth owns passwords, provider sessions, confirmation, recovery, and TOTP.
- The application database stores profiles, roles, memberships, status, and audit events. It is a
  separate database and has no cross-database foreign key to Supabase Auth.
- `SUPABASE_SECRET_KEY` and `DIRECT_DATABASE_URL` are server/CLI-only. Never expose them to the
  customer web app.
- The API runtime role is `aelpg_app`; migration/bootstrap credentials must not be used by the API.
- The database identity setting used by RLS is trusted only after API token verification. The API
  host remains inside the trusted computing boundary.
