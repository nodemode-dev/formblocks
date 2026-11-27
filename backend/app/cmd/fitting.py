from __future__ import annotations

from dataclasses import replace

from app.cmd.registry import CommandError, Param
from app.connect import Fit, OverlapSettings, PartInfo, Pose, fit, first_hit, neighbours, overlap_check, seat_on, settle
from app.library import NoLibrary
from app.services import connect_host

NO_LIBRARY = "No LDraw parts library is installed: run library use FOLDER, or fetch the library with your consent."


def snap_param() -> Param:
    return Param("snap", "boolean", "Snapping for this call alone; the snap setting when left out.", False)


def on_param() -> Param:
    return Param("on", "string", "A placement id, such as p12, to seat the part on its first free compatible connectors, with no position.", False, 40)


def library_info(name: str, field: str = "part") -> PartInfo:
    try:
        found = connect_host.service().library.resolve(name, from_library=True)
        info = connect_host.service().info(name) if found is not None else None
    except NoLibrary:
        raise CommandError("%s: %s" % (field, NO_LIBRARY)) from None
    if found is None or info is None or not info.found:
        raise CommandError("%s: %s is not in the LDraw parts library in use, so it cannot be placed." % (field, name))
    return info


def _hash(doc, key: str, stamp=None):
    try:
        return connect_host.hash_of(doc.model, key, stamp)
    except NoLibrary:
        raise CommandError(NO_LIBRARY) from None


def stamp_of(doc) -> tuple:
    return (id(doc.model), doc.revision)


def _target(doc, key: str, on: str):
    found = doc.model.where(on)
    if found is None:
        raise CommandError("on: there is no placement %s in the open model." % on)
    if found[0] != key:
        raise CommandError("on: %s is in %s, not in %s, where the part goes." % (on, doc.model.name_of(found[0]), doc.model.name_of(key)))
    if doc.model.placement(on)["hidden"]:
        raise CommandError("on: %s is hidden, and hidden parts offer no connectors." % on)


def where(doc, key: str, info: PartInfo, rotation: list, **given) -> Fit:
    return attempt(doc, key, info, rotation, **given)[1]


def attempt(doc, key: str, info: PartInfo, rotation: list, *, position=None, on=None, origin=None, direction=None, hit=None, grip=None, snap=None, exclude=(), stamp=None) -> tuple[Fit, Fit]:
    hash_ = _hash(doc, key, stamp)
    opts = connect_host.options(snap)
    quiet = replace(opts, overlap=OverlapSettings(enabled=False))
    moving = list(exclude)
    skip = moving + connect_host.hidden(doc.model, key, stamp)
    turn = tuple(float(v) for v in rotation)
    if hit is not None:
        found = fit(info, turn, hit, hash_, options=quiet, exclude=skip, grip=grip)
    elif on is not None:
        _target(doc, key, on)
        found = seat_on(info, turn, hash_.get(on), hash_, options=quiet)
        if found is None:
            raise CommandError("on: %s has no free connector that %s can seat on." % (on, info.name))
    elif origin is not None and direction is not None:
        seen = [p for p in hash_.all() if p.key not in skip]
        found = fit(info, turn, first_hit(tuple(origin), tuple(direction), seen), hash_, options=quiet, exclude=skip)
    elif position is not None:
        pose = Pose(turn, tuple(float(v) for v in position))
        found = settle(info, pose, hash_, options=quiet, exclude=skip) if opts.snap else Fit(pose, None, None)
    else:
        raise CommandError("position: give a position, a placement to seat on (on), or a pointer ray (origin and direction).")
    if found.pose is None or not opts.overlap.enabled:
        return found, found
    joined = [] if found.seat is None else [pair.key for pair in found.seat.pairs if pair.key is not None]
    around = neighbours(hash_, info, found.pose, reach=0.0, exclude=moving)
    clashes = tuple(overlap_check(info, found.pose, around, opts.overlap, joined))
    if clashes:
        return found, Fit(None, None, found.held, clashes, True)
    return found, found


def refusal(found: Fit) -> str:
    pairs = ", ".join("%s by %s LDU" % (o.b, round(o.depth, 1)) for o in found.overlaps)
    return "position: the part would overlap %s with the overlap check on, so it was not placed." % pairs
