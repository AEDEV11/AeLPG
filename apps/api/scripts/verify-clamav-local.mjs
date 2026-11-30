import assert from "node:assert/strict";
import dotenv from "dotenv";
import { resolve } from "node:path";
import { ComplianceMalwareScannerService } from "../dist/suppliers/compliance-malware-scanner.service.js";

dotenv.config({ path: resolve(process.cwd(), "../../.env") });
process.env.CLAMAV_HOST ??= "127.0.0.1";
process.env.CLAMAV_PORT ??= "3310";
if (!["127.0.0.1", "localhost", "::1"].includes(process.env.CLAMAV_HOST)) {
  throw new Error("Real scanner verification is restricted to a local loopback endpoint.");
}

const scanner = new ComplianceMalwareScannerService();
assert.equal(await scanner.ping(), true, "local ClamAV daemon must answer PING");

const fixtures = [
  ["synthetic PDF", "application/pdf", Buffer.from("%PDF-1.7\nlocal test fixture\n%%EOF\n")],
  ["synthetic JPEG", "image/jpeg", Buffer.from([0xff, 0xd8, 0xff, 0xd9])],
  ["synthetic PNG", "image/png", Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0])],
];

for (const [name, , bytes] of fixtures) {
  assert.equal(await scanner.scan(bytes), "CLEAN", `${name} must scan clean`);
  process.stdout.write(`${name}: CLEAN\n`);
}

// The standard EICAR test pattern is harmless test content. Keep it in memory and
// outside the application upload allowlist; this verifies the scanner boundary only.
const eicar = Buffer.from(
  "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*",
  "ascii",
);
assert.equal(await scanner.scan(eicar), "INFECTED", "ClamAV must detect the EICAR test pattern");
process.stdout.write("EICAR scanner-boundary fixture: INFECTED\n");
