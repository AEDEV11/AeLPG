#!/usr/bin/env python3
"""Create and integrity-check the actual AeLPG generated asset archive."""

from __future__ import annotations

import hashlib
import json
import re
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = ROOT / "exports" / "AeLPG-Brand-Assets.zip"
SENSITIVE_TEXT = re.compile(
    r"(?:expires=|signature=|x-amz-|x-goog-|oobCode=|bearer\s+[A-Za-z0-9._-]+|"
    r"(?:api[_-]?key|access[_-]?token|refresh[_-]?token|sb_secret)\s*[:=])",
    re.IGNORECASE,
)
INCLUDED_PATHS = (
    "assets",
    "docs/ASSET_REGISTRY.md",
    "docs/DESIGN_SYSTEM.md",
    "scripts/download-elevencreative-assets.py",
    "scripts/process-brand-assets.py",
    "scripts/vectorize-brand-assets.mjs",
    "scripts/validate-assets.py",
    "scripts/package-brand-assets.py",
    "scripts/requirements-assets.txt",
    "packages/assets/package.json",
    "packages/assets/tsconfig.json",
    "packages/assets/src/index.ts",
    "packages/ui/package.json",
    "packages/ui/tsconfig.json",
    "packages/ui/src/index.ts",
    "packages/ui/src/components.tsx",
    "packages/ui/src/styles.css",
)


def collect_files() -> list[Path]:
    paths: list[Path] = []
    for relative in INCLUDED_PATHS:
        source = ROOT / relative
        if source.is_dir():
            paths.extend(path for path in source.rglob("*") if path.is_file())
        elif source.is_file():
            paths.append(source)
        else:
            raise FileNotFoundError(f"Required archive input is missing: {relative}")
    return sorted(set(paths))


def check_sensitive_text(archive: zipfile.ZipFile) -> list[str]:
    violations = []
    text_suffixes = {".json", ".md", ".html", ".py", ".mjs", ".ts", ".css", ".txt"}
    for member in archive.namelist():
        if member.startswith("scripts/"):
            continue
        if Path(member).suffix.lower() not in text_suffixes:
            continue
        content = archive.read(member).decode("utf-8", errors="ignore")
        if SENSITIVE_TEXT.search(content):
            violations.append(member)
    return violations


def main() -> int:
    validator = subprocess.run(
        [sys.executable, "scripts/validate-assets.py"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    if validator.returncode != 0:
        print(validator.stdout)
        print(json.dumps({"error": "Asset validation failed; archive not created."}, indent=2))
        return validator.returncode

    manifest: dict[str, Any] = json.loads((ROOT / "assets/ASSET_MANIFEST.json").read_text(encoding="utf-8"))
    files = collect_files()
    if any(path.name == ".env" or path.name.startswith(".env.") for path in files):
        print(json.dumps({"error": "Environment files are not allowed in the asset archive."}, indent=2))
        return 2

    ARCHIVE.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(ARCHIVE, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for path in files:
            archive.write(path, path.relative_to(ROOT).as_posix())

    with zipfile.ZipFile(ARCHIVE, "r") as archive:
        corrupt_member = archive.testzip()
        unsafe_members = [name for name in archive.namelist() if name.startswith("/") or ".." in Path(name).parts]
        sensitive_members = check_sensitive_text(archive)
        if corrupt_member or unsafe_members or sensitive_members:
            print(
                json.dumps(
                    {
                        "error": "Archive integrity or content check failed.",
                        "corruptMember": corrupt_member,
                        "unsafeMembers": unsafe_members,
                        "sensitiveTextMembers": sensitive_members,
                    },
                    indent=2,
                )
            )
            return 1
        names = archive.namelist()

        with tempfile.TemporaryDirectory(prefix="aelpg-assets-verify-") as temporary:
            archive.extractall(temporary)
            extracted = Path(temporary)
            for name in names:
                if not (extracted / name).is_file():
                    print(json.dumps({"error": f"Archive member failed extraction: {name}"}, indent=2))
                    return 1

    original_paths = [name for name in names if name.startswith("assets/originals/elevencreative/")]
    processed_records = [record for record in manifest["assets"] if record.get("status") == "processed"]
    result = {
        "archive": ARCHIVE.relative_to(ROOT).as_posix(),
        "archiveBytes": ARCHIVE.stat().st_size,
        "archiveSha256": hashlib.sha256(ARCHIVE.read_bytes()).hexdigest(),
        "fileCount": len(names),
        "originalImageCount": len(original_paths),
        "processedAssetCount": len(processed_records),
        "missingAssets": [
            {"id": record.get("id"), "status": record.get("status"), "reason": record.get("knownVisualIssues")}
            for record in manifest["assets"]
            if record.get("status") == "omitted-mismatch"
        ],
        "archiveIntegrity": "passed: ZIP CRC and extraction checks succeeded",
    }
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
