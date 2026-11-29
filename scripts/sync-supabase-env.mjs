import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const status = spawnSync("supabase", ["status", "--output", "env"], {
  encoding: "utf8",
  maxBuffer: 2 * 1024 * 1024,
});

if (status.error || status.status !== 0) {
  throw new Error("Supabase status failed; start the local Auth stack before syncing its keys.");
}

const cliValues = new Map();
for (const line of status.stdout.split(/\r?\n/)) {
  const match = line.match(/^(?:export\s+)?([A-Z0-9_]+)=(.*)$/);
  if (!match) continue;
  let value = match[2].trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }
  cliValues.set(match[1], value);
}

const supabaseUrl = cliValues.get("SUPABASE_URL") ?? cliValues.get("API_URL");
const publishableKey =
  cliValues.get("SUPABASE_PUBLISHABLE_KEY") ??
  cliValues.get("PUBLISHABLE_KEY") ??
  cliValues.get("ANON_KEY");
const secretKey =
  cliValues.get("SUPABASE_SECRET_KEY") ??
  cliValues.get("SECRET_KEY") ??
  cliValues.get("SERVICE_ROLE_KEY");

if (!supabaseUrl || !publishableKey || !secretKey) {
  throw new Error(
    "Supabase CLI did not return the required URL and local API keys; no environment files were changed.",
  );
}

function mergeEnvironmentFile(path, values) {
  mkdirSync(dirname(path), { recursive: true });
  let existing = "";
  try {
    existing = readFileSync(path, "utf8");
  } catch {
    // A missing local override file is expected on a clean checkout.
  }

  const keys = new Set(Object.keys(values));
  const retained = existing
    .split(/\r?\n/)
    .filter((line) => {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=/);
      return !match || !keys.has(match[1]);
    })
    .filter((line) => line.length > 0);

  const generated = Object.entries(values).map(([key, value]) => key + "=" + value);
  const contents = [
    "# Generated from the local Supabase CLI. Do not commit this file.",
    ...retained,
    ...generated,
    "",
  ].join("\n");
  const temporaryPath = path + ".tmp";
  writeFileSync(temporaryPath, contents, { mode: 0o600 });
  renameSync(temporaryPath, path);
}

mergeEnvironmentFile(resolve(".env"), {
  SUPABASE_URL: supabaseUrl,
  SUPABASE_PUBLISHABLE_KEY: publishableKey,
  SUPABASE_SECRET_KEY: secretKey,
});

mergeEnvironmentFile(resolve("apps/customer-web/.env.local"), {
  NEXT_PUBLIC_API_URL: "http://localhost:4000",
  NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey,
});

process.stdout.write(
  "Local Supabase URL and keys were written to ignored environment files; secret values were not printed.\n",
);
