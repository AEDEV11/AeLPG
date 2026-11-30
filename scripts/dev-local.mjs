import { spawn } from "node:child_process";

function isLocalRuntimeDatabase(value) {
  if (!value) return false;

  try {
    const url = new URL(value);
    return (
      url.protocol === "postgresql:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname) &&
      (url.port || "5432") === "5432" &&
      url.pathname === "/aelpg" &&
      decodeURIComponent(url.username) === "aelpg_app"
    );
  } catch {
    return false;
  }
}

if (!isLocalRuntimeDatabase(process.env.DATABASE_URL)) {
  process.stderr.write(
    "Refusing local development: DATABASE_URL must target loopback database aelpg as aelpg_app.\n",
  );
  process.exit(1);
}

if (process.argv.includes("--check-only")) {
  process.stdout.write("Local development database target verified.\n");
  process.exit(0);
}

const turbo = spawn("turbo", ["run", "dev", "--parallel"], {
  cwd: process.cwd(),
  detached: process.platform !== "win32",
  env: process.env,
  stdio: "inherit",
});

function stopTurboTree(signal) {
  if (!turbo.pid) return;
  if (process.platform === "win32") {
    turbo.kill(signal);
    return;
  }
  try {
    process.kill(-turbo.pid, signal);
  } catch {
    turbo.kill(signal);
  }
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => stopTurboTree(signal));
}

turbo.on("error", (error) => {
  process.stderr.write(`Could not start the local development tasks: ${error.message}\n`);
  process.exitCode = 1;
});

turbo.on("exit", (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
