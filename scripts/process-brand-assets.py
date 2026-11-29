#!/usr/bin/env python3
"""Create the reviewed AeLPG asset derivatives from preserved source artwork."""

from __future__ import annotations

import hashlib
import html
import json
import os
import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from xml.etree import ElementTree

from PIL import Image, ImageOps


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
ORIGINALS = ASSETS / "originals" / "elevencreative"
FLOW_ID = "FLZMwnBZwBD6eWQeq5nc"
NAVY = (15, 23, 42)
ORANGE = (194, 65, 12)
BLACK = (0, 0, 0)
WHITE = (255, 255, 255)


SOURCES: dict[str, dict[str, str]] = {
    "logo-concept-01": {"id": "l8vYn2hsr714Yrf5k9Q1", "path": "logos/logo-concept-01.png"},
    "logo-concept-02": {"id": "ZO5wtK0lDvzIPEn4toaa", "path": "logos/logo-concept-02.png"},
    "logo-concept-03": {"id": "CKIStKgqch8SmNu0Vkwj", "path": "logos/logo-concept-03.png"},
    "logo-concept-04": {"id": "uj0syYazxyCxVHhd3BRA", "path": "logos/logo-concept-04.png"},
    "brand-symbol-source": {"id": "h5zTac9ACYhedkS392W9", "path": "branding/brand-symbol.png"},
    "logo-variations-sheet": {"id": "hVUoyU1e3yQ4dWYcMcQH", "path": "branding/logo-variations-sheet.png"},
    "brand-guidelines": {"id": "UgFolz7gd7nhj3eLg3Zm", "path": "branding/brand-guidelines.png"},
    "app-icon-source": {"id": "9EYBthngG57rP2GWPA47", "path": "application/app-icon.png"},
    "ecosystem-icons-sheet": {"id": "os4zgRhuYjdY29hZCrwD", "path": "application/ecosystem-icons-sheet.png"},
    "splash-screen-source": {"id": "aJwUNrms1gdhkcgItH52", "path": "application/splash-screen.png"},
    "hero-homepage": {"id": "6lbKiDwp1hz4eoDyDhyo", "path": "website/hero-homepage.png"},
    "authentication-sheet": {"id": "OXMOVViZkOwOsAGaA3SP", "path": "illustrations/authentication-illustrations-sheet.png"},
    "lpg-icons-sheet": {"id": "8GT0GKr87jJlppzDYpy9", "path": "illustrations/lpg-icons-sheet.png"},
    "empty-states-sheet": {"id": "HWEDqfjPKLOOEkDFihM4", "path": "illustrations/empty-states-sheet.png"},
    "generic-cylinder": {"id": "IksG0iwE2Qm0IagGmO5Z", "path": "products/generic-lpg-cylinder.png"},
    "supplier-delivery-sheet": {"id": "0MmfNvhDA096VapxIIoR", "path": "illustrations/supplier-delivery-scenes-sheet.png"},
    "facebook-cover": {"id": "Med68ENlWictc64IbhTs", "path": "marketing/facebook-cover.png"},
    "supplier-recruitment": {"id": "uHBpVC0UpGLNvHFd1B5w", "path": "marketing/supplier-recruitment.png"},
    "customer-launch": {"id": "jdHS4lgr9Hlkb6ls7eXJ", "path": "marketing/customer-launch.png"},
}


AUTH_CROPS = (
    ("customer-login", "customer-login.webp", "Customer sign-in screen with a shield check."),
    ("customer-register", "customer-register.webp", "Customer registration screen with a Philippine customer."),
    ("supplier-register", "supplier-register.webp", "Illustrative supplier reviewing an LPG cylinder."),
    ("password-recovery", "password-recovery.webp", "Password recovery screen with a reset envelope."),
    ("email-verification", "email-verification.webp", "Email verification envelope with a check mark."),
    ("admin-login", "admin-login.webp", "Illustrative administration dashboard with a security shield."),
)

LPG_ICON_CROPS = (
    ("cylinder", "lpg-cylinder.png", "LPG cylinder with a flame mark."),
    ("filled-cylinder", "lpg-filled-cylinder.png", "LPG cylinder showing a filled level."),
    ("empty-cylinder", "lpg-empty-cylinder.png", "Empty LPG cylinder outline."),
    ("cylinder-exchange", "lpg-cylinder-exchange.png", "Two cylinders with exchange arrows."),
    ("cylinder-deposit", "lpg-cylinder-deposit.png", "Hand holding a peso symbol."),
    ("household", "lpg-household.png", "House with an LPG cylinder."),
    ("commercial", "lpg-commercial.png", "Storefront with an LPG cylinder."),
    ("regulator", "lpg-regulator.png", "Regulator and pressure gauge."),
    ("hose", "lpg-hose.png", "Coiled LPG hose with connectors."),
    ("storefront", "lpg-storefront.png", "LPG supplier storefront."),
    ("verified-supplier", "lpg-verified-supplier.png", "Shield with an LPG cylinder and verification check."),
    ("delivery-vehicle", "lpg-delivery-vehicle.png", "Delivery vehicle carrying an LPG cylinder."),
    ("warehouse", "lpg-warehouse.png", "Warehouse with LPG cylinders."),
    ("safety-inspection", "lpg-safety-inspection.png", "Checklist and shield for a safety inspection."),
    ("cylinder-return", "lpg-cylinder-return.png", "Cylinder with a return arrow."),
    ("scheduled-delivery", "lpg-scheduled-delivery.png", "Delivery vehicle with a scheduled date."),
)

EMPTY_STATE_CROPS = (
    ("empty-cart", "empty-cart.webp", "Shopping cart carrying a cylinder."),
    ("empty-orders", "empty-orders.webp", "Blank order checklist."),
    ("no-suppliers", "no-suppliers.webp", "Map pin on a folded map, representing supplier discovery."),
    ("no-search-results", "no-search-results.webp", "Magnifying glass representing search."),
    ("inventory-stock", "inventory-stock.webp", "Shelves stocked with LPG cylinders; not an out-of-stock illustration."),
    ("no-notifications", "no-notifications.webp", "Notification bell."),
    ("offline", "offline.webp", "Disconnected Wi-Fi indicator."),
    ("access-denied", "access-denied.webp", "Locked padlock with a restricted-access symbol."),
    ("not-found", "not-found.webp", "Map pin marked 404."),
    ("server-error", "server-error.webp", "Server stack with an alert symbol."),
    ("order-success", "order-success.webp", "Confirmation check mark."),
    ("delivery-completed", "delivery-completed.webp", "Delivery truck with a completion check."),
    ("payment-failed", "payment-failed.webp", "Payment card with a failure mark."),
    ("maintenance", "maintenance.webp", "Crossed tools representing maintenance."),
    ("verification-pending", "verification-pending.webp", "Document with a clock representing pending verification."),
)

SUPPLIER_SCENE_CROPS = (
    ("supplier-storefront", "supplier-storefront.webp", "Illustrative LPG supplier storefront; not a real AeLPG supplier."),
    ("supplier-dashboard", "supplier-dashboard.webp", "Illustrative supplier dashboard on a laptop."),
    ("delivery-service", "delivery-service.webp", "Illustrative delivery worker beside an LPG vehicle; not a real AeLPG employee."),
    ("household-customer", "household-customer.webp", "Illustrative household customer using a phone."),
    ("commercial-customer", "commercial-customer.webp", "Illustrative commercial customer using a tablet."),
    ("business-analytics", "business-analytics.webp", "Illustrative business analytics dashboard."),
)

APP_ICON_CROPS = (
    ("customer", "app-customer.png", "AeLPG Customer application icon."),
    ("partner", "app-partner.png", "AeLPG Partner application icon."),
    ("delivery", "app-delivery.png", "AeLPG Delivery application icon."),
    ("admin", "app-admin.png", "AeLPG Admin application icon."),
    ("business", "app-business.png", "AeLPG Business application icon."),
    ("insights", "app-insights.png", "AeLPG Insights application icon."),
)

SOURCE_ALT: dict[str, str] = {
    "logo-concept-01": "Horizontal AeLPG logo with a navy A-shaped LPG mark and orange flame.",
    "logo-concept-02": "AeLPG logo concept with an orange lowercase e and navy wordmark.",
    "logo-concept-03": "AeLPG logo concept with a large navy A-shaped LPG mark and orange flame.",
    "logo-concept-04": "AeLPG logo concept with a compact navy symbol and navy wordmark.",
    "brand-symbol-source": "Navy A-shaped LPG mark with a white cylinder cutout and orange flame.",
    "logo-variations-sheet": "Grid of AeLPG horizontal, stacked, symbol-only, white, black, and orange logo variants.",
    "brand-guidelines": "AeLPG brand guideline board with logo, palette, typography, iconography, and usage examples.",
    "app-icon-source": "White A-shaped LPG mark and orange flame on a navy application icon.",
    "ecosystem-icons-sheet": "Six AeLPG ecosystem application icons for customer, partner, delivery, admin, business, and insights.",
    "splash-screen-source": "AeLPG by AeDev logo centered on a navy mobile splash screen.",
    "hero-homepage": "AeLPG homepage poster with a delivery headline, mobile app, map marker, and LPG cylinder.",
    "authentication-sheet": "Six authentication illustrations for customer sign-in, registration, supplier review, recovery, email verification, and admin login.",
    "lpg-icons-sheet": "Sixteen navy and orange LPG service icons arranged in a 4×4 sheet.",
    "empty-states-sheet": "Fifteen navy and orange interface state illustrations arranged in a 5×3 sheet.",
    "generic-cylinder": "Generic gray LPG cylinder with valve on a light background.",
    "supplier-delivery-sheet": "Six generated illustrative scenes for supplier, dashboard, delivery, household, commercial, and analytics use; not real people or businesses.",
    "facebook-cover": "Wide generated AeLPG Facebook cover with brand and LPG imagery.",
    "supplier-recruitment": "Portrait generated AeLPG supplier recruitment artwork.",
    "customer-launch": "Portrait generated AeLPG customer launch artwork.",
}

PUBLIC_ASSET_CATEGORIES = ("branding", "icons", "illustrations", "images", "marketing", "mobile", "pwa")


def source_path(key: str) -> Path:
    return ORIGINALS / SOURCES[key]["path"]


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def ensure_parent(path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)


def alpha_from_white(image: Image.Image, *, threshold: int = 16) -> Image.Image:
    """Remove only the white matte, preserving transparent logo negative space."""
    rgba = image.convert("RGBA")
    output: list[tuple[int, int, int, int]] = []
    for red, green, blue, _ in rgba.get_flattened_data():
        orange = red > green * 1.22 and green > blue * 1.35 and red > 90
        target = ORANGE if orange else NAVY
        distance = max(255 - red, 255 - green, 255 - blue)
        if distance < threshold:
            output.append((0, 0, 0, 0))
            continue
        max_distance = max(255 - channel for channel in target)
        alpha = min(255, round(distance * 255 / max_distance))
        if alpha < 1:
            output.append((0, 0, 0, 0))
            continue
        unmatte = tuple(
            max(0, min(255, round((channel - 255 * (1 - alpha / 255)) / (alpha / 255))))
            for channel in (red, green, blue)
        )
        # Use the source color after unmatting so existing brand color variation remains intact.
        output.append((*unmatte, alpha))
    result = Image.new("RGBA", rgba.size)
    result.putdata(output)
    return result


def crop_alpha(image: Image.Image, padding_ratio: float = 0.0) -> Image.Image:
    alpha = image.getchannel("A")
    bbox = alpha.getbbox()
    if bbox is None:
        raise ValueError("transparent image contains no foreground pixels")
    cropped = image.crop(bbox)
    if padding_ratio <= 0:
        return cropped
    pad_x = round(cropped.width * padding_ratio)
    pad_y = round(cropped.height * padding_ratio)
    padded = Image.new("RGBA", (cropped.width + 2 * pad_x, cropped.height + 2 * pad_y), (0, 0, 0, 0))
    padded.alpha_composite(cropped, (pad_x, pad_y))
    return padded


def recolor_logo(image: Image.Image, dark_color: tuple[int, int, int] | None, accent_color: tuple[int, int, int] | None) -> Image.Image:
    output = Image.new("RGBA", image.size, (0, 0, 0, 0))
    new_pixels: list[tuple[int, int, int, int]] = []
    for red, green, blue, alpha in image.get_flattened_data():
        if alpha == 0:
            new_pixels.append((0, 0, 0, 0))
            continue
        is_orange = red > green * 1.22 and green > blue * 1.35 and red > 90
        target = accent_color if is_orange else dark_color
        if target is None:
            new_pixels.append((0, 0, 0, 0))
        else:
            new_pixels.append((*target, alpha))
    output.putdata(new_pixels)
    return output


def trim_layer(image: Image.Image, side: str) -> Image.Image:
    alpha = image.getchannel("A")
    width, height = image.size
    counts = [sum(1 for y in range(height) if alpha.getpixel((x, y)) > 24) for x in range(width)]
    candidates = range(round(width * 0.2), round(width * 0.62))
    empty_runs: list[tuple[int, int]] = []
    run_start: int | None = None
    for x in candidates:
        if counts[x] == 0 and run_start is None:
            run_start = x
        elif counts[x] > 0 and run_start is not None:
            empty_runs.append((run_start, x))
            run_start = None
    if run_start is not None:
        empty_runs.append((run_start, width))
    split = max(empty_runs, key=lambda run: run[1] - run[0])[0] if empty_runs else round(width * 0.32)
    region = (0, 0, split, height) if side == "symbol" else (split, 0, width, height)
    part = image.crop(region)
    bbox = part.getchannel("A").getbbox()
    if bbox is None:
        raise ValueError(f"could not isolate the logo {side}")
    return part.crop(bbox)


def make_vertical_logo(image: Image.Image) -> Image.Image:
    symbol = trim_layer(image, "symbol")
    wordmark = trim_layer(image, "wordmark")
    target_width = wordmark.width
    if symbol.width > target_width * 0.52:
        scale = (target_width * 0.52) / symbol.width
        symbol = symbol.resize((round(symbol.width * scale), round(symbol.height * scale)), Image.Resampling.LANCZOS)
    gap = round(max(symbol.height, wordmark.height) * 0.12)
    canvas_width = max(symbol.width, wordmark.width) + round(wordmark.width * 0.08)
    canvas_height = symbol.height + gap + wordmark.height
    canvas = Image.new("RGBA", (canvas_width, canvas_height), (0, 0, 0, 0))
    canvas.alpha_composite(symbol, ((canvas_width - symbol.width) // 2, 0))
    canvas.alpha_composite(wordmark, ((canvas_width - wordmark.width) // 2, symbol.height + gap))
    return canvas


def grid_cell(image: Image.Image, columns: int, rows: int, index: int) -> Image.Image:
    row, column = divmod(index, columns)
    left = round(column * image.width / columns)
    right = round((column + 1) * image.width / columns)
    top = round(row * image.height / rows)
    bottom = round((row + 1) * image.height / rows)
    return image.crop((left, top, right, bottom))


def save_png(image: Image.Image, relative: str, *, optimize: bool = True) -> Path:
    path = ASSETS / relative
    ensure_parent(path)
    image.save(path, format="PNG", optimize=optimize)
    return path


def save_webp(image: Image.Image, relative: str, *, quality: int = 86) -> Path:
    path = ASSETS / relative
    ensure_parent(path)
    image.save(path, format="WEBP", quality=quality, method=6, exact=True)
    return path


def raster_vector_variants(logo: Image.Image, symbol_source: Image.Image) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    primary = crop_alpha(logo)
    png_specs = (
        ("branding/aelpg/logo-primary.png", crop_alpha(primary, 0.08), "Primary full-color logo with clear space.", SOURCE_ALT["logo-concept-01"]),
        ("branding/aelpg/logo-horizontal.png", crop_alpha(logo, 0.14), "Horizontal full-color lockup with extended clear space.", SOURCE_ALT["logo-concept-01"]),
    )
    for relative, image, note, alt in png_specs:
        path = save_png(image, relative)
        results.append(record_processed(path.relative_to(ROOT).as_posix(), "branding", SOURCES["logo-concept-01"]["id"], source_path("logo-concept-01"), note, alt=alt, approval="pending-owner-review"))

    vertical = make_vertical_logo(primary)
    path = save_png(crop_alpha(vertical, 0.06), "branding/aelpg/logo-vertical.png")
    results.append(record_processed(path.relative_to(ROOT).as_posix(), "branding", SOURCES["logo-concept-01"]["id"], source_path("logo-concept-01"), "Symbol and wordmark stacked from the provisional master; geometry preserved proportionally.", alt=SOURCE_ALT["logo-concept-01"], approval="pending-owner-review"))

    dark = Image.new("RGBA", primary.size, (*WHITE, 255))
    dark.alpha_composite(primary)
    path = save_png(dark.convert("RGB"), "branding/aelpg/logo-dark.png")
    results.append(record_processed(path.relative_to(ROOT).as_posix(), "branding", SOURCES["logo-concept-01"]["id"], source_path("logo-concept-01"), "Full-color navy and orange logo on white background.", alt=SOURCE_ALT["logo-concept-01"], approval="pending-owner-review"))

    variants = (
        ("logo-light.png", WHITE, ORANGE, "White lockup with orange flame for dark surfaces."),
        ("logo-white.png", WHITE, WHITE, "Single-color white lockup for dark surfaces."),
        ("logo-black.png", BLACK, BLACK, "Single-color black lockup for light surfaces."),
        ("logo-orange.png", ORANGE, ORANGE, "Single-color orange lockup; use only where contrast remains sufficient."),
    )
    for filename, dark_color, accent_color, note in variants:
        image = recolor_logo(primary, dark_color, accent_color)
        path = save_png(crop_alpha(image, 0.08), f"branding/aelpg/{filename}")
        results.append(record_processed(path.relative_to(ROOT).as_posix(), "branding", SOURCES["logo-concept-01"]["id"], source_path("logo-concept-01"), note, alt=note, approval="pending-owner-review"))

    symbol = alpha_from_white(symbol_source)
    symbol = crop_alpha(symbol, 0.10)
    white_background = Image.new("RGBA", symbol.size, (*WHITE, 255))
    white_background.alpha_composite(symbol)
    path = save_png(white_background.convert("RGB"), "branding/aelpg/brand-symbol.png")
    results.append(record_processed(path.relative_to(ROOT).as_posix(), "branding", SOURCES["brand-symbol-source"]["id"], source_path("brand-symbol-source"), "Standalone symbol cropped with clear space on a white background.", alt=SOURCE_ALT["brand-symbol-source"], approval="pending-owner-review"))
    path = save_png(symbol, "branding/aelpg/brand-symbol-transparent.png")
    results.append(record_processed(path.relative_to(ROOT).as_posix(), "branding", SOURCES["brand-symbol-source"]["id"], source_path("brand-symbol-source"), "White matte removed; negative-space cylinder remains transparent by design.", alt=SOURCE_ALT["brand-symbol-source"], approval="pending-owner-review"))

    return results


def create_grid_assets() -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []

    ecosystem = Image.open(source_path("ecosystem-icons-sheet"))
    for index, (name, filename, alt) in enumerate(APP_ICON_CROPS):
        tile = grid_cell(ecosystem, 3, 2, index).resize((512, 512), Image.Resampling.LANCZOS)
        path = save_png(tile, f"icons/application/{filename}")
        results.append(record_processed(path.relative_to(ROOT).as_posix(), "application", SOURCES["ecosystem-icons-sheet"]["id"], source_path("ecosystem-icons-sheet"), f"Exact {index + 1} of 6 crop from the visually inspected 3×2 application icon sheet; exported 512×512.", alt=alt, approval="pending-owner-review", crop=f"3x2 grid cell index {index + 1}; no neighboring cell included."))

    auth_sheet = Image.open(source_path("authentication-sheet"))
    for index, (name, filename, alt) in enumerate(AUTH_CROPS):
        tile = grid_cell(auth_sheet, 3, 2, index)
        path = save_webp(tile, f"illustrations/authentication/{filename}")
        results.append(record_processed(path.relative_to(ROOT).as_posix(), "authentication", SOURCES["authentication-sheet"]["id"], source_path("authentication-sheet"), f"Exact {index + 1} of 6 crop from the visually inspected 3×2 authentication sheet, encoded as WebP.", alt=alt, approval="pending-owner-review", crop=f"3x2 grid cell index {index + 1}; exact cell bounds."))

    lpg_sheet = Image.open(source_path("lpg-icons-sheet"))
    for index, (name, filename, alt) in enumerate(LPG_ICON_CROPS):
        tile = grid_cell(lpg_sheet, 4, 4, index)
        icon = crop_alpha(alpha_from_white(tile), 0.08)
        icon.thumbnail((420, 420), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
        canvas.alpha_composite(icon, ((512 - icon.width) // 2, (512 - icon.height) // 2))
        path = save_png(canvas, f"icons/lpg/{filename}")
        results.append(record_processed(path.relative_to(ROOT).as_posix(), "lpg-icon", SOURCES["lpg-icons-sheet"]["id"], source_path("lpg-icons-sheet"), f"Exact {index + 1} of 16 icon crop from the visually inspected 4×4 sheet; white matte removed, transparent 512×512 PNG; PNG retained because the raster trace is not a trustworthy 24×24 Lucide-equivalent vector.", alt=alt, approval="pending-owner-review", crop=f"4x4 grid row {index // 4 + 1}, column {index % 4 + 1}; label meaning confirmed visually."))

    empty_sheet = Image.open(source_path("empty-states-sheet"))
    for index, (name, filename, alt) in enumerate(EMPTY_STATE_CROPS):
        tile = grid_cell(empty_sheet, 5, 3, index)
        path = save_webp(tile, f"illustrations/empty-states/{filename}")
        results.append(record_processed(path.relative_to(ROOT).as_posix(), "empty-state", SOURCES["empty-states-sheet"]["id"], source_path("empty-states-sheet"), f"Exact {index + 1} of 15 crop from the visually inspected 5×3 empty-state sheet, encoded as WebP.", alt=alt, approval="pending-owner-review", crop=f"5x3 grid cell index {index + 1}; exact cell bounds."))

    supplier_sheet = Image.open(source_path("supplier-delivery-sheet"))
    for index, (name, filename, alt) in enumerate(SUPPLIER_SCENE_CROPS):
        tile = grid_cell(supplier_sheet, 3, 2, index)
        destination = "delivery" if name == "delivery-service" else "business" if name in {"household-customer", "commercial-customer", "business-analytics"} else "suppliers"
        category = "delivery-illustration" if destination == "delivery" else "business-illustration" if destination == "business" else "supplier-illustration"
        path = save_webp(tile, f"illustrations/{destination}/{filename}")
        results.append(record_processed(path.relative_to(ROOT).as_posix(), category, SOURCES["supplier-delivery-sheet"]["id"], source_path("supplier-delivery-sheet"), f"Exact {index + 1} of 6 crop from the visually inspected 3×2 supplier/delivery scene sheet, encoded as WebP. Illustrative marketing artwork, not a real partner or employee.", alt=alt, approval="pending-owner-review", crop=f"3x2 grid cell index {index + 1}; exact cell bounds."))
    return results


def create_product_and_marketing() -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    product = Image.open(source_path("generic-cylinder"))
    path = save_webp(product, "images/products/generic-lpg-cylinder.webp")
    results.append(record_processed(path.relative_to(ROOT).as_posix(), "product-placeholder", SOURCES["generic-cylinder"]["id"], source_path("generic-cylinder"), "Generated generic cylinder placeholder optimized to WebP; not a specific supplier's product.", alt="Generic gray LPG cylinder with valve, isolated on a light background.", approval="pending-owner-review", visual_issue="Illustrative generated product, not a supplier catalog image."))

    marketing = (
        ("facebook-cover", "marketing/facebook/facebook-cover.webp", "Generated Facebook cover artwork."),
        ("supplier-recruitment", "marketing/recruitment/supplier-recruitment.webp", "Generated supplier recruitment artwork; not an endorsement or certification."),
        ("customer-launch", "marketing/launch/customer-launch.webp", "Generated customer launch artwork; ordering remains unavailable in the current app."),
    )
    for key, relative, note in marketing:
        source = Image.open(source_path(key))
        path = save_webp(source, relative, quality=88)
        results.append(record_processed(path.relative_to(ROOT).as_posix(), "marketing", SOURCES[key]["id"], source_path(key), note + " Optimized to WebP without enlarging the source.", alt=note, approval="pending-owner-review", visual_issue="Generated artwork; review embedded text and any plan-specific commercial-use terms before external publication."))

    splash = Image.open(source_path("splash-screen-source"))
    path = save_webp(splash, "mobile/splash-screens/splash-screen.webp", quality=88)
    results.append(record_processed(path.relative_to(ROOT).as_posix(), "mobile-splash", SOURCES["splash-screen-source"]["id"], source_path("splash-screen-source"), "Original 720×1280 splash artwork optimized to WebP without resizing.", alt="AeLPG by AeDev logo on a deep navy splash screen.", approval="pending-owner-review"))
    return results


def create_branding_references() -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    for key, relative, alt in (
        ("brand-guidelines", "branding/guidelines/brand-guidelines.webp", "Generated AeLPG visual guidelines reference sheet."),
        ("logo-variations-sheet", "branding/guidelines/logo-variations-sheet.webp", "Generated logo variations reference sheet."),
    ):
        source = Image.open(source_path(key))
        path = save_webp(source, relative, quality=88)
        results.append(record_processed(path.relative_to(ROOT).as_posix(), "brand-reference", SOURCES[key]["id"], source_path(key), "Full generated reference sheet optimized to WebP; original PNG remains preserved.", alt=alt, approval="pending-owner-review", visual_issue="Reference artwork only; concept 01 remains provisional pending owner approval."))
    return results


def create_hero_and_pwa(logo_symbol: Image.Image) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    hero = Image.open(source_path("hero-homepage"))
    hero_sizes = []
    for width in (640, 960, 1280, 1920):
        if width > hero.width:
            continue
        ratio = width / hero.width
        resized = hero.resize((width, round(hero.height * ratio)), Image.Resampling.LANCZOS)
        relative = f"images/hero/hero-homepage-{width}.webp"
        path = save_webp(resized, relative, quality=88)
        hero_sizes.append(resized.size)
        results.append(record_processed(path.relative_to(ROOT).as_posix(), "hero-image", SOURCES["hero-homepage"]["id"], source_path("hero-homepage"), f"Responsive {width}px WebP derivative of the 2048×1152 source, resized down only; original source is preserved.", alt="AeLPG delivery marketplace illustration with location discovery, mobile app, and an LPG cylinder.", approval="pending-owner-review"))
    path = save_webp(hero, "images/hero/hero-homepage.webp", quality=90)
    results.append(record_processed(path.relative_to(ROOT).as_posix(), "hero-image", SOURCES["hero-homepage"]["id"], source_path("hero-homepage"), "Full-resolution 2048×1152 source optimized to WebP; original PNG remains preserved.", alt="AeLPG delivery marketplace illustration with location discovery, mobile app, and an LPG cylinder.", approval="pending-owner-review"))

    # The source poster contains baked-in text on its left; the 44% crop keeps the complete location marker and device scene.
    crop_left = round(hero.width * 0.44)
    crop = hero.crop((crop_left, 0, hero.width, hero.height))
    path = save_webp(crop, "images/hero/hero-homepage-scene.webp", quality=88)
    results.append(record_processed(path.relative_to(ROOT).as_posix(), "hero-image-crop", SOURCES["hero-homepage"]["id"], source_path("hero-homepage"), "Right-side scene crop used on the homepage so embedded poster copy does not duplicate live HTML headings.", alt="Mobile app, location pin, delivery vehicle, and LPG cylinder illustration.", approval="pending-owner-review", crop=f"x={crop_left}px–2048px (44%–100%), y=0px–1152px of the original hero."))

    app_icon = Image.open(source_path("app-icon-source")).convert("RGBA")
    path = save_png(app_icon, "mobile/icons/app-icon-1024x1024.png")
    results.append(record_processed(path.relative_to(ROOT).as_posix(), "pwa-icon", SOURCES["app-icon-source"]["id"], source_path("app-icon-source"), "Original square generated app icon preserved at 1024×1024; source artwork already has a centered safe area.", alt="AeLPG white A symbol and orange flame on a navy square.", approval="pending-owner-review"))
    for size, name in ((180, "apple-touch-icon.png"), (192, "icon-192x192.png"), (512, "icon-512x512.png"), (512, "icon-maskable-512x512.png")):
        resized = app_icon.resize((size, size), Image.Resampling.LANCZOS)
        path = save_png(resized, f"pwa/{name}")
        note = "The centered artwork in the inspected source is within the 80% maskable safe area." if "maskable" in name else "Resized down from the 1024×1024 source with Lanczos resampling."
        results.append(record_processed(path.relative_to(ROOT).as_posix(), "pwa-icon", SOURCES["app-icon-source"]["id"], source_path("app-icon-source"), note, alt="AeLPG application icon.", approval="pending-owner-review"))

    symbol = crop_alpha(logo_symbol)
    foreground = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    contain = recolor_logo(symbol, WHITE, ORANGE)
    contain.thumbnail((800, 800), Image.Resampling.LANCZOS)
    foreground.alpha_composite(contain, ((1024 - contain.width) // 2, (1024 - contain.height) // 2))
    path = save_png(foreground, "pwa/android-adaptive-foreground.png")
    results.append(record_processed(path.relative_to(ROOT).as_posix(), "pwa-adaptive-foreground", SOURCES["brand-symbol-source"]["id"], source_path("brand-symbol-source"), "Transparent white symbol with orange flame, centered inside 78% of the 1024px canvas for Android adaptive icon safe area.", alt="White AeLPG symbol with orange flame on a transparent background.", approval="pending-owner-review"))

    background = Image.new("RGB", (1024, 1024), NAVY)
    path = save_png(background, "pwa/android-adaptive-background.png")
    results.append(record_processed(path.relative_to(ROOT).as_posix(), "pwa-adaptive-background", SOURCES["app-icon-source"]["id"], source_path("app-icon-source"), "Solid AeLPG deep-navy background color.", alt="Deep navy adaptive-icon background.", approval="pending-owner-review"))

    notification = recolor_logo(symbol, WHITE, WHITE)
    notification = crop_alpha(notification, 0.10)
    notification.thumbnail((96, 96), Image.Resampling.LANCZOS)
    icon_canvas = Image.new("RGBA", (96, 96), (0, 0, 0, 0))
    icon_canvas.alpha_composite(notification, ((96 - notification.width) // 2, (96 - notification.height) // 2))
    path = save_png(icon_canvas, "pwa/notification-icon.png")
    results.append(record_processed(path.relative_to(ROOT).as_posix(), "notification-icon", SOURCES["brand-symbol-source"]["id"], source_path("brand-symbol-source"), "White monochrome notification symbol on transparent background.", alt="AeLPG symbol.", approval="pending-owner-review"))

    favicon = Image.open(ASSETS / "branding/aelpg/brand-symbol-transparent.png").convert("RGBA")
    icon_sizes = []
    for size in (16, 32, 48):
        resized = ImageOps.contain(favicon, (size, size), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        canvas.alpha_composite(resized, ((size - resized.width) // 2, (size - resized.height) // 2))
        relative = f"pwa/favicon-{size}x{size}.png"
        path = save_png(canvas, relative)
        icon_sizes.append((size, size))
        results.append(record_processed(path.relative_to(ROOT).as_posix(), "favicon", SOURCES["brand-symbol-source"]["id"], source_path("brand-symbol-source"), f"Brand symbol reduced with Lanczos to {size}×{size}; no upscaling.", alt="AeLPG favicon.", approval="pending-owner-review"))
    ico_path = ASSETS / "pwa/favicon.ico"
    ensure_parent(ico_path)
    favicon_source = crop_alpha(logo_symbol)
    favicon_source.save(ico_path, format="ICO", sizes=[(16, 16), (32, 32), (48, 48)])
    results.append(record_processed(ico_path.relative_to(ROOT).as_posix(), "favicon", SOURCES["brand-symbol-source"]["id"], source_path("brand-symbol-source"), "ICO with 16, 32, and 48px representations derived from the transparent symbol PNGs.", alt="AeLPG favicon.", approval="pending-owner-review"))
    return results


def record_processed(
    relative: str,
    category: str,
    generation_id: str,
    original_path: Path,
    method: str,
    *,
    alt: str = "AeLPG generated brand artwork.",
    approval: str = "pending-owner-review",
    crop: str | None = None,
    visual_issue: str | None = None,
) -> dict[str, Any]:
    path = ROOT / relative
    representations: list[list[int]] | None = None
    if path.suffix.lower() == ".svg":
        svg_root = ElementTree.parse(path).getroot()
        view_box = svg_root.attrib.get("viewBox", "").split()
        if len(view_box) != 4:
            raise ValueError(f"SVG asset {relative} has no four-value viewBox")
        width, height = round(float(view_box[2])), round(float(view_box[3]))
        image_format = "SVG"
    elif path.suffix.lower() == ".ico":
        with Image.open(path) as image:
            sizes = sorted(image.ico.sizes()) if hasattr(image, "ico") else [image.size]
            representations = [[int(size[0]), int(size[1])] for size in sizes]
            width, height = max(representations, key=lambda size: size[0])
            image_format = "ICO"
    else:
        with Image.open(path) as image:
            image_format = image.format
            width, height = image.size
    result: dict[str, Any] = {
        "id": Path(relative).stem,
        "category": category,
        "generationId": generation_id,
        "sourceFlowId": FLOW_ID,
        "originalPath": original_path.relative_to(ROOT).as_posix(),
        "processedPath": relative,
        "fileSizeBytes": path.stat().st_size,
        "width": width,
        "height": height,
        "format": (image_format or path.suffix.lstrip(".")).lower(),
        "sha256": sha256(path),
        "processingMethod": method,
        "approvalStatus": approval,
        "licenseStatus": "pending-commercial-use-verification",
        "accessibilityDescription": alt,
        "knownVisualIssues": visual_issue,
        "status": "processed",
    }
    if crop:
        result["crop"] = crop
    if representations:
        result["representations"] = representations
    return result


def vector_asset_records() -> list[dict[str, Any]]:
    specs = (
        ("branding/aelpg/logo-primary.svg", "branding", "logo-concept-01", "Primary full-color logo; true path-only SVG traced from the transparent raster derivative."),
        ("branding/aelpg/logo-horizontal.svg", "branding", "logo-concept-01", "Horizontal full-color lockup; true path-only SVG traced from the transparent raster derivative."),
        ("branding/aelpg/logo-vertical.svg", "branding", "logo-concept-01", "Stacked logo; true path-only SVG traced from the transparent raster derivative."),
        ("branding/aelpg/logo-white.svg", "branding", "logo-concept-01", "White logo with orange flame for dark backgrounds; true path-only SVG."),
        ("branding/aelpg/logo-black.svg", "branding", "logo-concept-01", "Monochrome black logo for light backgrounds; true path-only SVG."),
        ("branding/aelpg/brand-symbol.svg", "branding", "brand-symbol-source", "Standalone brand symbol; true path-only SVG traced from the generated symbol raster."),
        ("branding/aelpg/favicon.svg", "application", "brand-symbol-source", "Path-only SVG favicon derived from the standalone brand symbol."),
    )
    results = []
    for relative, category, source_key, description in specs:
        results.append(
            record_processed(
                f"assets/{relative}",
                category,
                SOURCES[source_key]["id"],
                source_path(source_key),
                description + " Vectorized with pinned @visioncortex/vtracer; no embedded raster or external resource.",
                alt=description,
                approval="pending-owner-review",
                visual_issue="Raster-derived curve fitting; owner design review is required before treating the generated wordmark as the official master.",
            )
        )
    return results


def original_records() -> list[dict[str, Any]]:
    records: list[dict[str, Any]] = []
    for key, source in SOURCES.items():
        path = ORIGINALS / source["path"]
        with Image.open(path) as image:
            image_format = image.format
            width, height = image.size
        records.append(
            {
                "id": f"original-{key}",
                "category": Path(source["path"]).parent.name,
                "generationId": source["id"],
                "sourceFlowId": FLOW_ID,
                "originalPath": path.relative_to(ROOT).as_posix(),
                "processedPath": None,
                "fileSizeBytes": path.stat().st_size,
                "width": width,
                "height": height,
                "format": (image_format or path.suffix.lstrip(".")).lower(),
                "sha256": sha256(path),
                "processingMethod": "original ElevenCreative full-resolution PNG; preserved unchanged",
                "approvalStatus": "pending-owner-review",
                "licenseStatus": "pending-commercial-use-verification",
                "accessibilityDescription": SOURCE_ALT[key],
                "knownVisualIssues": "Generated image; this original is retained as the unmodified source.",
                "status": "downloaded",
            }
        )
    return records


def write_manifest(processed: list[dict[str, Any]]) -> list[dict[str, Any]]:
    missing = {
        "id": "out-of-stock",
        "category": "empty-state",
        "generationId": SOURCES["empty-states-sheet"]["id"],
        "sourceFlowId": FLOW_ID,
        "originalPath": source_path("empty-states-sheet").relative_to(ROOT).as_posix(),
        "processedPath": None,
        "fileSizeBytes": None,
        "width": None,
        "height": None,
        "format": None,
        "sha256": None,
        "processingMethod": None,
        "approvalStatus": "not-applicable",
        "licenseStatus": "not-applicable",
        "accessibilityDescription": "No matching illustration was found in the source sheet.",
        "knownVisualIssues": "The corresponding grid cell shows shelves full of cylinders. It is cataloged as inventory-stock.webp, not as out-of-stock.",
        "status": "omitted-mismatch",
        "crop": None,
    }
    records = original_records() + processed + [missing]
    manifest = {
        "project": "AeLPG",
        "parentBrand": "AeDev",
        "source": "ElevenCreative",
        "flowId": FLOW_ID,
        "flowName": "AeLPG by AeDev — Brand Asset Kit",
        "generatedAt": datetime.now(UTC).isoformat().replace("+00:00", "Z"),
        "assetCount": len(records),
        "originalAssetCount": len(SOURCES),
        "processedAssetCount": len(processed),
        "assets": records,
    }
    manifest_path = ASSETS / "ASSET_MANIFEST.json"
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return records


def create_asset_preview(records: list[dict[str, Any]]) -> None:
    categories = sorted({record["category"] for record in records})
    chunks = []
    for category in categories:
        cards = []
        for record in records:
            if record["category"] != category:
                continue
            relative = record.get("processedPath") or record.get("originalPath")
            image = ""
            if relative:
                local_path = relative.removeprefix("assets/")
                src = f"../{html.escape(local_path, quote=True)}"
                alt = html.escape(record.get("accessibilityDescription") or record["id"], quote=True)
                image = f'<img src="{src}" alt="{alt}" loading="lazy">'
            name = Path(relative or record["id"]).name
            dimensions = (
                f'{record["width"]} × {record["height"]}' if record.get("width") and record.get("height") else "not produced"
            )
            cards.append(
                "<article class=\"card\">"
                f'<div class="preview">{image or "<span class=\"missing\">No matching crop</span>"}</div>'
                f'<h3>{html.escape(name)}</h3>'
                f'<dl><dt>Dimensions</dt><dd>{dimensions}</dd>'
                f'<dt>Format</dt><dd>{html.escape(record.get("format") or "—")}</dd>'
                f'<dt>Processing</dt><dd>{html.escape(record.get("status") or "—")}</dd>'
                f'<dt>Approval</dt><dd>{html.escape(record.get("approvalStatus") or "—")}</dd></dl>'
                f'<p>{html.escape(record.get("accessibilityDescription") or record.get("knownVisualIssues") or "")}</p>'
                "</article>"
            )
        chunks.append(f'<section><h2>{html.escape(category.replace("-", " ").title())}</h2><div class="grid">{"".join(cards)}</div></section>')

    preview = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex,nofollow">
  <title>AeLPG asset preview</title>
  <style>
    :root { color-scheme: light; font-family: Inter, ui-sans-serif, system-ui, sans-serif; color: #0f172a; background: #f8fafc; }
    body { margin: 0; padding: clamp(1rem, 4vw, 3rem); }
    header { max-width: 70rem; margin: 0 auto 2rem; }
    h1, h2, h3 { font-family: Manrope, Inter, sans-serif; }
    h1 { font-size: clamp(2rem, 5vw, 3rem); margin: 0; }
    header p { color: #475569; line-height: 1.6; }
    section { max-width: 90rem; margin: 2rem auto; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr)); gap: 1rem; }
    .card { overflow: hidden; border: 1px solid #e2e8f0; border-radius: 1rem; background: white; padding: 1rem; }
    .preview { display: grid; min-height: 12rem; place-items: center; overflow: hidden; border-radius: .7rem; background: #f8fafc; }
    .preview img { display: block; max-width: 100%; max-height: 22rem; object-fit: contain; }
    .missing { color: #64748b; }
    h3 { overflow-wrap: anywhere; font-size: 1rem; }
    dl { display: grid; grid-template-columns: auto 1fr; gap: .35rem .75rem; font-size: .8rem; }
    dt { color: #64748b; }
    dd { margin: 0; }
    .notice { border-left: .25rem solid #c2410c; background: white; padding: .75rem 1rem; }
    @media (prefers-reduced-motion: reduce) { * { scroll-behavior: auto !important; } }
  </style>
</head>
<body>
  <header>
    <h1>AeLPG asset preview</h1>
    <p class="notice">Development-only gallery. Artwork is generated and remains pending owner review and commercial-use rights verification. It is not evidence of real suppliers, employees, certifications, or endorsements.</p>
    <p>Generated from the local asset manifest. Full-resolution originals remain under <code>assets/originals/elevencreative/</code>.</p>
  </header>
  CONTENT
</body>
</html>
""".replace("  CONTENT", "\n".join(chunks))
    target = ASSETS / "preview" / "index.html"
    ensure_parent(target)
    target.write_text(preview, encoding="utf-8")


def sync_customer_public_assets() -> None:
    """Expose only processed asset categories; originals and preview stay private to the repo tree."""
    public_root = ROOT / "apps/customer-web/public/assets"
    if public_root.is_symlink():
        raise RuntimeError("apps/customer-web/public/assets must be a directory, not a broad root-assets symlink")
    public_root.mkdir(parents=True, exist_ok=True)
    for category in PUBLIC_ASSET_CATEGORIES:
        target = ASSETS / category
        link = public_root / category
        if not target.is_dir():
            raise FileNotFoundError(f"Processed public asset category is missing: {target.relative_to(ROOT)}")
        if link.is_symlink():
            if link.resolve() != target.resolve():
                raise RuntimeError(f"Unexpected public asset symlink target: {link.relative_to(ROOT)}")
        elif link.exists():
            raise FileExistsError(f"Will not replace an existing public asset path: {link.relative_to(ROOT)}")
        else:
            link.symlink_to(os.path.relpath(target, link.parent), target_is_directory=True)

    protected_paths = ("originals", "preview", "ASSET_MANIFEST.json", "LICENSES.md", "README.md")
    exposed = [name for name in protected_paths if (public_root / name).exists() or (public_root / name).is_symlink()]
    if exposed:
        raise RuntimeError(f"Protected master assets must not be publicly linked: {exposed}")


def main() -> int:
    required_sources = [source_path(key) for key in SOURCES]
    missing = [path.relative_to(ROOT).as_posix() for path in required_sources if not path.is_file()]
    if missing:
        print(json.dumps({"error": "Missing original source assets", "missing": missing}, indent=2))
        return 2

    logo_source = Image.open(source_path("logo-concept-01"))
    logo = crop_alpha(alpha_from_white(logo_source), 0.0)
    symbol_source = Image.open(source_path("brand-symbol-source"))
    symbol = alpha_from_white(symbol_source)

    processed = []
    processed.extend(raster_vector_variants(logo, symbol_source))
    processed.extend(create_grid_assets())
    processed.extend(create_branding_references())
    processed.extend(create_product_and_marketing())
    processed.extend(create_hero_and_pwa(symbol))
    subprocess.run(["node", "scripts/vectorize-brand-assets.mjs"], cwd=ROOT, check=True)
    processed.extend(vector_asset_records())
    records = write_manifest(processed)
    create_asset_preview(records)
    sync_customer_public_assets()
    print(json.dumps({"originals": len(SOURCES), "processed": len(processed), "manifest": "assets/ASSET_MANIFEST.json"}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
