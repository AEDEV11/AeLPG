import { execFileSync } from "node:child_process";
import { assertPinnedScannerImage } from "./scanner-image-identity.mjs";

const composeFile = "docker-compose.scanner.yml";
const project = "aelpg-scanner";
const upstreamRepository = "clamav/clamav";
const upstreamImage =
  "docker.io/clamav/clamav:1.5.5_base-debian13-slim@sha256:ef1f3c00021476174e1218ee50b19b5b5c958296525d5e63fc053c9381fff0da";
const verifiedManifestDigest =
  "sha256:ef1f3c00021476174e1218ee50b19b5b5c958296525d5e63fc053c9381fff0da";
const localImage = "aelpg/clamav-local:1.5.5-ef1f3c000214";

function run(command, args, options = {}) {
  return execFileSync(command, args, { stdio: "inherit", ...options });
}

function inspectImage(reference) {
  return JSON.parse(
    execFileSync("docker", ["image", "inspect", reference, "--format", "{{json .}}"], {
      encoding: "utf8",
    }),
  );
}

function compose(args) {
  run("docker", ["compose", "-f", composeFile, "-p", project, ...args]);
}

function pullAndVerifyImage() {
  run("docker", ["pull", "--platform=linux/amd64", upstreamImage]);
  const image = inspectImage(upstreamImage);
  const verified = assertPinnedScannerImage({
    image,
    expectedRepository: upstreamRepository,
    expectedManifestDigest: verifiedManifestDigest,
    expectedPlatform: "linux/amd64",
  });
  process.stdout.write(
    `Verified ClamAV manifest ${verified.manifestDigest} for ${verified.platform}; image config ID ${verified.imageConfigId}.\n`,
  );
}

const action = process.argv[2];
if (action === "verify") {
  pullAndVerifyImage();
} else if (action === "start") {
  pullAndVerifyImage();
  run("docker", ["image", "tag", upstreamImage, localImage]);
  // Do not let API integration tests race ClamAV's first signature load.
  compose(["up", "-d", "--wait", "--wait-timeout", "1200", "clamav"]);
} else if (action === "status") {
  compose(["ps"]);
} else if (action === "stop") {
  compose(["stop", "clamav"]);
} else {
  throw new Error("Usage: node scripts/scanner-local.mjs <verify|start|status|stop>");
}
