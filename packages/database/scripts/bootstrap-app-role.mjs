import dotenv from "dotenv";
import { Pool } from "pg";

dotenv.config({ path: "../../.env" });

const connectionString =
  process.env.DIRECT_DATABASE_URL ??
  "postgresql://aelpg:aelpg_local_dev_only@127.0.0.1:5432/aelpg?schema=public";
const appPassword = process.env.DATABASE_APP_PASSWORD;

if (!appPassword) {
  throw new Error("DATABASE_APP_PASSWORD must be set before bootstrapping the local role.");
}

if (process.env.NODE_ENV === "production") {
  throw new Error("The local app-role bootstrap script cannot run in production.");
}

const pool = new Pool({
  connectionString,
  max: 1,
  connectionTimeoutMillis: 1_000,
});

try {
  const { rows } = await pool.query(
    "SELECT current_database() AS database_name, current_user AS user_name",
  );
  const target = rows[0];
  if (target?.database_name !== "aelpg" || target?.user_name !== "aelpg") {
    throw new Error("The local role bootstrap is restricted to database aelpg as user aelpg.");
  }

  const passwordResult = await pool.query("SELECT quote_literal($1) AS quoted", [appPassword]);
  const quotedPassword = passwordResult.rows[0]?.quoted;
  if (typeof quotedPassword !== "string") {
    throw new Error("Could not safely prepare the local app-role password.");
  }

  const roleExists = await pool.query("SELECT 1 FROM pg_roles WHERE rolname = 'aelpg_app'");
  if (roleExists.rowCount === 0) {
    await pool.query(
      "CREATE ROLE aelpg_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT " +
        "NOREPLICATION NOBYPASSRLS PASSWORD " +
        quotedPassword,
    );
  } else {
    await pool.query(
      "ALTER ROLE aelpg_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT " +
        "NOREPLICATION NOBYPASSRLS PASSWORD " +
        quotedPassword,
    );
  }

  await pool.query("GRANT CONNECT ON DATABASE aelpg TO aelpg_app");
  await pool.query("GRANT USAGE ON SCHEMA public TO aelpg_app");
  await pool.query(
    "ALTER DEFAULT PRIVILEGES IN SCHEMA public " +
      "GRANT SELECT, INSERT, UPDATE ON TABLES TO aelpg_app",
  );
  await pool.query(
    "ALTER DEFAULT PRIVILEGES IN SCHEMA public " + "GRANT USAGE, SELECT ON SEQUENCES TO aelpg_app",
  );
  await pool.query("ALTER ROLE aelpg_app SET row_security = on");
  await pool.query("ALTER ROLE aelpg_app SET statement_timeout = '1500ms'");

  const verification = await pool.query(
    "SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = 'aelpg_app'",
  );
  if (verification.rows[0]?.rolsuper || verification.rows[0]?.rolbypassrls) {
    throw new Error("The local app role failed the least-privilege verification.");
  }

  process.stdout.write(
    "The local aelpg_app role is ready with RLS enabled and without elevated database privileges.\n",
  );
} finally {
  await pool.end();
}
