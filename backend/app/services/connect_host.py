import threading

from app.connect import ConnectService, FitOptions, OverlapSettings, Placed, Pose, SpatialHash, SnapSettings
from app.core import config, settings
from app.services import library_host

_LOCK = threading.RLock()
_HELD: dict = {"library": None, "service": None, "hashes": {}}


def service() -> ConnectService:
    library = library_host.service()
    with _LOCK:
        if _HELD["library"] is not library:
            _HELD.update(library=library, service=ConnectService(library, config.data_dir()), hashes={})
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


def hash_of(model, key: str) -> SpatialHash:
    held = service()
    library_key = held.library_key()
    with _LOCK:
        hashes = _HELD["hashes"]
        for gone in [k for k in hashes if model.submodel(k) is None]:
            del hashes[gone]
        tracked = hashes.get(key)
        if tracked is None or tracked.service is not held or tracked.library_key != library_key:
            tracked = hashes[key] = Tracked(held, library_key)
        current: dict[str, tuple] = {}
        for order, pid in enumerate(model.ids(key)):
            record = model.placement(pid)
            stamp = (order, record["part"], tuple(record["position"]), tuple(record["rotation"]))
            current[pid] = stamp
            if tracked.seen.get(pid) != stamp:
                tracked.hash.put(Placed.of(pid, order, pose_of(record), held.info(record["part"])))
        for pid in [pid for pid in tracked.seen if pid not in current]:
            tracked.hash.remove(pid)
        tracked.seen = current
        return tracked.hash


def hidden(model, key: str) -> list[str]:
    return [pid for pid in model.ids(key) if model.placement(pid)["hidden"]]
