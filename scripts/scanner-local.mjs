import { execFileSync } from "node:child_process";

const composeFile = "docker-compose.scanner.yml";
const project = "aelpg-scanner";
const upstreamImage = "docker.io/clamav/clamav:1.5.5_base-debian13-slim";
const verifiedImageId = "sha256:523277ba4a20c7b854babe0dbe9ca92d771d3119fc96f71b0b31e34d37924b15";
const localImage = "aelpg/clamav-local:1.5.5-523277ba4a20";

function run(command, args, options = {}) {
  return execFileSync(command, args, { stdio: "inherit", ...options });
}

function inspectImage(reference) {
  return execFileSync("docker", ["image", "inspect", reference, "--format", "{{.Id}}"], {
    encoding: "utf8",
  }).trim();
}

function compose(args) {
  run("docker", ["compose", "-f", composeFile, "-p", project, ...args]);
}

const action = process.argv[2];
if (action === "start") {
  run("docker", ["pull", "--platform=linux/amd64", upstreamImage]);
  const actualImageId = inspectImage(upstreamImage);
  if (actualImageId !== verifiedImageId) {
    throw new Error(
      `ClamAV image digest changed; expected ${verifiedImageId}, received ${actualImageId}. Review the new official image before updating the pin.`,
    );
  }
  run("docker", ["image", "tag", upstreamImage, localImage]);
  // Do not let API integration tests race ClamAV's first signature load.
  compose(["up", "-d", "--wait", "--wait-timeout", "1200", "clamav"]);
} else if (action === "status") {
  compose(["ps"]);
} else if (action === "stop") {
  compose(["stop", "clamav"]);
} else {
  throw new Error("Usage: node scripts/scanner-local.mjs <start|status|stop>");
}
