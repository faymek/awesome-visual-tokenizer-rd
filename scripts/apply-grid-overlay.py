#!/usr/bin/env python3
"""Draw a visible 8x8 grid over the unmodified landing-page illustration."""

from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image, ImageDraw


GRID_SIZE = 8


def apply_grid_overlay(source: Path, destination: Path, size: int) -> None:
    image = Image.open(source).convert("RGBA")
    width, height = image.size
    if width != height:
        raise ValueError(f"Expected a square source image, got {width}x{height}")
    if size % GRID_SIZE:
        raise ValueError(f"Output size must be divisible by {GRID_SIZE}, got {size}")
    if width != size:
        image = image.resize((size, size), Image.Resampling.LANCZOS)

    overlay = Image.new("RGBA", image.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    cell_size = size // GRID_SIZE

    for index in range(1, GRID_SIZE):
        position = index * cell_size
        # A pale under-stroke keeps the grid legible over dark foliage; the
        # fine ink stroke preserves the restrained editorial style.
        draw.line((position, 0, position, size), fill=(244, 241, 232, 150), width=4)
        draw.line((0, position, size, position), fill=(244, 241, 232, 150), width=4)
        draw.line((position, 0, position, size), fill=(23, 23, 19, 145), width=2)
        draw.line((0, position, size, position), fill=(23, 23, 19, 145), width=2)

    output = Image.alpha_composite(image, overlay).convert("RGB")
    destination.parent.mkdir(parents=True, exist_ok=True)
    output.save(destination, format="PNG", optimize=True)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--size", type=int, default=1024)
    args = parser.parse_args()
    apply_grid_overlay(args.source, args.destination, args.size)


if __name__ == "__main__":
    main()
