from __future__ import annotations

import math

import numpy as np

from .curve import Path, tangents

BEND = math.radians(7.5)
RING_MAX = 60.0
CORNER = math.radians(40)
RINGS_MAX = 4000
FLAT = 0.002


def _circle(radius: float) -> np.ndarray:
    sides = 8 if radius <= 2 else 12 if radius <= 5 else 16 if radius <= 12 else 24
    angles = (np.arange(sides) + 0.5) * math.tau / sides
    return radius * np.stack([np.cos(angles), np.sin(angles)], axis=1)


def _axle(radius: float) -> np.ndarray:
    r, a = radius, radius / 3
    return np.array([[r, -a], [r, a], [a, a], [a, r], [-a, r], [-a, a], [-r, a], [-r, -a], [-a, -a], [-a, -r], [a, -r], [a, -a]], dtype=float)


def _strands(radius: float) -> np.ndarray:
    """Three round strands laid together."""
    angles = np.arange(18) * math.tau / 18
    reach = radius * (0.82 + 0.18 * np.cos(3 * angles))
    return reach[:, None] * np.stack([np.cos(angles), np.sin(angles)], axis=1)


def outline(skin: dict) -> np.ndarray:
    kind = skin["type"]
    if kind in ("round", "ribbed"):
        return _circle(skin["radius"])
    if kind == "axle":
        return _axle(skin["radius"])
    if kind == "rope":
        return _strands(skin["radius"])
    if kind == "flat":
        w, h = skin["width"] / 2, skin["height"] / 2
        return np.array([[-w, -h], [w, -h], [w, h], [-w, h]], dtype=float)
    return np.array(skin["outline"], dtype=float)


def half(skin: dict) -> float:
    """From the middle of the shape to what lies against a wheel."""
    if skin["type"] == "links":
        return 0.0
    return float(-outline(skin)[:, 1].min()) if skin["type"] in ("flat", "outline", "axle") else float(skin["radius"])


def _rings(path: Path, skin: dict) -> np.ndarray:
    points, closed = path.points, path.closed
    n = len(points)
    ways = tangents(points, closed)
    step = path.length / (n if closed else n - 1)
    finest = 1e9
    if skin["type"] == "rope":
        finest = max(skin["lay"] / 12, step)
    keep, since, turned = [0], 0.0, 0.0
    for i in range(1, n):
        since += step
        turned += math.acos(max(-1.0, min(1.0, float(ways[i] @ ways[i - 1]))))
        spin = math.acos(max(-1.0, min(1.0, float(path.ups[i] @ path.ups[i - 1]))))
        turned = max(turned, 0.0) + max(0.0, spin - 1e-4) * 0.5
        if turned >= BEND or since >= min(RING_MAX, finest):
            keep.append(i)
            since = turned = 0.0
    if not closed and keep[-1] != n - 1:
        if len(keep) > 1 and n - 1 - keep[-1] < 2:
            keep.pop()
        keep.append(n - 1)
    return np.array(keep)


def _sections(path: Path, skin: dict) -> np.ndarray:
    """Every ring of the shape: rings by corners by three."""
    shape = outline(skin)
    points, ups, closed = path.points, path.ups, path.closed
    ways = tangents(points, closed)
    sides = np.cross(ups, ways)
    if skin["type"] == "ribbed":
        return _ribs(path, skin, shape, sides)
    at = _rings(path, skin)
    if len(at) > RINGS_MAX:
        at = at[np.linspace(0, len(at) - 1, RINGS_MAX).astype(int)]
    along = at * (path.length / (len(points) if closed else len(points) - 1))
    angles = np.zeros(len(at))
    if skin["type"] == "rope":
        lay = skin["lay"]
        if closed:
            lay = path.length * 3 / max(1, round(path.length * 3 / lay)) if lay else lay
        angles = along / lay * math.tau
    cos, sin = np.cos(angles)[:, None], np.sin(angles)[:, None]
    u = shape[:, 0] * cos - shape[:, 1] * sin
    v = shape[:, 0] * sin + shape[:, 1] * cos
    out = points[at][:, None, :] + u[:, :, None] * sides[at][:, None, :] + v[:, :, None] * ups[at][:, None, :]
    if not closed:
        return out
    return np.concatenate([out, out[:1]])


def _ribs(path: Path, skin: dict, shape: np.ndarray, sides: np.ndarray) -> np.ndarray:
    whole = path.length
    count = max(1, round(whole / skin["pitch"]))
    count = min(count, RINGS_MAX // 4)
    pitch = whole / count
    marks = np.array([0.0, 0.42, 0.52, 0.9])
    size = np.array([1.0, 1.0, skin["inner"] / skin["radius"], skin["inner"] / skin["radius"]])
    along = np.concatenate([(k + marks) * pitch for k in range(count)] + [[whole]])
    scale = np.concatenate([np.tile(size, count), [1.0]])
    ring = path.ring
    ups = np.vstack([path.ups, path.ups[:1]]) if path.closed else path.ups
    side = np.vstack([sides, sides[:1]]) if path.closed else sides
    grid = np.linspace(0, whole, len(ring))
    pick = lambda rows: np.stack([np.interp(along, grid, rows[:, k]) for k in range(3)], axis=1)
    p, u, s = pick(ring), pick(ups), pick(side)
    return p[:, None, :] + (shape[None, :, 0] * scale[:, None])[:, :, None] * s[:, None, :] + (shape[None, :, 1] * scale[:, None])[:, :, None] * u[:, None, :]


def _cap(shape: np.ndarray) -> list[tuple[int, int, int]]:
    """An outline that may bend inwards cut into triangles, corner by corner."""
    left = list(range(len(shape)))
    out = []
    cross = lambda a, b, c: float((shape[b][0] - shape[a][0]) * (shape[c][1] - shape[a][1]) - (shape[b][1] - shape[a][1]) * (shape[c][0] - shape[a][0]))
    while len(left) > 3:
        for i in range(len(left)):
            a, b, c = left[i - 1], left[i], left[(i + 1) % len(left)]
            if cross(a, b, c) <= 1e-9:
                continue
            if any(k not in (a, b, c) and cross(a, b, k) >= -1e-9 and cross(b, c, k) >= -1e-9 and cross(c, a, k) >= -1e-9 for k in left):
                continue
            out.append((a, b, c))
            left.pop(i)
            break
        else:
            left.pop()
    out.append((left[0], left[1], left[2]))
    return out


def _n(value: float) -> str:
    text = "%.3f" % value
    text = text.rstrip("0").rstrip(".")
    return "0" if text in ("-0", "") else text


def _at(*points) -> str:
    return " ".join(_n(float(c)) for p in points for c in p)


def lines(path: Path, skin: dict) -> list[str]:
    """The shape as LDraw lines, wound anticlockwise from outside."""
    rings = np.round(_sections(path, skin), 3)
    shape = outline(skin)
    n = len(shape)
    ways = shape - np.roll(shape, 1, axis=0)
    ways = ways / np.maximum(np.linalg.norm(ways, axis=1, keepdims=True), 1e-9)
    ahead = np.roll(ways, -1, axis=0)
    corners = np.arccos(np.clip((ways * ahead).sum(axis=1), -1, 1)) > CORNER
    out: list[str] = []
    for r in range(len(rings) - 1):
        a, b = rings[r], rings[r + 1]
        for k in range(n):
            j = (k + 1) % n
            quad = (a[k], a[j], b[j], b[k])
            flat = np.cross(quad[1] - quad[0], quad[3] - quad[0])
            size = float(np.linalg.norm(flat))
            if size > 1e-9 and abs(float(flat @ (quad[2] - quad[0]))) / size <= FLAT:
                out.append("4 16 " + _at(*quad))
            else:
                out.append("3 16 " + _at(quad[0], quad[1], quad[2]))
                out.append("3 16 " + _at(quad[0], quad[2], quad[3]))
        for k in range(n):
            if corners[k]:
                out.append("2 24 " + _at(a[k], b[k]))
            else:
                out.append("5 24 " + _at(a[k], b[k], a[k - 1], a[(k + 1) % n]))
    if not path.closed:
        for ring, front in ((rings[0], True), (rings[-1], False)):
            for i, j, k in _cap(shape):
                out.append("3 16 " + _at(*((ring[k], ring[j], ring[i]) if front else (ring[i], ring[j], ring[k]))))
            out.extend("2 24 " + _at(ring[k], ring[(k + 1) % n]) for k in range(n))
    return out
