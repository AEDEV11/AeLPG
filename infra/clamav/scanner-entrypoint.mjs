import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createConnection } from "node:net";

const scannerHost = "127.0.0.1";
const scannerPort = 3310;
const healthPort = Number(process.env.PORT ?? 8080);
if (!Number.isInteger(healthPort) || healthPort < 1 || healthPort > 65535) {
  throw new Error("PORT must be a valid TCP port.");
}

function pingScanner() {
  return new Promise((resolve) => {
    const socket = createConnection({ host: scannerHost, port: scannerPort });
    let settled = false;
    let response = "";
    const finish = (healthy) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      socket.destroy();
      resolve(healthy);
    };
    const timeout = setTimeout(() => finish(false), 1_500);
    socket.once("connect", () => socket.write("zPING\0"));
    socket.on("data", (chunk) => {
      response += chunk.toString("utf8");
      if (response.includes("\0") || response.includes("\n")) finish(response.includes("PONG"));
    });
    socket.once("error", () => finish(false));
    socket.once("close", () => finish(false));
  });
}

const scannerInit = spawn("/init-unprivileged", [], { stdio: "inherit" });
let stopping = false;
const server = createServer(async (request, response) => {
  const path = new URL(request.url ?? "/", "http://localhost").pathname;
  if (request.method !== "GET" || path !== "/health/ready") {
    response.writeHead(404, { "Cache-Control": "no-store", "Content-Length": "0" }).end();
    return;
  }
  const healthy = await pingScanner();
  response
    .writeHead(healthy ? 200 : 503, { "Cache-Control": "no-store", "Content-Length": "0" })
    .end();
});

server.listen(healthPort, "0.0.0.0");
scannerInit.once("error", (error) => {
  process.stderr.write(`ClamAV startup failed: ${error.message}\n`);
  process.exitCode = 1;
  server.close();
});
scannerInit.once("exit", (code) => {
  if (!stopping) {
    process.exitCode = code && code > 0 ? code : 1;
    server.close();
  }
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    stopping = true;
    server.close();
    scannerInit.kill(signal);
    setTimeout(() => scannerInit.kill("SIGKILL"), 55_000).unref();
  });
}
