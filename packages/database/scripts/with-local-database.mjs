import { execFileSync, spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import pg from "pg";

const root = resolve(fileURLToPath(new URL("../../../", import.meta.url)));
const allowedCommands = new Set([
  "dev",
  "db:migrate:deploy",
  "db:test:rls",
  "db:test:invitations",
  "db:test:notifications",
  "auth:local:integration",
  "storage:local:reconcile",
]);
const arguments_ = process.argv.slice(2).filter((argument) => argument !== "--");
const command = arguments_[0];
if (!command || !allowedCommands.has(command) || arguments_.length !== 1) {
  throw new Error(`Usage: pnpm db:local:verified -- <${[...allowedCommands].join("|")}>`);
}

dotenv.config({ path: resolve(root, ".env") });
const container = JSON.parse(
  execFileSync("docker", ["inspect", "aelpg-postgres-1"], { encoding: "utf8" }),
)[0];
const mappedPorts = container?.NetworkSettings?.Ports?.["5432/tcp"] ?? [];
const dataVolume = (container?.Mounts ?? []).find(
  (mount) => mount.Destination === "/var/lib/postgresql/data",
);
if (
  container?.Name !== "/aelpg-postgres-1" ||
  container?.Config?.Image !== "postgis/postgis:16-3.5" ||
  container?.State?.Status !== "running" ||
  container?.State?.Health?.Status !== "healthy" ||
  !mappedPorts.some((port) => port.HostIp === "127.0.0.1" && port.HostPort === "5432") ||
  dataVolume?.Name !== "aelpg_aelpg-postgres-data"
) {
  throw new Error(
    "Refusing database work: the expected healthy local AeLPG Postgres target was not verified.",
  );
}

const containerEnv = Object.fromEntries(
  (container.Config.Env ?? []).map((entry) => {
    const separator = entry.indexOf("=");
    return [entry.slice(0, separator), entry.slice(separator + 1)];
  }),
);
if (
  containerEnv.POSTGRES_DB !== "aelpg" ||
  containerEnv.POSTGRES_USER !== "aelpg" ||
  !containerEnv.POSTGRES_PASSWORD
) {
  throw new Error(
    "Refusing database work: the local Postgres database identity does not match AeLPG.",
  );
}

const { Client } = pg;
const owner = new Client({
  host: "127.0.0.1",
  port: 5432,
  database: containerEnv.POSTGRES_DB,
  user: containerEnv.POSTGRES_USER,
  password: containerEnv.POSTGRES_PASSWORD,
  connectionTimeoutMillis: 5_000,
});
await owner.connect();
try {
  const identity = await owner.query(`
    SELECT current_database() AS database, current_user AS role,
           inet_server_port() AS port, pg_is_in_recovery() AS recovery,
           version() LIKE 'PostgreSQL 16%' AS postgres_16
  `);
  const extension = await owner.query(
    "SELECT extversion FROM pg_extension WHERE extname='postgis'",
  );
  const migrationState = await owner.query(`
    SELECT count(*)::int AS successful,
           bool_or(migration_name='20261130180000_revoke_invitation_table_select') AS baseline_present
      FROM public._prisma_migrations
     WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL
  `);
  const runtimeRole = await owner.query(`
    SELECT rolcanlogin, rolsuper, rolbypassrls
      FROM pg_roles WHERE rolname='aelpg_app'
  `);
  const db = identity.rows[0];
  const role = runtimeRole.rows[0];
  if (
    db.database !== "aelpg" ||
    db.role !== "aelpg" ||
    db.port !== 5432 ||
    db.recovery ||
    !db.postgres_16 ||
    extension.rows[0]?.extversion !== "3.5.2" ||
    migrationState.rows[0]?.successful < 18 ||
    !migrationState.rows[0]?.baseline_present ||
    !role?.rolcanlogin ||
    role.rolsuper ||
    role.rolbypassrls
  ) {
    throw new Error(
      "Refusing database work: local AeLPG schema, PostGIS, migration, or role checks failed.",
    );
  }

  const runtimePassword = process.env.DATABASE_APP_PASSWORD ?? "aelpg_app_local_dev_only";
  const runtime = new Client({
    host: "127.0.0.1",
    port: 5432,
    database: "aelpg",
    user: "aelpg_app",
    password: runtimePassword,
    connectionTimeoutMillis: 5_000,
  });
  await runtime.connect();
  try {
    const runtimeIdentity = await runtime.query("SELECT current_user AS role");
    if (runtimeIdentity.rows[0]?.role !== "aelpg_app") {
      throw new Error(
        "Refusing database work: the runtime-role connection did not resolve to aelpg_app.",
      );
    }
  } finally {
    await runtime.end();
  }

  const directUrl = new URL("postgresql://127.0.0.1:5432/aelpg?schema=public");
  directUrl.username = containerEnv.POSTGRES_USER;
  directUrl.password = containerEnv.POSTGRES_PASSWORD;
  const runtimeUrl = new URL("postgresql://127.0.0.1:5432/aelpg?schema=public");
  runtimeUrl.username = "aelpg_app";
  runtimeUrl.password = runtimePassword;
  process.stdout.write(
    `Verified local target: ${db.database}, PostgreSQL 16/PostGIS ${extension.rows[0].extversion}, ${migrationState.rows[0].successful} successful migrations, least-privilege aelpg_app.\n`,
  );
  const result = spawnSync(
    "npm",
    ["exec", "--yes", "--package=pnpm@12.23.0", "--", "pnpm", command],
    {
      cwd: root,
      env: {
        ...process.env,
        DIRECT_DATABASE_URL: directUrl.toString(),
        DATABASE_URL: runtimeUrl.toString(),
      },
      stdio: "inherit",
    },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) process.exitCode = result.status ?? 1;
} finally {
  await owner.end();
}
