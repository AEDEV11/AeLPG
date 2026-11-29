import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);
const vtracer = require("@visioncortex/vtracer");
const root = resolve(import.meta.dirname, "..");

const palette = {
  color: ["#0F172A", "#C2410C"],
  light: ["#FFFFFF", "#C2410C"],
  black: ["#000000"],
};

const jobs = [
  [
    "branding/aelpg/logo-primary.png",
    "branding/aelpg/logo-primary.svg",
    palette.color,
    "AeLPG primary logo",
  ],
  [
    "branding/aelpg/logo-horizontal.png",
    "branding/aelpg/logo-horizontal.svg",
    palette.color,
    "AeLPG horizontal logo",
  ],
  [
    "branding/aelpg/logo-vertical.png",
    "branding/aelpg/logo-vertical.svg",
    palette.color,
    "AeLPG stacked logo",
  ],
  [
    "branding/aelpg/logo-light.png",
    "branding/aelpg/logo-white.svg",
    palette.light,
    "AeLPG white logo for dark backgrounds",
  ],
  [
    "branding/aelpg/logo-black.png",
    "branding/aelpg/logo-black.svg",
    palette.black,
    "AeLPG monochrome black logo",
  ],
  [
    "branding/aelpg/brand-symbol-transparent.png",
    "branding/aelpg/brand-symbol.svg",
    palette.color,
    "AeLPG brand symbol",
  ],
  [
    "branding/aelpg/brand-symbol-transparent.png",
    "branding/aelpg/favicon.svg",
    palette.color,
    "AeLPG favicon",
  ],
];

function escapeXml(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

for (const [input, output, colors, title] of jobs) {
  const source = resolve(root, "assets", input);
  const destination = resolve(root, "assets", output);
  vtracer.convertFileSync(source, destination, {
    mode: "spline",
    hierarchical: "cutout",
    palette: colors,
    maxColors: colors.length,
    simplify: 1.5,
    pathPrecision: 2,
    optimize: 2,
    filterSpeckle: 4,
  });

  let svg = readFileSync(destination, "utf8");
  svg = svg.replace(/<\?xml[^>]*>\s*/i, "").replace(/<!--[^]*?-->\s*/g, "");
  const rootMatch = svg.match(/<svg\b([^>]*)>/i);
  if (
    !rootMatch ||
    /<\s*(script|image|foreignObject)\b|\bon[a-z]+\s*=|javascript:|(?:href|xlink:href)\s*=\s*["']\s*https?:/i.test(
      svg,
    )
  ) {
    throw new Error(`Vectorizer output for ${output} is not a safe, path-only SVG.`);
  }
  const titleName = title.replaceAll(" ", "");
  const dimensions = [...rootMatch[1].matchAll(/(width|height)="([0-9.]+)"/g)];
  const width = dimensions.find(([, name]) => name === "width")?.[2];
  const height = dimensions.find(([, name]) => name === "height")?.[2];
  if (!width || !height)
    throw new Error(`Vectorizer output for ${output} has no intrinsic dimensions.`);
  const accessibleRoot = `<svg${rootMatch[1]} viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="${titleName}">`;
  const accessibleSvg = svg.replace(
    rootMatch[0],
    `${accessibleRoot}<title id="${titleName}">${escapeXml(title)}</title>`,
  );
  writeFileSync(destination, accessibleSvg, "utf8");
}

process.stdout.write(`${jobs.length} path-only SVG assets vectorized and passed safety checks.\n`);
