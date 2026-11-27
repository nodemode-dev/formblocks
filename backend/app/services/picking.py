from __future__ import annotations

import threading
from collections import OrderedDict
from dataclasses import dataclass

import numpy as np

from app.connect import Hit, Pose, ground_hit, placed_box
from app.doc import partslist
from app.mesh import MeshError, Triangles, box_entries, from_scene, hit_placed, part_mesh, to_scene
from app.services import connect_host, library_host

KEEP_PARTS = 512
_LOCK = threading.Lock()
_TRIANGLES: OrderedDict = OrderedDict()
_BOXES: dict = {}


@dataclass(frozen=True)
class Picked:
    key: str | None
    point: tuple[float, float, float]
    normal: tuple[float, float, float]
    distance: float

    @property
    def on_ground(self) -> bool:
        return self.key is None

    def as_dict(self) -> dict:
        return {
            "on": self.key or "ground",
            "point": [round(v, 4) for v in self.point],
            "normal": [round(v, 6) for v in self.normal],
            "distance": round(self.distance, 4),
        }

    def ldraw(self) -> Hit:
        point = from_scene(np.asarray([self.point], dtype=np.float64))[0]
        normal = from_scene(np.asarray([self.normal], dtype=np.float64))[0]
        return Hit(tuple(point.tolist()), tuple(normal.tolist()), self.key, self.distance)


def triangles(part: str) -> Triangles | None:
    held = library_host.service()
    marker = (id(held), held.quality.value, part.lower())
    with _LOCK:
        found = _TRIANGLES.get(marker)
        if found is not None:
            _TRIANGLES.move_to_end(marker)
            return found
    try:
        made = Triangles.of(part_mesh(held, part, held.quality.value))
    except (MeshError, OSError, ValueError):
        return None
    with _LOCK:
        _TRIANGLES[marker] = made
        while len(_TRIANGLES) > KEEP_PARTS:
            _TRIANGLES.popitem(last=False)
    return made


@dataclass(frozen=True)
class Item:
    key: str
    part: str
    pose: Pose
    bounds: tuple | None


def _items(model, key: str, hash_) -> list[Item]:
    held = connect_host.service()
    found = []
    for placed in hash_.all():
        record = model.placement(placed.key)
        inner = None if record is None else model.find(record["part"])
        if inner is None:
            found.append(Item(placed.key, placed.info.name, placed.pose, placed.shape.bounds))
            continue
        for part in partslist.walk(model, inner, None, record["colour"], record["position"], record["rotation"], (key,)):
            found.append(Item(placed.key, part.part, Pose.from_ldraw(part.position, part.rotation), held.info(part.part).shape.bounds))
    return found


class Boxes:
    def __init__(self, items: list[Item]) -> None:
        kept = []
        lows, highs = [], []
        for item in items:
            box = placed_box(item.pose, item.bounds)
            if box is None:
                continue
            corners = to_scene(np.asarray(box, dtype=np.float64))
            lows.append(corners.min(axis=0))
            highs.append(corners.max(axis=0))
            kept.append(item)
        self.placed = kept
        self.lows = np.asarray(lows, dtype=np.float64).reshape(-1, 3)
        self.highs = np.asarray(highs, dtype=np.float64).reshape(-1, 3)


def boxes(model, key: str, stamp) -> Boxes:
    hash_ = connect_host.hash_of(model, key, stamp)
    marker = (id(hash_), stamp)
    with _LOCK:
        known = _BOXES.get(key)
        if stamp is not None and known is not None and known[0] == marker:
            return known[1]
    made = Boxes(_items(model, key, hash_))
    with _LOCK:
        _BOXES[key] = (marker, made)
    return made


def pick_ldraw(model, key: str, origin, direction, skip=(), stamp=None) -> Hit | None:
    turned = to_scene(np.asarray([origin, direction], dtype=np.float64))
    found = pick(model, key, turned[0], turned[1], skip=skip, stamp=stamp)
    return None if found is None else found.ldraw()


def pick(model, key: str, origin, direction, skip=(), stamp=None, ground: bool = True) -> Picked | None:
    o = np.asarray(origin, dtype=np.float64)
    d = np.asarray(direction, dtype=np.float64)
    size = float(np.linalg.norm(d))
    if size < 1e-12:
        return None
    d = d / size
    held = boxes(model, key, stamp)
    left_out = set(skip)
    best: Picked | None = None
    if len(held.placed):
        entries = box_entries(held.lows, held.highs, o, d)
        for index in np.argsort(entries, kind="stable"):
            entry = float(entries[index])
            if not np.isfinite(entry) or best is not None and entry > best.distance:
                break
            item = held.placed[int(index)]
            if item.key in left_out:
                continue
            shape = triangles(item.part)
            if shape is None:
                continue
            found = hit_placed(shape, item.pose.translation, item.pose.rotation, o, d)
            if found is not None and (best is None or found.distance < best.distance):
                best = Picked(item.key, found.point, found.normal, found.distance)
    if best is not None or not ground:
        return best
    o_ld = from_scene(o[None])[0]
    d_ld = from_scene(d[None])[0]
    floor = ground_hit(tuple(o_ld.tolist()), tuple(d_ld.tolist()))
    if floor is None:
        return None
    point = to_scene(np.asarray([floor.point], dtype=np.float64))[0]
    normal = to_scene(np.asarray([floor.normal], dtype=np.float64))[0]
    return Picked(None, tuple(point.tolist()), tuple(normal.tolist()), float(floor.distance))
