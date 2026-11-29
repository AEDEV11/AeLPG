# System Architecture

## Phase 1 shape

AeLPG starts as a pnpm/Turborepo monorepo with a Next.js customer web app, a modular NestJS REST API,
PostgreSQL/PostGIS, Prisma migrations, and small shared packages. Business modules remain in one
backend until validated operational needs justify another service.

```mermaid
flowchart LR
  Customer[Customer browser] --> Web[Next.js customer web]
  Web --> API[NestJS modular API]
  API --> Shared[Shared types and validation]
  API --> DB[Prisma data layer]
  DB --> PG[(PostgreSQL + PostGIS)]
  CI[GitHub Actions] --> Web
  CI --> API
  CI --> DB
  Future[Partner, delivery, admin apps] -. later phases .-> API
```

## Boundaries

- Presentation: Next.js app routes and accessible UI
- API: NestJS controllers, DTO validation, and OpenAPI
- Application/domain: future business modules and explicit service boundaries
- Data: Prisma schema, migrations, and PostgreSQL constraints
- Infrastructure: environment configuration, local Compose database, CI, and later monitoring

## Design rules

- Keep business logic out of UI and transport controllers.
- Introduce dependencies only for active acceptance criteria.
- Keep tenant authorization and financial invariants server-side.
- Use database constraints and transactions for critical state changes.
- Do not add microservices before an operational need is evidenced.

## Runtime readiness

The current API only has minimal health routes. Database connectivity, authentication, business
modules, external providers, production hosting, and monitoring are not yet configured.
