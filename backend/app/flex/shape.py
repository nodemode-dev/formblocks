from __future__ import annotations

import math

import numpy as np

from . import skin as skins
from .belt import Loop, chained, walk
from .curve import Path, curve, length_of, unit
from .recipe import AXES, KINDS, LINKS_MAX, FlexProblem, is_links

TAUT_STEP = 1e-6


def path_of(recipe: dict) -> Path:
    """Where the middle of a shape that is not made of links runs."""
    if KINDS[recipe["kind"]]["path"] == "curve":
        return curve(recipe)
    loop = Loop(recipe, skins.half(recipe["skin"]))
    return loop.path(loop.longer(recipe.get("slack", 0.0)), lift=True)


def drawn(recipe: dict) -> tuple[list[str], float]:
    path = path_of(recipe)
    return skins.lines(path, recipe["skin"]), path.length


def _stand(skin: dict, here: np.ndarray, there: np.ndarray, up: np.ndarray) -> dict:
    way = unit(there - here)
    up = unit(up - way * float(up @ way))
    along, above = np.array(AXES[skin["along"]]), np.array(AXES[skin["up"]])
    turn = np.stack([way, up, np.cross(way, up)], axis=1) @ np.stack([along, above, np.cross(along, above)])
    return {"position": (here - turn @ np.array(skin["anchor"])).tolist(), "rotation": turn.ravel().tolist()}


def links(recipe: dict) -> dict:
    """Where every link stands, how many there are, the fewest that would do, and how much of an open path is left over."""
    skin = recipe["skin"]
    pitch = skin["pitch"]
    if KINDS[recipe["kind"]]["path"] == "belt":
        loop = Loop(recipe, 0.0)
        flat, path, count, least = chained(loop, pitch, recipe.get("count"), recipe.get("slack", 0.0))
        spots = loop.origin + flat[:, :1] * loop.one + flat[:, 1:] * loop.two
        out = []
        for i in range(count):
            here, there = spots[i], spots[(i + 1) % count]
            out.append(_stand(skin, here, there, np.cross(unit(there - here), loop.axis)))
        return {"stands": out, "count": count, "least": least, "over": 0.0, "path": path}
    path = curve(recipe)
    count = recipe.get("count")
    if path.closed:
        return _round(path, skin, pitch, count)
    joints, _ = walk(path.points, pitch, False)
    most = len(joints) - 1
    if most > LINKS_MAX:
        raise FlexProblem("pitch: this path would take more than %d pieces." % LINKS_MAX)
    if most < 1:
        raise FlexProblem("pitch: the path is shorter than one piece.")
    if count is not None and count > most:
        raise FlexProblem("count: only %d pieces fit on this path." % most)
    joints = joints[: (count or most) + 1]
    out = [_stand(skin, a, b, _up_near(path, (a + b) / 2)) for a, b in zip(joints, joints[1:])]
    return {"stands": out, "count": len(out), "least": 1, "over": float(np.linalg.norm(path.points[-1] - joints[-1])), "path": path}


def _up_near(path: Path, at: np.ndarray) -> np.ndarray:
    return path.ups[int(np.argmin(np.linalg.norm(path.points - at, axis=1)))]


def _round(path: Path, skin: dict, pitch: float, count: int | None) -> dict:
    """A closed path takes a whole number of pieces: it is made a little larger or smaller until they meet."""
    whole = length_of(path.ring)
    joints, gone = walk(path.points, pitch, True)
    n = count or max(3, round((len(joints) - 1) * whole / gone))
    if n < 3 or n > LINKS_MAX:
        raise FlexProblem("count: a closed path takes 3 to %d pieces." % LINKS_MAX)
    middle = path.points.mean(axis=0)
    low, high = 0.2, 5.0

    def past(scale: float) -> float:
        points = middle + (path.points - middle) * scale
        return whole * scale - walk(points, pitch, True, n)[1]

    if past(low) > 0 or past(high) < 0:
        raise FlexProblem("count: %d pieces are far from fitting this path." % n)
    for _ in range(40):
        mid = math.sqrt(low * high)
        low, high = (mid, high) if past(mid) < 0 else (low, mid)
    sized = Path(middle + (path.points - middle) * high, path.ups, True)
    joints = walk(sized.points, pitch, True, n)[0][:n]
    out = [_stand(skin, joints[i], joints[(i + 1) % n], _up_near(sized, (joints[i] + joints[(i + 1) % n]) / 2)) for i in range(n)]
    return {"stands": out, "count": n, "least": 3, "over": 0.0, "path": sized, "scale": high}


def told(recipe: dict) -> dict:
    """What a person wants to know of a shape before it is made: its line and its length."""
    if is_links(recipe):
        got = links(recipe)
        return {"line": got["path"], "length": got["path"].length, "count": got["count"], "least": got["least"], "over": got["over"]}
    path = path_of(recipe)
    return {"line": path, "length": path.length}
