#!/usr/bin/env python3
"""Validate AeLPG asset files, their registry paths, and the generated manifest."""

from __future__ import annotations

import hashlib
import json
import re
import sys
from pathlib import Path
from typing import Any
from xml.etree import ElementTree

from PIL import Image, UnidentifiedImageError


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
MANIFEST_PATH = ASSETS / "ASSET_MANIFEST.json"
EXPECTED_GENERATIONS = {
    "l8vYn2hsr714Yrf5k9Q1",
    "ZO5wtK0lDvzIPEn4toaa",
    "CKIStKgqch8SmNu0Vkwj",
    "uj0syYazxyCxVHhd3BRA",
    "h5zTac9ACYhedkS392W9",
    "hVUoyU1e3yQ4dWYcMcQH",
    "UgFolz7gd7nhj3eLg3Zm",
    "9EYBthngG57rP2GWPA47",
    "os4zgRhuYjdY29hZCrwD",
    "aJwUNrms1gdhkcgItH52",
    "6lbKiDwp1hz4eoDyDhyo",
    "OXMOVViZkOwOsAGaA3SP",
    "8GT0GKr87jJlppzDYpy9",
    "HWEDqfjPKLOOEkDFihM4",
    "IksG0iwE2Qm0IagGmO5Z",
    "0MmfNvhDA096VapxIIoR",
    "Med68ENlWictc64IbhTs",
    "uHBpVC0UpGLNvHFd1B5w",
    "jdHS4lgr9Hlkb6ls7eXJ",
}
SENSITIVE_TEXT = re.compile(
    r"(?:expires=|signature=|x-amz-|x-goog-|oobCode=|bearer\s+[A-Za-z0-9._-]+|"
    r"(?:api[_-]?key|access[_-]?token|refresh[_-]?token|sb_secret)\s*[:=])",
    re.IGNORECASE,
)
SVG_FORBIDDEN = re.compile(r"<\s*(?:script|image|foreignObject)\b|\bon[a-z]+\s*=|javascript:|data:image/", re.I)
EXPECTED_DIMENSIONS = {
    "assets/pwa/favicon-16x16.png": (16, 16),
    "assets/pwa/favicon-32x32.png": (32, 32),
    "assets/pwa/favicon-48x48.png": (48, 48),
    "assets/pwa/apple-touch-icon.png": (180, 180),
    "assets/pwa/icon-192x192.png": (192, 192),
    "assets/pwa/icon-512x512.png": (512, 512),
    "assets/pwa/icon-maskable-512x512.png": (512, 512),
    "assets/mobile/icons/app-icon-1024x1024.png": (1024, 1024),
    "assets/pwa/android-adaptive-foreground.png": (1024, 1024),
    "assets/pwa/android-adaptive-background.png": (1024, 1024),
    "assets/pwa/notification-icon.png": (96, 96),
}
ALLOWED_DUPLICATES = {
    frozenset(
        {
            "assets/pwa/icon-512x512.png",
            "assets/pwa/icon-maskable-512x512.png",
        }
    ): "The generated square icon already fits the maskable safe area, so the same master raster is used for both PWA roles.",
}


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def safe_svg(path: Path, errors: list[str]) -> tuple[int, int] | None:
    text = path.read_text(encoding="utf-8")
    if SVG_FORBIDDEN.search(text):
        errors.append(f"Unsafe SVG content in {path.relative_to(ROOT)}")
    if re.search(r"(?:href|xlink:href)\s*=\s*[\"']\s*(?:https?:|//|data:)", text, re.I):
        errors.append(f"External or embedded SVG reference in {path.relative_to(ROOT)}")
    try:
        root = ElementTree.fromstring(text)
    except ElementTree.ParseError as error:
        errors.append(f"Invalid SVG XML in {path.relative_to(ROOT)}: {error}")
        return None
    if not root.tag.endswith("svg"):
        errors.append(f"SVG root element missing in {path.relative_to(ROOT)}")
        return None
    view_box = root.attrib.get("viewBox", "").split()
    if len(view_box) != 4:
        errors.append(f"SVG viewBox missing or malformed in {path.relative_to(ROOT)}")
        return None
    try:
        width = round(float(view_box[2]))
        height = round(float(view_box[3]))
    except ValueError:
        errors.append(f"SVG viewBox dimensions are invalid in {path.relative_to(ROOT)}")
        return None
    allowed_tags = {"svg", "title", "g", "path"}
    for element in root.iter():
        local_tag = element.tag.rsplit("}", 1)[-1]
        if local_tag not in allowed_tags:
            errors.append(f"Unexpected SVG element <{local_tag}> in {path.relative_to(ROOT)}")
            break
        if local_tag == "path" and not element.attrib.get("d"):
            errors.append(f"SVG path has no geometry in {path.relative_to(ROOT)}")
            break
    if not any(element.tag.rsplit("}", 1)[-1] == "path" for element in root.iter()):
        errors.append(f"SVG contains no vector paths: {path.relative_to(ROOT)}")
    return (width, height)


def validate_image(path: Path, expected_format: str, errors: list[str]) -> tuple[int, int] | None:
    try:
        with Image.open(path) as image:
            actual_format = (image.format or "").upper()
            size = image.size
            image.verify()
    except (OSError, UnidentifiedImageError) as error:
        errors.append(f"Image failed to decode: {path.relative_to(ROOT)} ({error})")
        return None
    if actual_format != expected_format.upper():
        errors.append(
            f"Extension/content mismatch: {path.relative_to(ROOT)} is {actual_format}, expected {expected_format.upper()}"
        )
    return size


def validate_assets() -> dict[str, Any]:
    errors: list[str] = []
    warnings: list[str] = []
    if not MANIFEST_PATH.is_file():
        return {"passed": False, "errors": ["assets/ASSET_MANIFEST.json is missing"], "warnings": []}
    raw_manifest = MANIFEST_PATH.read_text(encoding="utf-8")
    if SENSITIVE_TEXT.search(raw_manifest):
        errors.append("Asset manifest contains a signed URL, token, or credential-like value")
    try:
        manifest = json.loads(raw_manifest)
    except json.JSONDecodeError as error:
        return {"passed": False, "errors": [f"Asset manifest is invalid JSON: {error}"], "warnings": []}

    records = manifest.get("assets")
    if not isinstance(records, list):
        return {"passed": False, "errors": ["Asset manifest has no assets array"], "warnings": []}
    originals = [record for record in records if record.get("status") == "downloaded"]
    original_ids = {record.get("generationId") for record in originals}
    if len(originals) != 19:
        errors.append(f"Expected 19 downloaded originals, found {len(originals)}")
    if original_ids != EXPECTED_GENERATIONS:
        missing_ids = sorted(EXPECTED_GENERATIONS - original_ids)
        extra_ids = sorted(original_ids - EXPECTED_GENERATIONS)
        errors.append(f"Original generation registry mismatch; missing={missing_ids}, extra={extra_ids}")

    files_seen: dict[str, dict[str, Any]] = {}
    hash_paths: dict[str, list[str]] = {}
    for record in records:
        if record.get("status") == "omitted-mismatch":
            warnings.append(f"Expected asset omitted after visual review: {record.get('id')}")
            continue
        relative = record.get("processedPath") or record.get("originalPath")
        if not relative:
            continue
        path = ROOT / relative
        if not path.is_file():
            errors.append(f"Manifest path does not resolve to a file: {relative}")
            continue
        if path.stat().st_size == 0:
            errors.append(f"Zero-byte asset: {relative}")
            continue
        digest = sha256(path)
        files_seen[relative] = record
        hash_paths.setdefault(digest, []).append(relative)
        if record.get("sha256") != digest:
            errors.append(f"Manifest checksum does not match file: {relative}")
        if record.get("fileSizeBytes") != path.stat().st_size:
            errors.append(f"Manifest file size does not match file: {relative}")

        suffix = path.suffix.lower()
        if suffix == ".svg":
            actual_dimensions = safe_svg(path, errors)
            actual_format = "svg"
        else:
            expected_format = {".png": "PNG", ".webp": "WEBP", ".ico": "ICO"}.get(suffix)
            if expected_format is None:
                errors.append(f"Unexpected asset extension: {relative}")
                continue
            actual_dimensions = validate_image(path, expected_format, errors)
            actual_format = expected_format.lower()
        if record.get("format") != actual_format:
            errors.append(f"Manifest format does not match extension: {relative}")
        if suffix != ".ico" and actual_dimensions and record.get("width") and record.get("height"):
            if tuple(actual_dimensions) != (record["width"], record["height"]):
                errors.append(f"Manifest dimensions do not match file: {relative}")

    for digest, paths in hash_paths.items():
        if len(paths) > 1:
            path_set = frozenset(paths)
            if path_set not in ALLOWED_DUPLICATES:
                warnings.append(f"Duplicate asset bytes require review: {', '.join(sorted(paths))}")

    for relative, dimensions in EXPECTED_DIMENSIONS.items():
        path = ROOT / relative
        if not path.is_file():
            errors.append(f"Required PWA asset is missing: {relative}")
            continue
        if path.suffix == ".png":
            try:
                with Image.open(path) as image:
                    if image.size != dimensions:
                        errors.append(f"Required dimension mismatch for {relative}: {image.size}, expected {dimensions}")
            except (OSError, UnidentifiedImageError) as error:
                errors.append(f"PWA asset failed to decode: {relative} ({error})")

    maskable_path = ROOT / "assets/pwa/icon-maskable-512x512.png"
    if maskable_path.is_file():
        try:
            with Image.open(maskable_path) as image:
                rgb = image.convert("RGB")
                background = rgb.getpixel((0, 0))
                foreground = Image.new("L", rgb.size, 0)
                foreground.putdata(
                    [
                        255
                        if max(abs(red - background[0]), abs(green - background[1]), abs(blue - background[2])) > 50
                        else 0
                        for red, green, blue in rgb.get_flattened_data()
                    ]
                )
                bbox = foreground.getbbox()
            if bbox is None or bbox[0] < 51 or bbox[1] < 51 or bbox[2] > 461 or bbox[3] > 461:
                errors.append(f"Maskable icon foreground falls outside the centered 80% safe area: {bbox}")
        except (OSError, UnidentifiedImageError) as error:
            errors.append(f"Unable to validate maskable icon safe area: {error}")

    public_root = ROOT / "apps/customer-web/public/assets"
    expected_public_assets: set[str] = set()
    actual_public_assets: set[str] = set()
    if not public_root.exists():
        errors.append("Customer web public asset path apps/customer-web/public/assets does not resolve")
    elif public_root.is_symlink():
        errors.append("Customer web public/assets must not expose the full master asset tree")
    else:
        for protected in ("originals", "preview", "ASSET_MANIFEST.json", "LICENSES.md", "README.md"):
            path = public_root / protected
            if path.exists() or path.is_symlink():
                errors.append(f"Protected master asset path is exposed under Customer Web public assets: {protected}")
        for path in public_root.rglob("*"):
            if path.is_symlink():
                errors.append(f"Customer public assets must be regular files, not symlinks: {path.relative_to(public_root)}")
            elif path.is_file():
                actual_public_assets.add(path.relative_to(public_root).as_posix())

    registry_path = ROOT / "packages/assets/src/index.ts"
    if not registry_path.is_file():
        errors.append("Shared TypeScript asset registry is missing")
    else:
        registry = registry_path.read_text(encoding="utf-8")
        for url_path in re.findall(r"[\"'](/assets/[^\"']+)[\"']", registry):
            relative = url_path.removeprefix("/assets/")
            canonical = ASSETS / relative
            public_path = ROOT / "apps/customer-web/public" / url_path.lstrip("/")
            expected_public_assets.add(relative)
            if not canonical.is_file():
                errors.append(f"Registry path does not resolve to canonical asset: {url_path}")
            if not public_path.is_file() or public_path.is_symlink():
                errors.append(f"Registry path is not served by customer web: {url_path}")
            elif canonical.is_file() and sha256(canonical) != sha256(public_path):
                errors.append(f"Customer public asset differs from canonical processed asset: {url_path}")

        unregistered_assets = sorted(actual_public_assets - expected_public_assets)
        missing_assets = sorted(expected_public_assets - actual_public_assets)
        if unregistered_assets:
            errors.append(f"Unregistered files are exposed in Customer public assets: {unregistered_assets}")
        if missing_assets:
            errors.append(f"Registered assets are missing from Customer public assets: {missing_assets}")

    frontend_extensions = {".ts", ".tsx", ".js", ".jsx", ".css", ".json"}
    app_root = ROOT / "apps/customer-web"
    for source in app_root.rglob("*"):
        if not source.is_file() or source.suffix not in frontend_extensions or "node_modules" in source.parts or ".next" in source.parts:
            continue
        content = source.read_text(encoding="utf-8", errors="ignore")
        for url_path in re.findall(r"[\"'](/assets/[^\"'?#]+)", content):
            if ":" in url_path or "*" in url_path:
                continue
            if not (app_root / "public" / url_path.lstrip("/")).is_file():
                errors.append(f"Broken frontend asset reference in {source.relative_to(ROOT)}: {url_path}")

    preview_path = ASSETS / "preview/index.html"
    if not preview_path.is_file():
        errors.append("Development asset preview is missing")
    else:
        html_text = preview_path.read_text(encoding="utf-8")
        if SENSITIVE_TEXT.search(html_text):
            errors.append("Asset preview contains a signed URL, token, or credential-like value")
        for src in re.findall(r'<img\s+src="([^"]+)"', html_text):
            if src.startswith(("http:", "https:", "data:")):
                errors.append(f"Preview uses a non-local image source: {src}")
            elif not (preview_path.parent / src).resolve().is_file():
                errors.append(f"Preview image does not resolve: {src}")

    missing = [record.get("id") for record in records if record.get("status") == "omitted-mismatch"]
    return {
        "passed": not errors,
        "originalCount": len(originals),
        "processedCount": sum(record.get("status") == "processed" for record in records),
        "manifestRecordCount": len(records),
        "missingByVisualReview": missing,
        "validatedFileCount": len(files_seen),
        "errors": errors,
        "warnings": warnings,
    }


def main() -> int:
    result = validate_assets()
    print(json.dumps(result, indent=2))
    return 0 if result["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
