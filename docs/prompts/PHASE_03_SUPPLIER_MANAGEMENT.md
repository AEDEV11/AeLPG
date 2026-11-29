# AELPG — PHASE 3 BASELINE VERIFICATION AND CONTINUATION

Project: AeLPG by AeDev
Current phase: Phase 3
Task ID: AELPG-004
Previous task: AELPG-003A — Completed
Current task status: IN_PROGRESS

1. Execution directive

Continue development of the existing AeLPG repository.

Preserve all existing working implementations.

Do not recreate the project, regenerate artwork, replace authentication infrastructure or weaken existing security controls.

Phase 3 has already started, but its initial implementation remains unverified against the actual database.

Your immediate objective is to establish a secure Git baseline, verify the local development database, apply the pending migration, execute automated tests and continue the remaining Phase 3 requirements.

2. Preserve development prompts

Create:

docs/prompts/

Save the exact Phase 3 master development prompt supplied with this instruction as:

docs/prompts/PHASE_03_SUPPLIER_MANAGEMENT.md

Preserve the original complete requirements.

If earlier master prompts are available, save them in the same directory.

Do not reconstruct unavailable prompts and claim they are exact originals.

Update AGENTS.md to require reading the applicable phase prompt before implementing each development phase.

Also require agents to read:

- docs/MASTER_PLAN.md
- docs/DEVELOPMENT_PROGRESS.md
- docs/DEVELOPMENT_BACKLOG.md
- docs/SYSTEM_ARCHITECTURE.md
- docs/SECURITY_POLICY.md
- docs/TENANT_ISOLATION.md
- docs/KNOWN_ISSUES.md
- docs/DESIGN_SYSTEM.md
- docs/DASHBOARD_DESIGN_GUIDELINES.md

3. Initial Git baseline approval

I authorize creation of the initial local Git commit, provided the following security and integrity checks pass.

The previous report identified 367 staged files and 30,120 insertions.

Reinspect the actual staged contents before committing.

Verify that the staged files do not contain:

- .env files containing credentials.
- Database passwords.
- Supabase service-role keys.
- Authentication tokens.
- ElevenCreative signed URLs.
- MCP authentication credentials.
- Private supplier documents.
- Personal identification documents.
- Customer data.
- Generated ZIP archives.
- node_modules.
- Python virtual environments.
- Build outputs.
- Temporary files.
- Private execution logs.
- Machine-specific credentials.
- Unnecessary AI agent session files.

Allow sanitized .env.example files.

Inspect hidden directories including .agents, .codex, .claude, .aws and .vscode if present.

Do not assume that every configuration file in these directories is safe to commit.

Execute:

git status --short
git diff --cached --stat
git diff --cached --check
git ls-files --cached

Use an available secret-scanning tool where practical.

Do not print discovered secret values in terminal output or reports.

If sensitive files are found, remove them from the staging index without deleting user-owned local files, update appropriate ignore rules and repeat the review.

Once the review passes, create the initial local commit:

git commit -m "chore: establish AeLPG foundation and initial supplier management baseline"

Document that the baseline includes an initial, unverified Phase 3 implementation.

Do not claim that this commit represents a production-ready release.

Do not push to a remote repository, create a public repository or deploy anything without additional authorization.

4. Resolve Node.js version mismatch

Inspect:

- Installed Node.js version.
- package.json engines.
- Existing version configuration files.
- CI Node.js configuration.
- Next.js requirements.
- NestJS requirements.
- Prisma requirements.
- pnpm compatibility.

Determine the version expected by the existing repository.

Use the compatible supported Node.js version.

Do not upgrade frameworks unnecessarily.

Create or update appropriate version configuration such as:

.nvmrc
.node-version

Only use files appropriate to the existing tooling.

Ensure local development and CI use compatible versions.

Report the actual selected version and whether the mismatch has been resolved.

5. Verify local database infrastructure

Inspect the existing:

- Docker Compose configuration.
- Local Supabase configuration.
- Application database configuration.
- Prisma configuration.
- Database migration scripts.
- Database readiness implementation.

The architecture uses separate authentication and application databases.

Preserve that separation.

Verify the effective application database target before executing migrations.

Confirm:

- Hostname and resolved address.
- Port.
- Database name.
- Database role.
- Expected local container or local database process.
- Whether the target is a development database.
- Whether existing records require preservation.

Do not expose connection passwords.

A loopback hostname alone is not sufficient if an SSH tunnel, proxy or port forward leads to a remote database.

Confirm the target belongs to the intended local AeLPG development environment.

If the current database target cannot be verified, do not apply migrations.

Instead, establish or use an isolated local development database without modifying unrelated Supabase services.

6. Review the pending Phase 3 migration

Inspect the new migration before executing it.

Review:

- SQL statements.
- New tables.
- Column definitions.
- Foreign keys.
- Tenant-aware constraints.
- Unique constraints.
- Check constraints.
- Indexes.
- RLS policies.
- Grants.
- Database functions.
- Audit procedures.
- Status transition enforcement.

Pay particular attention to privileged database functions.

If SECURITY DEFINER functions are used, verify:

- Restricted execution privileges.
- Explicit safe search_path.
- Fully qualified sensitive object references.
- Appropriate ownership.
- No unrestricted PUBLIC execution.
- Verified identity and tenant context.
- Explicit authorization checks.
- Input validation.
- Resistance to privilege escalation.

Do not assume a database function is secure merely because it generates an audit record.

Verify that previous migrations are unchanged.

Do not reset or destroy the database.

7. Apply the migration locally

Once the database target has been verified as the intended local development environment, run the applicable existing migration commands.

Use the project's established package manager and scripts.

For example:

npm exec --yes --package=pnpm@12.23.0 -- pnpm db:validate

npm exec --yes --package=pnpm@12.23.0 -- pnpm db:generate

npm exec --yes --package=pnpm@12.23.0 -- pnpm db:migrate:deploy

Verify the commands and pinned package manager version before execution.

After applying the migration:

- Confirm migration status.
- Confirm required tables exist.
- Confirm expected indexes and constraints exist.
- Confirm PostGIS remains available.
- Confirm previous records remain intact.
- Confirm database readiness.
- Confirm least-privilege application access.

Do not apply migrations to a hosted or production database.

8. Execute the complete regression suite

Run:

npm exec --yes --package=pnpm@12.23.0 -- pnpm check

npm exec --yes --package=pnpm@12.23.0 -- pnpm db:test:rls

npm exec --yes --package=pnpm@12.23.0 -- pnpm auth:local:integration

npm exec --yes --package=pnpm@12.23.0 -- pnpm assets:validate

npm exec --yes --package=pnpm@12.23.0 -- pnpm audit --prod --audit-level=high

Adapt these commands if the existing repository scripts have changed.

Verify that the previously working Phase 2 authentication and authorization tests remain successful.

Do not disable tests, bypass RLS or grant excessive database permissions to resolve failures.

9. Verify Phase 3 security

Create and execute tests against the actual local PostgreSQL database.

Test:

- Supplier application ownership.
- Supplier A versus Supplier B isolation.
- Branch-level isolation.
- Unauthorized application review.
- Unauthorized supplier approval.
- Unauthorized status transitions.
- Administrative AAL2 requirements.
- Unauthorized role assignment.
- Revoked membership access.
- Suspended account access.
- Cross-tenant product modification.
- Compliance metadata access.
- Audit record integrity.
- Direct table access restrictions.
- Database function permissions.
- Concurrent approval requests.

Verify that pooled database connections cannot retain identity or tenant context from a previous request.

Use the actual least-privilege application database role.

Do not rely exclusively on administrator database connections or mocked repositories.

10. Inspect the initial Phase 3 implementation

Review all existing Phase 3 code.

Identify which requirements are:

- Fully implemented and tested.
- Implemented but unverified.
- Partially implemented.
- Not implemented.
- Blocked by an external dependency.

Review the complete Phase 3 master development prompt.

Reconcile the current implementation against its acceptance criteria.

Do not duplicate existing working functionality.

11. Continue the remaining Phase 3 modules

Complete the remaining requirements in logical dependency order.

Prioritize:

1. Supplier application state machine.
2. Supplier approval and activation.
3. Configurable compliance requirements.
4. Private compliance document storage.
5. Compliance document review.
6. Document expiration and operational eligibility.
7. Branch management.
8. Operating hours and schedule overrides.
9. Staff invitations and membership management.
10. PostGIS delivery service areas.
11. LPG brand and product catalog.
12. Branch product listings.
13. Branch-specific pricing.
14. Immutable price history.
15. Cylinder exchange policies.
16. Notifications and audit events.
17. Partner dashboard.
18. Administrative compliance dashboard.
19. End-to-end supplier workflow testing.

Do not stop after implementing database metadata or dashboard layouts.

Connect frontend interfaces to actual authorized backend operations.

Do not activate real LPG sales.

Do not implement Phase 4 inventory reservations, checkout, payments or delivery dispatch during this task.

12. Preserve the brand and design system

Reuse:

@aelpg/assets
@aelpg/ui

Preserve:

- Approved working logo concept 01.
- 19 original artworks.
- 91 processed derivatives.
- Shared typography and design tokens.
- Existing accessible components.
- Existing responsive layouts.

Do not regenerate artwork.

Do not introduce a conflicting design system.

Follow docs/DASHBOARD_DESIGN_GUIDELINES.md when completing Partner and Admin interfaces.

Commercial-use rights and trademark clearance remain pending public-launch requirements.

13. Prepare deployment compatibility

Without actually deploying, inspect whether the architecture remains compatible with the proposed hosting environment:

- GitHub private repository.
- Vercel frontend hosting.
- Railway backend hosting.
- Supabase authentication, database and private storage.
- Cloudflare DNS.

Preserve the separate authentication and application database boundaries.

Review asset symlink portability and monorepo build configuration.

Document required production environment variables.

Do not create paid resources, activate production services or expose the development application publicly.

14. Documentation and progress tracking

Update:

- AGENTS.md
- docs/DEVELOPMENT_PROGRESS.md
- docs/DEVELOPMENT_BACKLOG.md
- docs/KNOWN_ISSUES.md
- docs/TEST_RESULTS.md
- docs/DATABASE_SCHEMA.md
- docs/DATABASE_ERD.md
- docs/API_SPECIFICATION.md
- docs/TENANT_ISOLATION.md
- docs/SECURITY_POLICY.md
- docs/THREAT_MODEL.md
- docs/ARCHITECTURE_DECISIONS.md
- CHANGELOG.md

Record the initial commit hash.

Record actual migration results.

Record actual test results.

Identify any unresolved Phase 3 acceptance criteria.

Do not mark Phase 3 complete until all required implementation and verification gates have passed.

15. Final report

Return:

AELPG PHASE 3 DEVELOPMENT REPORT

TASK ID:
AELPG-004

GIT BASELINE:
Commit status:
Commit hash:
Secret review result:

NODE.JS ENVIRONMENT:
Expected version:
Actual version:
Compatibility:

DATABASE TARGET:
Environment:
Local target verified:
Migration applied:
Migration status:

PHASE 3 IMPLEMENTATION:

SUPPLIER MANAGEMENT:

COMPLIANCE MANAGEMENT:

PRIVATE DOCUMENT STORAGE:

BRANCH MANAGEMENT:

STAFF MANAGEMENT:

SERVICE AREAS:

PRODUCT CATALOG:

PRICING:

PARTNER DASHBOARD:

ADMIN DASHBOARD:

TENANT ISOLATION:

DATABASE FUNCTION SECURITY:

TEST COMMANDS EXECUTED:

TEST RESULTS:

FAILED OR UNVERIFIED TESTS:

FILES CREATED:

FILES MODIFIED:

KNOWN ISSUES:

BLOCKERS:

PHASE COMPLETION STATUS:

NEXT RECOMMENDED TASK:

Report only actual results.

Complete all safe and unblocked implementation work.

Begin now with the Git baseline security review, Node.js compatibility verification and local database verification.
