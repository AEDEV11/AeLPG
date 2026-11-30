function normalizeRepoDigest(value) {
  return value.replace(/^(?:docker\.io|index\.docker\.io)\//, "");
}

export function assertPinnedScannerImage({
  image,
  expectedRepository,
  expectedManifestDigest,
  expectedPlatform,
}) {
  const expectedRepoDigest = `${expectedRepository}@${expectedManifestDigest}`;
  const repoDigests = Array.isArray(image?.RepoDigests) ? image.RepoDigests : [];
  const platform = `${image?.Os ?? "unknown"}/${image?.Architecture ?? "unknown"}`;
  const hasExpectedManifest = repoDigests.some(
    (repoDigest) => normalizeRepoDigest(repoDigest) === expectedRepoDigest,
  );

  if (!hasExpectedManifest || platform !== expectedPlatform) {
    const actualDigests = repoDigests.map(normalizeRepoDigest).join(", ") || "none";
    throw new Error(
      `ClamAV image verification failed: expected ${expectedRepoDigest} for ${expectedPlatform}; ` +
        `received ${platform}, manifest digests ${actualDigests}, and image config ID ${image?.Id ?? "unknown"}.`,
    );
  }

  return {
    manifestDigest: expectedManifestDigest,
    imageConfigId: image.Id,
    platform,
  };
}
