from __future__ import annotations

import struct

import numpy as np

MAGIC = b"FBMH"
VERSION = 1
HEADER = struct.Struct("<4sHHIIIIII6fII")
QUALITIES = ("standard", "low", "high")

F32 = np.dtype("<f4")
I32 = np.dtype("<i4")
U32 = np.dtype("<u4")
U8 = np.dtype("u1")


class LayoutError(ValueError):
    pass


def _pad(data: bytes) -> bytes:
    return data + b"\0" * (-len(data) % 4)


def _padded(length: int) -> int:
    return length + (-length % 4)


def encode(fields: dict[str, object]) -> bytes:
    colours = np.asarray(fields["colours"], dtype=I32)
    triangles = len(colours)
    edges = len(fields["edge_colours"])
    optional = len(fields["optional_colours"])
    groups = np.asarray(fields["groups"], dtype=I32).reshape(-1, 3)
    name = str(fields["name"]).encode("utf-8")
    warnings = "\n".join(fields["warnings"]).encode("utf-8")
    body = [
        groups.tobytes(),
        np.asarray(fields["positions"], dtype=F32).tobytes(),
        np.asarray(fields["normals"], dtype=F32).tobytes(),
        colours.tobytes(),
        np.asarray(fields["edges"], dtype=F32).tobytes(),
        np.asarray(fields["edge_colours"], dtype=I32).tobytes(),
        np.asarray(fields["optional_edges"], dtype=F32).tobytes(),
        np.asarray(fields["optional_controls"], dtype=F32).tobytes(),
        np.asarray(fields["optional_colours"], dtype=I32).tobytes(),
        _pad(np.asarray(fields["two_sided"], dtype=U8).tobytes()),
        _pad(name),
        _pad(warnings),
    ]
    total = HEADER.size + sum(len(part) for part in body)
    bounds = np.asarray(fields["bounds"], dtype=np.float32).reshape(6)
    quality = QUALITIES.index(str(fields["quality"])) if fields["quality"] in QUALITIES else 0
    header = HEADER.pack(MAGIC, VERSION, HEADER.size, triangles, edges, optional, len(groups), len(name), len(warnings), *bounds.tolist(), quality, total)
    return header + b"".join(body)


def _take(data: memoryview, offset: int, dtype: np.dtype, count: int) -> tuple[np.ndarray, int]:
    size = dtype.itemsize * count
    array = np.frombuffer(data, dtype=dtype, count=count, offset=offset).astype(dtype.newbyteorder("="), copy=True)
    return array, offset + _padded(size)


def decode(data: bytes | bytearray | memoryview) -> dict[str, object]:
    view = memoryview(data).cast("B")
    if len(view) < HEADER.size:
        raise LayoutError("shorter than the mesh header")
    magic, version, header, triangles, edges, optional, groups, name_len, warn_len, *rest = HEADER.unpack_from(view, 0)
    bounds, quality, total = rest[:6], rest[6], rest[7]
    if magic != MAGIC:
        raise LayoutError("not a part mesh")
    if version != VERSION or header != HEADER.size:
        raise LayoutError(f"mesh layout version {version} is not known")
    expected = (
        HEADER.size
        + groups * 12
        + triangles * (9 + 9 + 1) * 4
        + edges * (6 + 1) * 4
        + optional * (6 + 6 + 1) * 4
        + _padded(triangles)
        + _padded(name_len)
        + _padded(warn_len)
    )
    if total != len(view) or expected != total:
        raise LayoutError("the mesh is cut short or has bytes the header does not count")
    if quality >= len(QUALITIES):
        raise LayoutError(f"quality {quality} is not known")
    offset = HEADER.size
    group_rows, offset = _take(view, offset, I32, groups * 3)
    positions, offset = _take(view, offset, F32, triangles * 9)
    normals, offset = _take(view, offset, F32, triangles * 9)
    colours, offset = _take(view, offset, I32, triangles)
    edge_rows, offset = _take(view, offset, F32, edges * 6)
    edge_colours, offset = _take(view, offset, I32, edges)
    optional_rows, offset = _take(view, offset, F32, optional * 6)
    controls, offset = _take(view, offset, F32, optional * 6)
    optional_colours, offset = _take(view, offset, I32, optional)
    two_sided, offset = _take(view, offset, U8, triangles)
    name = bytes(view[offset : offset + name_len]).decode("utf-8")
    offset += _padded(name_len)
    warnings = bytes(view[offset : offset + warn_len]).decode("utf-8")
    return {
        "name": name,
        "quality": QUALITIES[quality],
        "positions": positions.reshape(-1, 3),
        "normals": normals.reshape(-1, 3),
        "colours": colours,
        "two_sided": two_sided,
        "edges": edge_rows.reshape(-1, 3),
        "edge_colours": edge_colours,
        "optional_edges": optional_rows.reshape(-1, 3),
        "optional_controls": controls.reshape(-1, 3),
        "optional_colours": optional_colours,
        "bounds": np.array(bounds, dtype=np.float32).reshape(2, 3),
        "groups": group_rows.reshape(-1, 3),
        "warnings": tuple(warnings.split("\n")) if warnings else (),
    }
