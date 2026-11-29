import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const port = Number(process.env.API_TEST_PORT ?? 4101);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("API_TEST_PORT must be a valid TCP port.");
}

const apiUrl = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ["dist/main.js"], {
  cwd: process.cwd(),
  env: { ...process.env, API_PORT: String(port), NODE_ENV: "test" },
  stdio: ["ignore", "pipe", "pipe"],
});
let serverExited = false;
let serverLog = "";
const captureServerLog = (chunk) => {
  serverLog = `${serverLog}${chunk}`.slice(-12_000);
};
server.stdout.on("data", captureServerLog);
server.stderr.on("data", captureServerLog);
server.once("exit", () => {
  serverExited = true;
});

try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (serverExited)
      throw new Error("The isolated integration API process exited before readiness.");
    try {
      const response = await fetch(`${apiUrl}/health/ready`, { signal: AbortSignal.timeout(1000) });
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      // The isolated API process is still starting; this check has a fixed deadline.
    }
    await delay(500);
  }
  if (!ready)
    throw new Error("The isolated integration API did not become ready within 30 seconds.");

  const integrationProcess = spawn(process.execPath, ["scripts/verify-auth-local.mjs"], {
    cwd: process.cwd(),
    env: { ...process.env, API_TEST_URL: apiUrl },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const integration = await new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let settled = false;
    const timeout = setTimeout(() => {
      if (!settled) integrationProcess.kill("SIGTERM");
    }, 180_000);
    integrationProcess.stdout.on("data", (chunk) => {
      stdout = `${stdout}${chunk}`.slice(-2_000_000);
    });
    integrationProcess.stderr.on("data", (chunk) => {
      stderr = `${stderr}${chunk}`.slice(-2_000_000);
    });
    integrationProcess.once("error", (error) => {
      settled = true;
      clearTimeout(timeout);
      resolve({ status: null, error, stdout, stderr });
    });
    integrationProcess.once("exit", (status, signal) => {
      settled = true;
      clearTimeout(timeout);
      resolve({ status, signal, stdout, stderr });
    });
  });
  if (integration.stdout) process.stdout.write(integration.stdout);
  if (integration.stderr) process.stderr.write(integration.stderr);
  if (integration.error || integration.status !== 0) {
    const safeLog = serverLog
      .replace(/eyJ[A-Za-z0-9._-]+/g, "[redacted-jwt]")
      .replace(/sb_(secret|publishable)_[A-Za-z0-9_-]+/g, "[redacted-key]")
      .replace(/postgres(?:ql)?:\/\/[^\s]+/g, "[redacted-database-url]");
    if (safeLog.trim())
      process.stderr.write(`Isolated API diagnostics:\n${safeLog.slice(-6000)}\n`);
    throw new Error("The local provider integration checks failed.");
  }
} finally {
  if (!serverExited) {
    server.kill("SIGTERM");
    await Promise.race([new Promise((resolve) => server.once("exit", resolve)), delay(5000)]);
    if (!serverExited) server.kill("SIGKILL");
  }
}
