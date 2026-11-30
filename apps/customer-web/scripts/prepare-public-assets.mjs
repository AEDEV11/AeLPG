import { copyFile, lstat, mkdir, readFile, rm } from "node:fs/promises";
import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(scriptDirectory, "../../../");
const assetRoot = resolve(repositoryRoot, "assets");
const registryPath = resolve(repositoryRoot, "packages/assets/src/index.ts");
const publicAssets = resolve(scriptDirectory, "../public/assets");
const allowedCategories = new Set([
  "branding",
  "icons",
  "illustrations",
  "images",
  "marketing",
  "mobile",
  "pwa",
]);

const registry = await readFile(registryPath, "utf8");
const assetUrls = [...registry.matchAll(/["'](\/assets\/[^"']+)["']/g)].map((match) => match[1]);
const uniqueUrls = [...new Set(assetUrls)].sort();
if (uniqueUrls.length === 0)
  throw new Error("The shared asset registry contains no public assets.");

const files = uniqueUrls.map((url) => {
  const assetPath = url.slice("/assets/".length);
  const segments = assetPath.split("/");
  const source = resolve(assetRoot, assetPath);
  if (
    !allowedCategories.has(segments[0]) ||
    segments.some((segment) => !segment || segment === "." || segment === "..") ||
    segments.some((segment) => ["originals", "preview", "private-documents"].includes(segment)) ||
    !source.startsWith(`${assetRoot}${sep}`)
  ) {
    throw new Error(`Refusing to copy an asset outside the public registry: ${url}`);
  }
  return { url, source, destination: resolve(publicAssets, relative(assetRoot, source)) };
});

for (const file of files) {
  const sourceState = await lstat(file.source).catch(() => undefined);
  if (!sourceState?.isFile() || sourceState.isSymbolicLink()) {
    throw new Error(`The registered asset is missing or not a regular file: ${file.url}`);
  }
}

await rm(publicAssets, { recursive: true, force: true });
await mkdir(publicAssets, { recursive: true });
for (const file of files) {
  await mkdir(dirname(file.destination), { recursive: true });
  await copyFile(file.source, file.destination);
}

process.stdout.write(`Prepared ${files.length} registered public assets.\n`);
