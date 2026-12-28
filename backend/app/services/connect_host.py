import threading

from app.connect import ConnectService, FitOptions, OverlapSettings, Placed, Pose, SpatialHash, SnapSettings
from app.connect.shape import PartInfo, PartShape, flat
from app.core import config, settings
from app.services import library_host

USE_DEPTH = 16
_LOCK = threading.RLock()
_HELD: dict = {"library": None, "service": None, "hashes": {}}
_HIDDEN: dict = {}


def service() -> ConnectService:
    library = library_host.service()
    with _LOCK:
        if _HELD["library"] is not library:
            _HELD.update(library=library, service=ConnectService(library, config.data_dir()), hashes={})
            from app.connect import solid

            solid.use(solid.for_library(library, config.data_dir()))
            from app.services import shadow_host

            _HELD["service"].use_shadow(shadow_host.active())
        return _HELD["service"]


def options(snap: bool | None = None) -> FitOptions:
    values = settings.store().get()
    on = values["snap"] if snap is None else snap
    return FitOptions(snap=on, step=values["grid_step"], overlap=OverlapSettings(enabled=values["overlap"]), settings=SnapSettings())


def pose_of(placement: dict) -> Pose:
    return Pose.from_ldraw(placement["position"], placement["rotation"])


class Tracked:
    def __init__(self, held: ConnectService, library_key: str) -> None:
        self.hash = SpatialHash()
        self.seen: dict[str, tuple] = {}
        self.service = held
        self.library_key = library_key
        self.stamp = None


def hash_of(model, key: str, stamp=None) -> SpatialHash:
    held = service()
    library_key = held.library_key()
    with _LOCK:
        hashes = _HELD["hashes"]
        tracked = hashes.get(key)
        if stamp is not None and tracked is not None and tracked.stamp == stamp and tracked.service is held and tracked.library_key == library_key:
            return tracked.hash
        for gone in [k for k in hashes if model.submodel(k) is None]:
            del hashes[gone]
        if tracked is None or tracked.service is not held or tracked.library_key != library_key:
            tracked = hashes[key] = Tracked(held, library_key)
        current: dict[str, tuple] = {}
        for order, pid in enumerate(model.ids(key)):
            record = model.placement(pid)
            inner = model.find(record["part"])
            seen = (order, record["part"], tuple(record["position"]), tuple(record["rotation"]), _signature(model, inner) if inner is not None else None)
            current[pid] = seen
            if tracked.seen.get(pid) != seen:
                info = use_info(model, inner, held) if inner is not None else held.info(record["part"])
                tracked.hash.put(Placed.of(pid, order, pose_of(record), info))
        for pid in [pid for pid in tracked.seen if pid not in current]:
            tracked.hash.remove(pid)
        tracked.seen = current
        tracked.stamp = stamp
        return tracked.hash


def _signature(model, key: str, depth: int = 0) -> tuple:
    out = []
    for pid in model.ids(key):
        record = model.placement(pid)
        inner = model.find(record["part"])
        nested = _signature(model, inner, depth + 1) if inner is not None and depth < USE_DEPTH else None
        out.append((record["part"], tuple(record["position"]), tuple(record["rotation"]), record["hidden"], nested))
    return tuple(out)


def _box_of(box, pose: Pose):
    if box is None:
        return None
    corners = [pose.point((x, y, z)) for x in (box[0][0], box[1][0]) for y in (box[0][1], box[1][1]) for z in (box[0][2], box[1][2])]
    return (tuple(min(c[i] for c in corners) for i in range(3)), tuple(max(c[i] for c in corners) for i in range(3)))


def _union(boxes: list):
    boxes = [b for b in boxes if b is not None]
    if not boxes:
        return None
    return (tuple(min(b[0][i] for b in boxes) for i in range(3)), tuple(max(b[1][i] for b in boxes) for i in range(3)))


def use_info(model, key: str, held: ConnectService, depth: int = 0) -> PartInfo:
    connectors: list = []
    bounds: list = []
    bodies: list = []
    slabs: list = []
    for pid in model.ids(key):
        record = model.placement(pid)
        if record["hidden"]:
            continue
        inner = model.find(record["part"])
        if inner is not None and depth >= USE_DEPTH:
            continue
        info = use_info(model, inner, held, depth + 1) if inner is not None else held.info(record["part"])
        pose = pose_of(record)
        if not info.found or flat(pose):
            continue
        connectors.extend(c.placed(pose) for c in info.connectors)
        bounds.append(_box_of(info.shape.bounds, pose))
        bodies.append(_box_of(info.shape.body, pose))
        slabs.extend(_box_of(s, pose) for s in info.shape.slabs)
    shape = PartShape(bounds=_union(bounds), body=_union(bodies), footprint=None, cells=None, slabs=tuple(s for s in slabs if s is not None))
    return PartInfo(name=model.name_of(key), connectors=tuple(connectors), shape=shape, description="submodel", found=bool(connectors or bounds))


def hidden(model, key: str, stamp=None) -> list[str]:
    with _LOCK:
        known = _HIDDEN.get(key)
        if stamp is not None and known is not None and known[0] == stamp:
            return list(known[1])
    found = [pid for pid in model.ids(key) if model.placement(pid)["hidden"]]
    with _LOCK:
        _HIDDEN[key] = (stamp, found)
    return list(found)
