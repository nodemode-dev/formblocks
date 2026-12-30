"""How parts move in an animation by themselves: tracks of keys, each a shift and a turn from where the parts stand in the model."""

from __future__ import annotations

import math

import numpy as np

from .animations import AT, EASES, PARTS_MAX, AnimationProblem, _id, extras, listed, number, obj, word

MOVES_MAX = 400
KEYS_MAX = 500
FAR = 100000.0
TURN = 360000.0
EASES_HERE = (*EASES, "hold")
FIELDS = ("id", "parts", "about", "keys")
KEY_FIELDS = ("at", "shift", "axis", "angle", "ease")
UP = [0.0, -1.0, 0.0]


def _three(value, field: str, most: float) -> list[float]:
    got = listed(value, 3, field)
    if len(got) != 3:
        raise AnimationProblem("%s is three numbers, [x, y, z]." % field)
    return [number(v, -most, most, field) for v in got]


def clean_key(raw, field: str) -> dict:
    raw = obj(raw, field)
    axis = _three(raw.get("axis", UP), "axis of %s" % field, FAR)
    size = math.sqrt(sum(c * c for c in axis))
    if size < 1e-6:
        raise AnimationProblem("axis of %s needs a direction that is not zero." % field)
    return {
        "at": number(raw.get("at"), *AT, "at of %s" % field), "shift": _three(raw.get("shift", [0.0, 0.0, 0.0]), "shift of %s" % field, FAR),
        "axis": [round(c / size, 6) + 0.0 for c in axis], "angle": number(raw.get("angle", 0.0), -TURN, TURN, "angle of %s" % field),
        "ease": word(raw.get("ease", "linear"), EASES_HERE, "ease of %s" % field),
    } | extras(raw, KEY_FIELDS, field)


def clean_moves(raw, parts_of) -> list[dict]:
    taken: set = set()
    out = []
    for n, track in enumerate(listed(raw, MOVES_MAX, "moves"), 1):
        field = "movement %d" % n
        track = obj(track, field)
        keys = {k["at"]: k for k in (clean_key(k, "key %d of %s" % (i, field)) for i, k in enumerate(listed(track.get("keys", []), KEYS_MAX, "keys of %s" % field), 1))}
        parts = parts_of(track.get("parts", []), field)
        if len(parts) > PARTS_MAX:
            raise AnimationProblem("parts of %s holds at most %d." % (field, PARTS_MAX))
        out.append({"id": _id(track.get("id"), taken, "k"), "parts": parts, "about": _three(track.get("about", [0.0, 0.0, 0.0]), "about of %s" % field, FAR * 10),
                    "keys": [keys[t] for t in sorted(keys)]} | extras(track, FIELDS, field))
    return out


def turn(axis, degrees: float) -> np.ndarray:
    x, y, z = axis
    c, s = math.cos(math.radians(degrees)), math.sin(math.radians(degrees))
    d = 1.0 - c
    return np.array(((c + x * x * d, x * y * d - z * s, x * z * d + y * s), (y * x * d + z * s, c + y * y * d, y * z * d - x * s), (z * x * d - y * s, z * y * d + x * s, c + z * z * d)))


def moved(about, shift, axis, angle: float) -> np.ndarray:
    out = np.eye(4)
    out[:3, :3] = turn(axis, angle)
    centre = np.asarray(about, dtype=float)
    out[:3, 3] = centre + np.asarray(shift, dtype=float) - out[:3, :3] @ centre
    return out


def pose_at(track: dict, seconds: float) -> np.ndarray:
    """Where a track has its parts at a time, between two keys in a straight line and at one speed."""
    keys = track["keys"]
    if not keys:
        return np.eye(4)
    before = [k for k in keys if k["at"] <= seconds + 1e-6]
    after = [k for k in keys if k["at"] > seconds + 1e-6]
    a = before[-1] if before else {"at": 0.0, "shift": [0.0, 0.0, 0.0], "axis": after[0]["axis"], "angle": 0.0}
    if not after:
        return moved(track["about"], a["shift"], a["axis"], a["angle"])
    b = after[0]
    if b["ease"] == "hold":
        return moved(track["about"], a["shift"], a["axis"], a["angle"])
    k = (seconds - a["at"]) / max(b["at"] - a["at"], 1e-6)
    shift = [a["shift"][i] * (1 - k) + b["shift"][i] * k for i in range(3)]
    axis, first, last = _same_axis(a, b)
    if axis is not None:
        return moved(track["about"], shift, axis, first * (1 - k) + last * k)
    way, angle = axis_angle(turn(b["axis"], b["angle"]) @ turn(a["axis"], a["angle"]).T)
    out = np.eye(4)
    out[:3, :3] = turn(way, angle * k) @ turn(a["axis"], a["angle"])
    centre = np.asarray(track["about"], dtype=float)
    out[:3, 3] = centre + np.asarray(shift) - out[:3, :3] @ centre
    return out


def _same_axis(a: dict, b: dict) -> tuple:
    if abs(a["angle"]) < 1e-9:
        return b["axis"], 0.0, b["angle"]
    if abs(b["angle"]) < 1e-9:
        return a["axis"], a["angle"], 0.0
    along = sum(p * q for p, q in zip(a["axis"], b["axis"]))
    if abs(along) < 0.9999:
        return None, 0.0, 0.0
    return a["axis"], a["angle"], b["angle"] if along > 0 else -b["angle"]


def axis_angle(m: np.ndarray) -> tuple[list[float], float]:
    """The axis and the angle from 0 to 180 degrees of a turn."""
    spin = np.array((m[2, 1] - m[1, 2], m[0, 2] - m[2, 0], m[1, 0] - m[0, 1])) / 2
    sine, cosine = float(np.linalg.norm(spin)), (float(np.trace(m)) - 1) / 2
    if sine < 1e-6:
        if cosine > 0:
            return list(UP), 0.0
        near = (m + np.eye(3)) / 2
        way = near[:, int(np.argmax(np.diag(near)))]
        return [float(c) for c in way / np.linalg.norm(way)], 180.0
    return [float(c) for c in spin / sine], math.degrees(math.atan2(sine, cosine))


def nearest_turn(axis, angle: float, before: dict | None) -> tuple[list[float], float]:
    """The same turn said so that it goes on from the key before it, whole turns included."""
    if before is None or abs(before["angle"]) < 1e-6 and abs(angle) < 1e-6:
        return list(axis), angle
    if abs(before["angle"]) < 1e-6:
        return list(axis), angle
    if abs(angle) < 1e-6:
        axis = before["axis"]
    along = sum(p * q for p, q in zip(axis, before["axis"]))
    if abs(along) < 0.9999:
        return list(axis), angle
    angle = angle if along > 0 else -angle
    return list(before["axis"]), angle + 360.0 * round((before["angle"] - angle) / 360.0)


def centre_of(poses: list[np.ndarray], middle: np.ndarray) -> np.ndarray:
    """What a group of parts turns about: the axis of the first turn from one key to the next, beside its middle, said where the parts stand in the model."""
    before = np.eye(4)
    for m in poses:
        step = m @ np.linalg.inv(before)
        axis, angle = axis_angle(step[:3, :3])
        if angle < 0.5:
            before = m
            continue
        way, here = np.array(axis), before[:3, :3] @ middle + before[:3, 3]
        across = step[:3, 3] - way * float(step[:3, 3] @ way)
        spot = np.linalg.lstsq(np.eye(3) - step[:3, :3], across, rcond=None)[0]
        spot = spot + way * float((here - spot) @ way)
        return before[:3, :3].T @ (spot - before[:3, 3])
    return middle


def tracks(history: dict[str, dict[float, np.ndarray]], places: dict[str, list], eases: dict[float, str], seeds: dict[str, dict]) -> list[dict]:
    """The recorded poses as tracks: parts that moved together all the way share one, and what a part did before, its whole turns too, is kept word for word."""
    groups: dict[tuple, list[str]] = {}
    for pid, poses in history.items():
        groups.setdefault((seeds[pid]["id"] if pid in seeds else "", *((t, tuple(np.round(poses[t], 3).ravel().tolist())) for t in sorted(poses))), []).append(pid)
    out = []
    for (_seed, *key), pids in groups.items():
        seed, poses = seeds.get(pids[0]), {t: history[pids[0]][t] for t, _ in key}
        about = np.asarray(seed["about"], dtype=float) if seed else centre_of(list(poses.values()), np.mean([places[p] for p in pids], axis=0))
        old = {k["at"]: k for k in seed["keys"] if k["at"] not in poses} if seed else {}
        keys: list[dict] = []
        for t in sorted({*old, *poses}):
            if t in old:
                keys.append(dict(old[t]))
                continue
            m = poses[t]
            axis, angle = nearest_turn(*axis_angle(m[:3, :3]), keys[-1] if keys else None)
            shift = m[:3, :3] @ about + m[:3, 3] - about
            keys.append({"at": t, "shift": [round(float(c), 3) + 0.0 for c in shift], "axis": [round(float(c), 6) + 0.0 for c in axis], "angle": round(angle, 3) + 0.0, "ease": eases.get(t, "linear")})
        out.append({"parts": pids, "about": [round(float(c), 3) + 0.0 for c in about], "keys": keys})
    return out
