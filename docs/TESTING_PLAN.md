# Testing Plan

## Foundation checks

- Prettier formatting
- ESLint
- Strict TypeScript checks
- Customer web component test with Vitest and Testing Library
- API health endpoint integration test with Jest and Supertest
- Next.js and NestJS production builds
- Prisma schema validation
- CI production dependency audit

## Feature-level test gates

- Unit tests for domain invariants and state transitions
- API integration tests for validation, authorization, ownership, and persistence
- Tenant isolation tests across roles and organizations
- Database constraint, migration, and transaction tests
- Inventory concurrency and order idempotency tests
- Payment callback/refund and cash reconciliation tests
- End-to-end customer, supplier, and delivery scenarios
- Accessibility and responsive UI checks
- Security, dependency, secret, and performance checks before release

## Execution policy

Record only commands actually run and their results in TEST_RESULTS.md. A successful scaffold check
does not certify business features or production readiness.
