import assert from "node:assert/strict";
import test from "node:test";
import { assertPinnedScannerImage } from "./scanner-image-identity.mjs";

const manifestDigest = `sha256:${"a".repeat(64)}`;
const baseImage = {
  Id: `sha256:${"b".repeat(64)}`,
  Os: "linux",
  Architecture: "amd64",
  RepoDigests: [`clamav/clamav@${manifestDigest}`],
};

test("verifies the repository manifest separately from the platform image config ID", () => {
  const result = assertPinnedScannerImage({
    image: baseImage,
    expectedRepository: "clamav/clamav",
    expectedManifestDigest: manifestDigest,
    expectedPlatform: "linux/amd64",
  });

  assert.equal(result.manifestDigest, manifestDigest);
  assert.equal(result.imageConfigId, baseImage.Id);
  assert.notEqual(result.imageConfigId, result.manifestDigest);
});

test("accepts Docker Hub's fully qualified repository digest", () => {
  assert.doesNotThrow(() =>
    assertPinnedScannerImage({
      image: { ...baseImage, RepoDigests: [`docker.io/clamav/clamav@${manifestDigest}`] },
      expectedRepository: "clamav/clamav",
      expectedManifestDigest: manifestDigest,
      expectedPlatform: "linux/amd64",
    }),
  );
});

test("rejects an image with a different repository manifest", () => {
  assert.throws(
    () =>
      assertPinnedScannerImage({
        image: { ...baseImage, RepoDigests: [`clamav/clamav@sha256:${"c".repeat(64)}`] },
        expectedRepository: "clamav/clamav",
        expectedManifestDigest: manifestDigest,
        expectedPlatform: "linux/amd64",
      }),
    /expected clamav\/clamav@/,
  );
});

test("rejects a manifest for the wrong platform", () => {
  assert.throws(
    () =>
      assertPinnedScannerImage({
        image: { ...baseImage, Architecture: "arm64" },
        expectedRepository: "clamav/clamav",
        expectedManifestDigest: manifestDigest,
        expectedPlatform: "linux/amd64",
      }),
    /received linux\/arm64/,
  );
});
