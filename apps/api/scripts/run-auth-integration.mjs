import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createConnection } from "node:net";
import { resolve } from "node:path";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import dotenv from "dotenv";

dotenv.config({ path: resolve(process.cwd(), "../../.env") });

function assertLocalUrl(value, expectedUser, expectedPort) {
  if (!value) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "postgresql:" &&
      ["127.0.0.1", "localhost", "::1"].includes(url.hostname.replace(/^\[|\]$/g, "")) &&
      (url.port || "5432") === String(expectedPort) &&
      url.pathname === "/aelpg" &&
      decodeURIComponent(url.username) === expectedUser
    );
  } catch {
    return false;
  }
}

if (
  !assertLocalUrl(process.env.DATABASE_URL, "aelpg_app", 5432) ||
  !assertLocalUrl(process.env.DIRECT_DATABASE_URL, "aelpg", 5432)
) {
  throw new Error(
    "Auth integration refuses non-local database targets; set local aelpg/aelpg_app URLs first.",
  );
}

let supabaseUrl;
try {
  supabaseUrl = new URL(process.env.SUPABASE_URL ?? "");
} catch {
  throw new Error("Auth integration requires the local AeLPG Supabase URL.");
}
if (
  !["127.0.0.1", "localhost", "::1"].includes(supabaseUrl.hostname.replace(/^\[|\]$/g, "")) ||
  supabaseUrl.port !== "54421"
) {
  throw new Error("Auth integration requires the local AeLPG Supabase service on port 54421.");
}

const appUrl = new URL(process.env.APP_URL ?? "");
if (
  appUrl.protocol !== "http:" ||
  !["127.0.0.1", "localhost", "::1"].includes(appUrl.hostname.replace(/^\[|\]$/g, "")) ||
  appUrl.port !== "3000"
) {
  throw new Error("Auth integration email links must use the local application origin.");
}

const clamavHost = process.env.CLAMAV_HOST ?? "127.0.0.1";
const clamavPort = Number(process.env.CLAMAV_PORT ?? 3310);
if (
  !["127.0.0.1", "localhost", "::1"].includes(clamavHost) ||
  !Number.isInteger(clamavPort) ||
  clamavPort !== 3310 ||
  !(await canConnect(clamavHost, clamavPort))
) {
  throw new Error("Auth integration requires the real AeLPG ClamAV service on local port 3310.");
}

function canConnect(host, port) {
  return new Promise((resolveConnection) => {
    const socket = createConnection({ host, port, timeout: 1_500 });
    socket.setTimeout(1_500);
    const finish = (result) => {
      socket.destroy();
      resolveConnection(result);
    };
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
    socket.once("timeout", () => finish(false));
  });
}

let smtpHost = "127.0.0.1";
let smtpPort = 54425;
if (!(await canConnect(smtpHost, smtpPort))) {
  let containerAddress;
  try {
    containerAddress = execFileSync(
      "docker",
      [
        "inspect",
        "supabase_inbucket_aelpg",
        "--format",
        "{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}",
      ],
      { encoding: "utf8" },
    ).trim();
  } catch {
    throw new Error("The local Inbucket SMTP service is unavailable.");
  }
  const octets = containerAddress.split(".").map(Number);
  const isPrivateIpv4 =
    octets.length === 4 &&
    octets.every((octet) => Number.isInteger(octet) && octet >= 0 && octet <= 255) &&
    (octets[0] === 10 ||
      (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
      (octets[0] === 192 && octets[1] === 168));
  if (!isPrivateIpv4 || !(await canConnect(containerAddress, 1025))) {
    throw new Error("The local Inbucket SMTP service is unavailable.");
  }
  smtpHost = containerAddress;
  smtpPort = 1025;
}

const integrationEnvironment = {
  ...process.env,
  EMAIL_PROVIDER: "smtp",
  SMTP_HOST: smtpHost,
  SMTP_PORT: String(smtpPort),
  CLAMAV_HOST: clamavHost,
  CLAMAV_PORT: String(clamavPort),
  EMAIL_FROM: "no-reply@aelpg.local",
  NOTIFICATION_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
};

const port = Number(process.env.API_TEST_PORT ?? 4101);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("API_TEST_PORT must be a valid TCP port.");
}

const apiUrl = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ["dist/main.js"], {
  cwd: process.cwd(),
  env: { ...integrationEnvironment, API_PORT: String(port), NODE_ENV: "test" },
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
    env: { ...integrationEnvironment, API_TEST_URL: apiUrl },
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
