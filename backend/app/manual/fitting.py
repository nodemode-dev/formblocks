from __future__ import annotations

import math

import numpy as np

RATIO = 0.955
TRIES = 34
SPREAD = 13
SCALE_MAX = 7.0
SAME = 1.18
JUMP = 1.55


class Pose:
    def __init__(self, scale: float, cx: float, cy: float) -> None:
        self.scale, self.cx, self.cy = scale, cx, cy

    def page(self, shot, x: float, y: float) -> tuple[float, float]:
        x0, y0, x1, y1 = shot.bounds
        return self.cx + (x - (x0 + x1) / 2) * self.scale, self.cy - (y - (y0 + y1) / 2) * self.scale

    def plane(self, shot, px: float, py: float) -> tuple[float, float]:
        x0, y0, x1, y1 = shot.bounds
        return (px - self.cx) / self.scale + (x0 + x1) / 2, (self.cy - py) / self.scale + (y0 + y1) / 2

    def rect(self, shot, bleed: float = 0.0) -> tuple[float, float, float, float]:
        w, h = shot.size
        w, h = w * self.scale + 2 * bleed, h * self.scale + 2 * bleed
        return self.cx - w / 2, self.cy - h / 2, w, h


def grown(rect, by: float) -> tuple[float, float, float, float]:
    x, y, w, h = rect
    return x - by, y - by, w + 2 * by, h + 2 * by


def meets(a, b) -> bool:
    return a[0] < b[0] + b[2] and b[0] < a[0] + a[2] and a[1] < b[1] + b[3] and b[1] < a[1] + a[3]


def overlap(a, b) -> float:
    return max(0.0, min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0])) * max(0.0, min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1]))


def covers(shot, pose: Pose, rects: np.ndarray) -> np.ndarray:
    x0, y0, x1, y1 = shot.bounds
    left = (rects[:, 0] - pose.cx) / pose.scale + (x0 + x1) / 2
    right = left + rects[:, 2] / pose.scale
    top = (pose.cy - rects[:, 1]) / pose.scale + (y0 + y1) / 2
    return shot.mask.covered(left, top - rects[:, 3] / pose.scale, right, top)


def _spots(room, w: float, h: float, place: str) -> tuple[np.ndarray, np.ndarray, float, float]:
    x, y, rw, rh = room
    lx, hx, ly, hy = x + w / 2, x + rw - w / 2, y + h / 2, y + rh - h / 2
    ax = lx if "left" in place else hx if "right" in place else (lx + hx) / 2
    ay = ly if "top" in place else hy if "bottom" in place else (ly + hy) / 2
    xs = np.unique(np.append(np.linspace(lx, hx, SPREAD), ax))
    ys = np.unique(np.append(np.linspace(ly, hy, SPREAD), ay))
    gx, gy = np.meshgrid(xs, ys)
    return gx.ravel(), gy.ravel(), ax, ay


def place_at(shot, room, obstacles: list, scale: float, place: str = "centre") -> Pose | None:
    w, h = shot.size[0] * scale, shot.size[1] * scale
    if w > room[2] + 0.01 or h > room[3] + 0.01:
        return None
    gx, gy, ax, ay = _spots(room, min(w, room[2]), min(h, room[3]), place)
    x0, y0, x1, y1 = shot.bounds
    mx, my = (x0 + x1) / 2, (y0 + y1) / 2
    good = np.ones(len(gx), dtype=bool)
    for ox, oy, ow, oh in obstacles:
        left = (ox - gx) / scale + mx
        top = (gy - oy) / scale + my
        good &= shot.mask.covered(left, top - oh / scale, left + ow / scale, top) == 0
        if not good.any():
            return None
    cost = (gx - ax) ** 2 + (gy - ay) ** 2
    cost[~good] = np.inf
    n = int(np.argmin(cost))
    return Pose(scale, float(gx[n]), float(gy[n]))


def largest(shot, room, obstacles: list, place: str = "centre", cap: float = SCALE_MAX) -> Pose | None:
    w, h = shot.size
    top = min(room[2] / w, room[3] / h, cap)
    if top <= 0:
        return None
    found = place_at(shot, room, obstacles, top, place)
    if found:
        return found
    low, high, best = 0, TRIES, None
    while low <= high:
        mid = (low + high) // 2
        got = place_at(shot, room, obstacles, top * RATIO ** mid, place)
        if got:
            best, high = got, mid - 1
        else:
            low = mid + 1
    return best


def scales(fits: list[float], mode: str) -> list[float]:
    if not fits:
        return []
    if mode == "step":
        return list(fits)
    if mode == "model":
        return [min(fits)] * len(fits)
    out = [0.0] * len(fits)
    held = fits[-1]
    for n in range(len(fits) - 1, -1, -1):
        if fits[n] > held * SAME:
            held = min(fits[n], held * JUMP)
        out[n] = min(held, fits[n])
        if out[n] < held / SAME:
            held = out[n]
    return out


def carve(region, obstacles: list) -> tuple:
    best = [region]
    for ox, oy, ow, oh in obstacles:
        cut = []
        for r in best:
            if not meets(r, (ox, oy, ow, oh)):
                cut.append(r)
                continue
            x, y, w, h = r
            cut += [c for c in ((x, y, ox - x, h), (ox + ow, y, x + w - ox - ow, h), (x, y, w, oy - y), (x, oy + oh, w, y + h - oy - oh)) if c[2] > 20 and c[3] > 20]
        best = sorted(cut, key=lambda c: -min(c[2], c[3] * 1.3) * math.sqrt(c[2] * c[3]))[:12] or best
    return best[0]


def anchor(region, w: float, h: float, place: str) -> tuple[float, float, float, float]:
    x, y, rw, rh = region
    ax = x if "left" in place else x + rw - w if "right" in place else x + (rw - w) / 2
    ay = y if "top" in place else y + rh - h if "bottom" in place else y + (rh - h) / 2
    return ax, ay, w, h


def free_spot(shot, pose: Pose | None, region, obstacles: list, w: float, h: float, gap: float, target, place: str) -> tuple | None:
    x, y, rw, rh = region
    if w > rw or h > rh:
        return None
    xs, ys = np.linspace(x, x + rw - w, 25), np.linspace(y, y + rh - h, 25)
    gx, gy = np.meshgrid(xs, ys)
    gx, gy = gx.ravel(), gy.ravel()
    good = np.ones(len(gx), dtype=bool)
    for ox, oy, ow, oh in obstacles:
        good &= ~((gx < ox + ow + gap) & (ox - gap < gx + w) & (gy < oy + oh + gap) & (oy - gap < gy + h))
    if pose is not None and good.any():
        rects = np.stack((gx - gap, gy - gap, np.full(len(gx), w + 2 * gap), np.full(len(gx), h + 2 * gap)), axis=1)
        good &= covers(shot, pose, rects) == 0
    if place != "auto":
        ax, ay, _w, _h = anchor(region, w, h, place)
        near = np.maximum(np.abs(gx - ax) / max(rw, 1), np.abs(gy - ay) / max(rh, 1)) if place in ("top-left", "top-right", "bottom-left", "bottom-right") else np.abs(gx - ax) / max(rw, 1) if place in ("left", "right") else np.abs(gy - ay) / max(rh, 1)
        good &= near < 0.24
    else:
        ax, ay = x + (rw - w) / 2, y + (rh - h) / 2
    if not good.any():
        return None
    cx, cy = gx + w / 2, gy + h / 2
    tx, ty = target if target else (ax + w / 2, ay + h / 2)
    cost = np.hypot(cx - tx, cy - ty) + (0.0 if target and place == "auto" else 0.6) * np.hypot(gx - ax, gy - ay)
    edge = np.minimum(np.minimum(gx - x, x + rw - w - gx), np.minimum(gy - y, y + rh - h - gy))
    cost = cost + np.minimum(edge, 40) * 0.8
    if target:
        for ox, oy, ow, oh in obstacles:
            cost = cost + 400.0 * _crosses(cx, cy, tx, ty, (ox, oy, ow, oh))
    cost[~good] = np.inf
    n = int(np.argmin(cost))
    return float(gx[n]), float(gy[n]), w, h


def _crosses(cx: np.ndarray, cy: np.ndarray, tx: float, ty: float, rect) -> np.ndarray:
    ox, oy, ow, oh = rect
    out = np.zeros(len(cx), dtype=bool)
    for t in np.linspace(0.05, 0.95, 16):
        px, py = cx + (tx - cx) * t, cy + (ty - cy) * t
        out |= (px > ox) & (px < ox + ow) & (py > oy) & (py < oy + oh)
    return out


def edge_of(rect, tx: float, ty: float, round_: bool = False) -> tuple[float, float]:
    x, y, w, h = rect
    cx, cy = x + w / 2, y + h / 2
    dx, dy = tx - cx, ty - cy
    size = math.hypot(dx, dy)
    if size < 1e-6:
        return cx, cy
    if round_:
        k = min(w, h) / 2 / size
    else:
        k = min(w / 2 / abs(dx) if dx else 1e9, h / 2 / abs(dy) if dy else 1e9)
    k = min(k, 1.0)
    return cx + dx * k, cy + dy * k
