"""Makes a small picture that repeats four times as large and sharp, on this computer, with nothing but numpy: a small network of
32 layers (Real-ESRGAN's general model, BSD-3-Clause, data/sharpen). The picture is read as a tile, so no seam comes in."""

from __future__ import annotations

import functools
import hashlib
import os
import re
import struct
import threading
import zlib
from pathlib import Path

import numpy as np

from app.core import config

DATA = Path(__file__).resolve().parent.parent / "data" / "sharpen" / "weights.npy"
TIMES = 4
WIDE = 64
DEEP = 32
SIDE_MIN, SIDE_MAX = 16, 256
KEEP = 60
NAME = re.compile(r"^[a-z0-9_-]{1,80}\.[0-9a-f]{16}(\.relief)?\.png\Z")
GRAIN = 0.02
RELIEF = 0.5
STEEP = 1.2
EVEN = 0.45
LOW = ".relief.png"
VERSION = b"1"
_one = threading.Lock()


class SharpenProblem(ValueError):
    pass


@functools.cache
def _layers() -> list[tuple[np.ndarray, np.ndarray, np.ndarray | None]]:
    """Weights, bias and slope of each layer; the last has no slope."""
    flat = np.load(DATA).astype(np.float32)
    at = 0

    def take(*shape: int) -> np.ndarray:
        nonlocal at
        n = int(np.prod(shape))
        at += n
        return flat[at - n : at].reshape(shape)

    out = []
    for i in range(DEEP + 2):
        into = 3 * TIMES * TIMES if i == DEEP + 1 else WIDE
        weights, bias = take(into, 9 * (3 if i == 0 else WIDE)), take(into, 1)
        out.append((weights, bias, take(WIDE, 1) if i <= DEEP else None))
    return out


def _around(x: np.ndarray, w: int, h: int) -> np.ndarray:
    """Each pixel's nine neighbours, over the edges to the other side."""
    c = x.shape[0]
    p = np.pad(x.reshape(c, h, w), ((0, 0), (1, 1), (1, 1)), mode="wrap")
    out = np.empty((c, 9, h * w), np.float32)
    for i in range(9):
        dy, dx = divmod(i, 3)
        out[:, i] = p[:, dy : dy + h, dx : dx + w].reshape(c, -1)
    return out.reshape(c * 9, -1)


def _brighter(big: np.ndarray, gain: float) -> np.ndarray:
    """A picture lit from one side, brought to the brightness the material has in full light."""
    light = np.where(big <= 0.04045, big / 12.92, ((np.maximum(big, 0) + 0.055) / 1.055) ** 2.4) * gain
    light = np.clip(light, 0, 1)
    return np.where(light <= 0.0031308, light * 12.92, 1.055 * np.maximum(light, 1e-9) ** (1 / 2.4) - 0.055)


def enlarge(rgb: np.ndarray) -> np.ndarray:
    """Height by width by 3, 0 to 255, to the same four times as large, 0 to 1."""
    h, w, _ = rgb.shape
    first = rgb.transpose(2, 0, 1).reshape(3, -1).astype(np.float32) / 255
    x = first
    for weights, bias, slope in _layers():
        x = weights @ _around(x, w, h)
        x += bias
        if slope is not None:
            x = np.where(x > 0, x, x * slope)
    big = x.reshape(3, TIMES, TIMES, h, w).transpose(3, 1, 4, 2, 0).reshape(h * TIMES, w * TIMES, 3)
    big += np.repeat(np.repeat(first.reshape(3, h, w).transpose(1, 2, 0), TIMES, 0), TIMES, 1)
    return np.clip(big, 0, 1)


def _finished(big: np.ndarray, gain: float) -> np.ndarray:
    """As bright as the material is, with a trace of grain, which a sharpened picture has lost."""
    fine = np.random.default_rng(7).standard_normal((*big.shape[:2], 1), np.float32)
    fine = fine * 0.5 + (fine + np.roll(fine, 1, 0) + np.roll(fine, 1, 1) + np.roll(fine, (1, 1), (0, 1))) * 0.35
    return (_brighter(np.clip(big * (1 + GRAIN * fine), 0, 1), gain) * 255 + 0.5).astype(np.uint8)


def png(rgb: np.ndarray) -> bytes:
    h, w, _ = rgb.shape
    rows = rgb.reshape(h, w * 3)
    left = np.zeros_like(rows)
    left[:, 3:] = rows[:, :-3]
    lines = np.empty((h, w * 3 + 1), np.uint8)
    lines[:, 0] = 1
    lines[:, 1:] = rows - left

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    head = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", head) + chunk(b"IDAT", zlib.compress(lines.tobytes(), 4)) + chunk(b"IEND", b"")


def relief_of(big: np.ndarray, deep: float) -> np.ndarray:
    """A relief map read off a picture: what is dark lies low, as grooves and gaps do. `deep` is the relief over the size of a tile."""
    high = big @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    low, top = np.percentile(high, (4, 96))
    high = np.clip((high - low) / max(top - low, EVEN), 0, 1)
    for _ in range(3):
        high = (high * 2 + np.roll(high, 1, 0) + np.roll(high, -1, 0) + np.roll(high, 1, 1) + np.roll(high, -1, 1)) / 6
    h, w = high.shape
    lean = [(np.roll(high, 1, 1) - np.roll(high, -1, 1)) * w * deep / 2, (np.roll(high, -1, 0) - np.roll(high, 1, 0)) * h * deep / 2]
    x, y = (np.clip(v * RELIEF, -STEEP, STEEP) for v in lean)
    long = np.sqrt(x * x + y * y + 1)
    return (np.stack([x / long, y / long, 1 / long], 2) * 127.5 + 128).astype(np.uint8)


def folder() -> Path:
    return config.data_dir() / "sharp"


def _stem(identity: str) -> str:
    return re.sub(r"[^a-z0-9_-]+", "-", identity.lower())[:80]


def relief_file(picture: Path) -> Path:
    return picture.parent / (picture.name[:-4] + LOW)


def _pictures(pattern: str) -> list[Path]:
    """The sharp pictures here, the one used longest ago first."""
    found = [p for p in folder().glob(pattern) if not p.name.endswith(LOW)] if folder().is_dir() else []
    return sorted(found, key=lambda p: p.stat().st_mtime)


def kept(identity: str) -> tuple[Path, Path] | None:
    """The sharp picture of a material and its relief, if they were made before."""
    found = [p for p in _pictures(_stem(identity) + ".*.png") if relief_file(p).is_file()]
    return (found[-1], relief_file(found[-1])) if found else None


def _tidy() -> None:
    files = _pictures("*.png")
    for old in files[: max(0, len(files) - KEEP)]:
        old.unlink(missing_ok=True)
        relief_file(old).unlink(missing_ok=True)


def _write(target: Path, data: bytes) -> None:
    part = target.with_suffix(".part")
    part.write_bytes(data)
    os.replace(part, target)


def named(name: str) -> Path | None:
    """A file of this folder by its name, and nothing else."""
    path = folder() / name
    return path if NAME.match(name) and path.is_file() else None


def sharp(identity: str, pixels: bytes, width: int, height: int, gain: float, deep: float) -> tuple[Path, Path]:
    """The sharp picture and its relief as files: made once, then read. `pixels` is the small picture, three bytes each, rows from the top."""
    if not (SIDE_MIN <= width <= SIDE_MAX and SIDE_MIN <= height <= SIDE_MAX) or len(pixels) != width * height * 3:
        raise SharpenProblem("The picture is %d to %d pixels on a side, three bytes to a pixel." % (SIDE_MIN, SIDE_MAX))
    digest = hashlib.sha256(VERSION + struct.pack(">IIdd", width, height, gain, deep) + pixels).hexdigest()[:16]
    target = folder() / ("%s.%s.png" % (_stem(identity), digest))
    low = relief_file(target)
    with _one:
        if target.is_file() and low.is_file():
            os.utime(target)
            return target, low
        big = enlarge(np.frombuffer(pixels, np.uint8).reshape(height, width, 3))
        folder().mkdir(parents=True, exist_ok=True)
        _write(low, png(relief_of(big, deep)))
        _write(target, png(_finished(big, gain)))
        _tidy()
    return target, low
