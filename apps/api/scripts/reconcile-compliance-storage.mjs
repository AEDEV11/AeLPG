import assert from "node:assert/strict";
import dotenv from "dotenv";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { AelpgDatabase } from "@aelpg/database";
import { environmentSchema } from "@aelpg/validation";

dotenv.config({ path: resolve(process.cwd(), ".env") });
const environment = environmentSchema.parse(process.env);
const databaseUrl = new URL(environment.DIRECT_DATABASE_URL);
const storageUrl = new URL(environment.SUPABASE_URL);
assert(
  ["127.0.0.1", "localhost", "::1"].includes(databaseUrl.hostname) &&
    databaseUrl.port === "5432" &&
    databaseUrl.pathname === "/aelpg" &&
    databaseUrl.username === "aelpg",
  "Refusing storage reconciliation outside the local AeLPG application database.",
);
assert(
  ["127.0.0.1", "localhost", "::1"].includes(storageUrl.hostname) && storageUrl.port === "54421",
  "Refusing storage reconciliation outside local AeLPG Supabase.",
);
assert(environment.SUPABASE_SECRET_KEY, "A local Supabase service key is required.");

const storage = createClient(environment.SUPABASE_URL, environment.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
}).storage.from("supplier-compliance");
const database = new AelpgDatabase(environment.DIRECT_DATABASE_URL);
const storageObjects = new Map();

async function listPrefix(prefix, depth = 0) {
  if (depth > 4) throw new Error("Storage quarantine hierarchy exceeded the expected depth.");
  let offset = 0;
  while (offset < 100_000) {
    const { data, error } = await storage.list(prefix, {
      limit: 100,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    if (error) throw new Error("Private compliance storage listing failed.");
    for (const entry of data ?? []) {
      if (!entry.name || entry.name === "." || entry.name === "..") continue;
      const key = `${prefix}/${entry.name}`;
      if (entry.id === null) {
        await listPrefix(key, depth + 1);
      } else {
        storageObjects.set(key, entry.created_at ?? null);
      }
    }
    if ((data?.length ?? 0) < 100) return;
    offset += 100;
  }
  throw new Error("Private compliance storage listing exceeded the safety limit.");
}

try {
  await listPrefix("quarantine");
  const documentRows = await database.client.$queryRawUnsafe(
    "SELECT storage_key FROM public.compliance_documents WHERE storage_key LIKE 'quarantine/%'",
  );
  const registeredKeys = new Set(documentRows.map((row) => row.storage_key));
  const now = Date.now();
  let staleOrphans = 0;
  let recentOrphans = 0;
  let unknownAgeOrphans = 0;
  for (const [key, createdAt] of storageObjects) {
    if (registeredKeys.has(key)) continue;
    const createdAtMs = createdAt ? Date.parse(createdAt) : Number.NaN;
    if (!Number.isFinite(createdAtMs)) unknownAgeOrphans += 1;
    else if (now - createdAtMs >= 24 * 60 * 60 * 1000) staleOrphans += 1;
    else recentOrphans += 1;
  }
  let missingObjects = 0;
  for (const key of registeredKeys) {
    if (!storageObjects.has(key)) missingObjects += 1;
  }

  process.stdout.write(
    JSON.stringify(
      {
        mode: "read-only",
        bucket: "supplier-compliance",
        quarantinedObjects: storageObjects.size,
        registeredDocuments: registeredKeys.size,
        unregisteredOlderThan24Hours: staleOrphans,
        unregisteredYoungerThan24Hours: recentOrphans,
        unregisteredAgeUnknown: unknownAgeOrphans,
        registeredDocumentsWithoutObject: missingObjects,
        deletedObjects: 0,
      },
      null,
      2,
    ) + "\n",
  );
  if (staleOrphans || missingObjects) process.exitCode = 1;
} finally {
  await database.disconnect();
}
