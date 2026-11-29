#!/usr/bin/env python3
"""Download the existing AeLPG ElevenCreative generations from fresh MCP URLs."""

from __future__ import annotations

import hashlib
import json
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from PIL import Image, UnidentifiedImageError


ROOT = Path(__file__).resolve().parents[1]
FLOW_ID = "FLZMwnBZwBD6eWQeq5nc"


@dataclass(frozen=True)
class ExpectedAsset:
    generation_id: str
    filename: str
    category: str

    @property
    def relative_path(self) -> Path:
        return Path("assets/originals/elevencreative") / self.category / self.filename


EXPECTED_ASSETS = (
    ExpectedAsset("l8vYn2hsr714Yrf5k9Q1", "logo-concept-01.png", "logos"),
    ExpectedAsset("ZO5wtK0lDvzIPEn4toaa", "logo-concept-02.png", "logos"),
    ExpectedAsset("CKIStKgqch8SmNu0Vkwj", "logo-concept-03.png", "logos"),
    ExpectedAsset("uj0syYazxyCxVHhd3BRA", "logo-concept-04.png", "logos"),
    ExpectedAsset("h5zTac9ACYhedkS392W9", "brand-symbol.png", "branding"),
    ExpectedAsset("hVUoyU1e3yQ4dWYcMcQH", "logo-variations-sheet.png", "branding"),
    ExpectedAsset("UgFolz7gd7nhj3eLg3Zm", "brand-guidelines.png", "branding"),
    ExpectedAsset("9EYBthngG57rP2GWPA47", "app-icon.png", "application"),
    ExpectedAsset("os4zgRhuYjdY29hZCrwD", "ecosystem-icons-sheet.png", "application"),
    ExpectedAsset("aJwUNrms1gdhkcgItH52", "splash-screen.png", "application"),
    ExpectedAsset("6lbKiDwp1hz4eoDyDhyo", "hero-homepage.png", "website"),
    ExpectedAsset("OXMOVViZkOwOsAGaA3SP", "authentication-illustrations-sheet.png", "illustrations"),
    ExpectedAsset("8GT0GKr87jJlppzDYpy9", "lpg-icons-sheet.png", "illustrations"),
    ExpectedAsset("HWEDqfjPKLOOEkDFihM4", "empty-states-sheet.png", "illustrations"),
    ExpectedAsset("IksG0iwE2Qm0IagGmO5Z", "generic-lpg-cylinder.png", "products"),
    ExpectedAsset("0MmfNvhDA096VapxIIoR", "supplier-delivery-scenes-sheet.png", "illustrations"),
    ExpectedAsset("Med68ENlWictc64IbhTs", "facebook-cover.png", "marketing"),
    ExpectedAsset("uHBpVC0UpGLNvHFd1B5w", "supplier-recruitment.png", "marketing"),
    ExpectedAsset("jdHS4lgr9Hlkb6ls7eXJ", "customer-launch.png", "marketing"),
)


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as file:
        for chunk in iter(lambda: file.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def read_input() -> dict[str, Any]:
    terminal_settings = None
    if sys.stdin.isatty():
        import termios

        descriptor = sys.stdin.fileno()
        terminal_settings = termios.tcgetattr(descriptor)
        hidden_settings = terminal_settings.copy()
        hidden_settings[3] &= ~termios.ECHO
        termios.tcsetattr(descriptor, termios.TCSANOW, hidden_settings)
    try:
        value = json.load(sys.stdin)
    except json.JSONDecodeError as error:
        raise SystemExit(f"Input must be JSON from creative_get_generations: {error}") from error
    finally:
        if terminal_settings is not None:
            termios.tcsetattr(sys.stdin.fileno(), termios.TCSANOW, terminal_settings)
    if not isinstance(value, dict):
        raise SystemExit("Input must be one creative_get_generations response object.")
    return value


def download_one(record: ExpectedAsset, generation: dict[str, Any]) -> dict[str, Any]:
    if generation.get("status") != "completed":
        raise ValueError(f"generation status is {generation.get('status')!r}, not completed")
    if generation.get("modality") != "image":
        raise ValueError(f"generation modality is {generation.get('modality')!r}, not image")
    url = generation.get("full_res_url")
    if not isinstance(url, str) or not url.startswith("https://"):
        raise ValueError("fresh full_res_url is missing or is not HTTPS")

    target = ROOT / record.relative_path
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists():
        with Image.open(target) as image:
            image.verify()
        with Image.open(target) as image:
            width, height = image.size
            image_format = image.format
        if image_format != "PNG":
            raise ValueError(f"existing original has actual format {image_format!r}, expected PNG")
        return {
            "generation_id": record.generation_id,
            "path": record.relative_path.as_posix(),
            "status": "preserved-existing",
            "width": width,
            "height": height,
            "bytes": target.stat().st_size,
            "sha256": sha256_file(target),
        }

    request = Request(url, headers={"User-Agent": "AeLPG-asset-retrieval/1.0"})
    temporary_path: Path | None = None
    try:
        with urlopen(request, timeout=60) as response:
            status_code = response.status
            content_type = response.headers.get_content_type().lower()
            payload = response.read()
        if not 200 <= status_code < 300:
            raise ValueError(f"HTTP response status was {status_code}")
        if content_type != "image/png":
            raise ValueError(f"content type was {content_type!r}, expected 'image/png'")
        if not payload.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValueError("response does not have a PNG file signature")

        with tempfile.NamedTemporaryFile(dir=target.parent, suffix=".download", delete=False) as temp:
            temporary_path = Path(temp.name)
            temp.write(payload)
        with Image.open(temporary_path) as image:
            image.verify()
        with Image.open(temporary_path) as image:
            width, height = image.size
            image_format = image.format
        if image_format != "PNG":
            raise ValueError(f"decoded image format was {image_format!r}, expected PNG")
        temporary_path.replace(target)
        temporary_path = None
        return {
            "generation_id": record.generation_id,
            "path": record.relative_path.as_posix(),
            "status": "downloaded",
            "http_status": status_code,
            "content_type": content_type,
            "width": width,
            "height": height,
            "bytes": target.stat().st_size,
            "sha256": sha256_file(target),
        }
    except HTTPError as error:
        raise ValueError(f"HTTP response status was {error.code}") from error
    except URLError as error:
        raise ValueError(f"download failed: {error.reason}") from error
    except UnidentifiedImageError as error:
        raise ValueError("response could not be decoded as an image") from error
    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)


def main() -> int:
    payload = read_input()
    if payload.get("flow_id") != FLOW_ID:
        print(json.dumps({"error": "flow_id did not match the approved AeLPG brand asset flow"}))
        return 2

    generations = payload.get("generations")
    if not isinstance(generations, list):
        print(json.dumps({"error": "response did not contain a generations array"}))
        return 2
    by_id = {
        record.get("generation_id"): record
        for record in generations
        if isinstance(record, dict) and isinstance(record.get("generation_id"), str)
    }

    results: list[dict[str, Any]] = []
    for expected in EXPECTED_ASSETS:
        generation = by_id.get(expected.generation_id)
        if generation is None:
            results.append(
                {
                    "generation_id": expected.generation_id,
                    "path": expected.relative_path.as_posix(),
                    "status": "failed",
                    "error": "generation missing from MCP response",
                }
            )
            continue
        try:
            results.append(download_one(expected, generation))
        except (OSError, ValueError) as error:
            results.append(
                {
                    "generation_id": expected.generation_id,
                    "path": expected.relative_path.as_posix(),
                    "status": "failed",
                    "error": str(error),
                }
            )

    print(json.dumps({"expected": len(EXPECTED_ASSETS), "results": results}, indent=2))
    return 1 if any(item["status"] == "failed" for item in results) else 0


if __name__ == "__main__":
    raise SystemExit(main())
