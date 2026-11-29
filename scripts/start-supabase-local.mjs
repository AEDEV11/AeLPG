import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const networkName = "aelpg-auth-local";
const loopbackOption = "com.docker.network.bridge.host_binding_ipv4";
const inspection = spawnSync(
  "docker",
  ["network", "inspect", networkName, "--format", "{{json .Options}}"],
  { encoding: "utf8" },
);

if (inspection.error) {
  throw new Error("Docker is required to start the local Supabase Auth stack.");
}

if (inspection.status === 0) {
  let options;
  try {
    options = JSON.parse(inspection.stdout.trim() || "{}");
  } catch {
    throw new Error("Could not verify the local Auth Docker network binding.");
  }
  if (options?.[loopbackOption] !== "127.0.0.1") {
    throw new Error("The existing aelpg-auth-local network is not bound to loopback.");
  }
} else {
  const created = spawnSync(
    "docker",
    [
      "network",
      "create",
      "--driver",
      "bridge",
      "--opt",
      loopbackOption + "=127.0.0.1",
      networkName,
    ],
    { encoding: "utf8" },
  );
  if (created.status !== 0) {
    throw new Error("Could not create the loopback-only local Auth Docker network.");
  }
}

const started = spawnSync(
  "supabase",
  [
    "start",
    "--network-id",
    networkName,
    "--exclude",
    "storage-api,realtime,imgproxy,studio,edge-runtime,logflare,vector,supavisor",
  ],
  {
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
  },
);

if (started.error || started.status !== 0) {
  const logPath = join(tmpdir(), "aelpg-supabase-start.log");
  writeFileSync(logPath, String(started.stdout ?? "") + String(started.stderr ?? ""), {
    mode: 0o600,
  });
  process.stderr.write(
    "Supabase CLI failed to start (exit " +
      String(started.status ?? "unknown") +
      "). Private diagnostics were saved to " +
      logPath +
      ".\n",
  );
  process.exitCode = 1;
} else {
  process.stdout.write(
    "Local Supabase Auth is running on the configured loopback ports. " +
      "Run pnpm auth:local:env to write local keys to ignored environment files.\n",
  );
}
