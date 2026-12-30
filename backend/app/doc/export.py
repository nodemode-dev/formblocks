from __future__ import annotations

import functools
import json
import math
import struct
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

from app.mesh.scene import TO_SCENE, placement_to_scene

from . import camera, lights, surface
from .facets import Facets, facets
from .model import Model

MAIN_COLOUR = 16
EDGE_COLOUR = 24
METRES_PER_LDU = 0.0004
MM_PER_LDU = 0.4
FORMATS = ("glb", "obj", "stl")
SIZES = ("scene", "real")
FIRST_SIZE = {"glb": "scene", "obj": "scene", "stl": "real"}
UNITS = {"glb": METRES_PER_LDU, "obj": METRES_PER_LDU, "stl": MM_PER_LDU}
GLB_MAGIC = 0x46546C67
JSON_CHUNK = 0x4E4F534A
BIN_CHUNK = 0x004E4942
FLOAT = 5126
COUNTING = 5125
ARRAY_BUFFER = 34962
INDEX_BUFFER = 34963
REPEAT = 10497
PLASTIC_ROUGHNESS = 0.35
FINISHES = {"chrome": (1.0, 0.12), "metal": (0.85, 0.3), "metallic": (0.85, 0.3), "pearl": (0.4, 0.3), "rubber": (0.0, 0.9), "matte": (0.0, 0.8), "glitter": (0.2, 0.35), "speckle": (0.1, 0.45)}
LIGHT_KINDS = {"point": "point", "spot": "spot", "sun": "directional"}


class ExportProblem(ValueError):
    pass


@dataclass
class Look:
    code: int
    name: str
    rgb: tuple[float, float, float]
    alpha: float
    finish: str
    glow: float = 0.0


@dataclass
class Made:
    """What a surface material is to another program: its average colour, and its maps when they are drawn on this computer."""
    name: str
    rgb: tuple[float, float, float]
    metal: bool
    albedo: Path | None = None
    normal: Path | None = None


@dataclass(frozen=True)
class Wear:
    """What a part has on beside its colour: its glow, the glow's own colour, and its material as the model keeps it."""
    glow: float = 0.0
    ink: str = ""
    material: str = ""

    @property
    def spec(self) -> dict:
        return json.loads(self.material) if self.material else {}

    def under(self, placement: dict) -> "Wear":
        """The brighter glow wins, with its colour; a part's own material goes before the one of the submodel round it."""
        flag = surface.to_flag(placement)
        lit = flag["glow"] / 100
        glow, ink = (lit, flag["glow_colour"]) if lit > self.glow else (self.glow, self.ink)
        return Wear(glow, ink, flag["material"] or self.material)


@dataclass
class Part:
    part: str
    colour: int
    matrix: np.ndarray
    wear: Wear = Wear()


@dataclass
class Use:
    name: str
    matrix: np.ndarray
    children: list = field(default_factory=list)


@dataclass
class Shape:
    """One part mesh in one colour, split by face colour, sidedness, and whether the faces take the part's own colour."""
    groups: list[tuple[int, bool, bool, np.ndarray, np.ndarray]]
    triangles: int
    cut: Facets


def unit_of(kind: str, size: str | None = None) -> float:
    """File units in one LDU: 1 at scene size, else the real size in metres, or in millimetres for STL."""
    return 1.0 if (size or FIRST_SIZE[kind]) == "scene" else UNITS[kind]


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgb(text: str) -> tuple[float, float, float]:
    text = (text or "#7f7f7f").lstrip("#")
    if len(text) != 6:
        text = "7f7f7f"
    return tuple(int(text[i:i + 2], 16) / 255 for i in (0, 2, 4))  # type: ignore[return-value]


def colour_glow(luminance: int) -> float:
    """How bright a colour's LUMINANCE glows, 0 to 1, as the window draws it."""
    return math.sqrt(max(0, min(255, luminance)) / 255)


def tree(model: Model, key: str, colour: int = MAIN_COLOUR, path: tuple[str, ...] = (), wear: Wear = Wear()) -> list:
    """The placements of a submodel as Parts and Uses, in scene axes and LDU, hidden ones left out."""
    if key in path:
        return []
    out: list = []
    for step in model.submodel(key)["steps"]:
        for item in step["items"]:
            if not isinstance(item, str):
                continue
            p = model.placement(item)
            if p is None or p.get("hidden"):
                continue
            matrix = placement_to_scene(tuple(p["position"]), tuple(p["rotation"]))
            shade = colour if p["colour"] == MAIN_COLOUR else p["colour"]
            inner = model.find(p["part"])
            has = wear.under(p)
            if inner is not None:
                out.append(Use(model.name_of(inner), matrix, tree(model, inner, shade, path + (key,), has)))
            else:
                out.append(Part(p["part"], shade, matrix, has))
    return out


def flat(items: list, outer: np.ndarray | None = None) -> list[Part]:
    outer = np.eye(4) if outer is None else outer
    out: list[Part] = []
    for item in items:
        here = outer @ item.matrix
        if isinstance(item, Use):
            out.extend(flat(item.children, here))
        else:
            out.append(Part(item.part, item.colour, here, item.wear))
    return out


class Builder:
    """Collects part meshes once per part and colour."""

    def __init__(self, mesh_of: Callable[[str], object], look_of: Callable[[int], Look], quads: bool = True, made_of: Callable[[str], Made] | None = None) -> None:
        self.mesh_of = mesh_of
        self.look_of = look_of
        self.made_of = functools.cache(made_of or (lambda identity: Made(identity, (0.6, 0.6, 0.6), False)))
        self.quads = quads
        self.shapes: dict[tuple[str, int], Shape | None] = {}
        self.cut: dict[str, Facets] = {}
        self.missing: list[str] = []

    def facets(self, part: str, mesh) -> Facets:
        key = part.lower()
        if key not in self.cut:
            self.cut[key] = facets(np.asarray(mesh.positions), np.asarray(mesh.normals), np.asarray(mesh.colours), np.asarray(mesh.edges).reshape(-1, 3), self.quads)
        return self.cut[key]

    def shape(self, part: str, colour: int) -> Shape | None:
        key = (part.lower(), colour)
        if key in self.shapes:
            return self.shapes[key]
        try:
            mesh = self.mesh_of(part)
        except Exception:
            mesh = None
        if mesh is None or not len(mesh.colours):
            if part not in self.missing:
                self.missing.append(part)
            self.shapes[key] = None
            return None
        positions = np.asarray(mesh.positions, dtype=np.float32).reshape(-1, 3, 3)
        cut = self.facets(part, mesh)
        normals = cut.corner_normals.reshape(-1, 3, 3)
        codes = np.asarray(mesh.colours, dtype=np.int64).copy()
        own = codes == MAIN_COLOUR
        codes[own | (codes == EDGE_COLOUR)] = colour
        two = np.asarray(mesh.two_sided, dtype=bool) if len(mesh.two_sided) == len(codes) else np.zeros(len(codes), dtype=bool)
        groups = []
        for code in sorted(set(codes.tolist())):
            for sided, main in ((False, True), (False, False), (True, True), (True, False)):
                pick = (codes == code) & (two == sided) & (own == main)
                if pick.any():
                    groups.append((int(code), sided, main, positions[pick].reshape(-1, 3), normals[pick].reshape(-1, 3)))
        made = Shape(groups, int(len(codes)), cut)
        self.shapes[key] = made
        return made


def _quaternion(m: np.ndarray) -> list[float]:
    t = m[0, 0] + m[1, 1] + m[2, 2]
    if t > 0:
        s = math.sqrt(t + 1.0) * 2
        q = [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, 0.25 * s]
    elif m[0, 0] > m[1, 1] and m[0, 0] > m[2, 2]:
        s = math.sqrt(1.0 + m[0, 0] - m[1, 1] - m[2, 2]) * 2
        q = [0.25 * s, (m[0, 1] + m[1, 0]) / s, (m[0, 2] + m[2, 0]) / s, (m[2, 1] - m[1, 2]) / s]
    elif m[1, 1] > m[2, 2]:
        s = math.sqrt(1.0 + m[1, 1] - m[0, 0] - m[2, 2]) * 2
        q = [(m[0, 1] + m[1, 0]) / s, 0.25 * s, (m[1, 2] + m[2, 1]) / s, (m[0, 2] - m[2, 0]) / s]
    else:
        s = math.sqrt(1.0 + m[2, 2] - m[0, 0] - m[1, 1]) * 2
        q = [(m[0, 2] + m[2, 0]) / s, (m[1, 2] + m[2, 1]) / s, 0.25 * s, (m[1, 0] - m[0, 1]) / s]
    size = math.sqrt(sum(v * v for v in q)) or 1.0
    return [round(v / size, 7) for v in q]


def aim(position, focus, up=(0.0, -1.0, 0.0), unit: float = METRES_PER_LDU) -> tuple[list[float], list[float]]:
    """A glTF node translation (in file units) and rotation looking from position to focus, both given in LDraw axes."""
    p = TO_SCENE @ np.asarray(position, dtype=float) * unit
    f = TO_SCENE @ np.asarray(focus, dtype=float) * unit
    u = TO_SCENE @ np.asarray(up, dtype=float)
    back = p - f
    if np.linalg.norm(back) < 1e-9:
        back = np.array([0.0, 0.0, 1.0])
    back /= np.linalg.norm(back)
    right = np.cross(u, back)
    if np.linalg.norm(right) < 1e-9:
        right = np.cross(np.array([0.0, 0.0, 1.0]) if abs(back[1]) > 0.9 else np.array([0.0, 1.0, 0.0]), back)
    right /= np.linalg.norm(right)
    true_up = np.cross(back, right)
    return [round(float(v), 6) for v in p], _quaternion(np.column_stack([right, true_up, back]))


def cameras_of(model: Model) -> list[dict]:
    out = [{"name": v["name"]} | v for v in camera.views_of(model)]
    for number, step in enumerate(model.submodel(model.main)["steps"], 1):
        cam = step.get("camera")
        if isinstance(cam, dict):
            out.append({"name": "Step %d" % number} | cam)
    return out


def lights_of(model: Model) -> list[dict]:
    return [v for v in lights.lights_of(model) if v["enabled"]]


class Glb:
    def __init__(self) -> None:
        self.blob = bytearray()
        self.views: list[dict] = []
        self.accessors: list[dict] = []
        self.images: list[dict] = []
        self.pictures: dict[Path, int] = {}

    def add(self, array: np.ndarray, kind: str = "VEC3", bounds: bool = False) -> int:
        data = np.ascontiguousarray(array, dtype=np.float32).tobytes()
        while len(self.blob) % 4:
            self.blob.append(0)
        self.views.append({"buffer": 0, "byteOffset": len(self.blob), "byteLength": len(data), "target": ARRAY_BUFFER})
        self.blob.extend(data)
        accessor = {"bufferView": len(self.views) - 1, "componentType": FLOAT, "count": int(len(array)), "type": kind}
        if bounds and len(array):
            accessor["min"] = [round(float(v), 6) for v in array.min(axis=0)]
            accessor["max"] = [round(float(v), 6) for v in array.max(axis=0)]
        self.accessors.append(accessor)
        return len(self.accessors) - 1

    def add_index(self, array: np.ndarray) -> int:
        data = np.ascontiguousarray(array, dtype=np.uint32).tobytes()
        while len(self.blob) % 4:
            self.blob.append(0)
        self.views.append({"buffer": 0, "byteOffset": len(self.blob), "byteLength": len(data), "target": INDEX_BUFFER})
        self.blob.extend(data)
        self.accessors.append({"bufferView": len(self.views) - 1, "componentType": COUNTING, "count": int(len(array)), "type": "SCALAR"})
        return len(self.accessors) - 1

    def add_surface(self, pos: np.ndarray, nor: np.ndarray, uv: np.ndarray | None = None) -> dict:
        """Corners with the same place and normal are written once, so a program that reads the file gets joined surfaces."""
        columns = [pos * 100, nor * 1000] + ([] if uv is None else [uv * 1000])
        keys = np.round(np.column_stack(columns)).astype(np.int64)
        _, first, inverse = np.unique(keys, axis=0, return_index=True, return_inverse=True)
        more = {} if uv is None else {"TEXCOORD_0": self.add(uv[first], "VEC2")}
        return {"attributes": {"POSITION": self.add(pos[first], bounds=True), "NORMAL": self.add(nor[first])} | more, "indices": self.add_index(inverse.reshape(-1))}

    def add_picture(self, path: Path) -> int:
        """A PNG as it is on disk, once however many materials show it."""
        if path not in self.pictures:
            while len(self.blob) % 4:
                self.blob.append(0)
            data = path.read_bytes()
            self.views.append({"buffer": 0, "byteOffset": len(self.blob), "byteLength": len(data)})
            self.blob.extend(data)
            self.images.append({"mimeType": "image/png", "bufferView": len(self.views) - 1, "name": path.stem})
            self.pictures[path] = len(self.images) - 1
        return self.pictures[path]


def laid(pos: np.ndarray, size: float) -> np.ndarray:
    """Texture coordinates for a material as the window lays it: from the side a triangle faces most, in the part's own axes."""
    tri = pos.reshape(-1, 3, 3)
    out = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    axis = np.abs(out).argmax(axis=1)
    side = np.where(np.take_along_axis(out, axis[:, None], axis=1)[:, 0] < 0, -1.0, 1.0)[:, None]
    x, y, z = tri[..., 0], tri[..., 1], tri[..., 2]
    across = np.choose(axis[:, None], [-side * z, x, side * x])
    up = np.choose(axis[:, None], [y, -side * z, y])
    return (np.stack([across, -up], axis=-1).reshape(-1, 2) / size).astype(np.float32)


def surfaced(made: Made) -> tuple[float, float]:
    return (1.0, 0.34) if made.metal else (0.0, 0.55)


def seen_colour(look: Look, wear: Wear, made: Made | None) -> tuple[float, float, float]:
    """The colour of faces in the part's own colour, with as much of it in a material as the model asks for."""
    if made is None:
        return look.rgb
    k = wear.spec.get("tint", 0) / 100
    return tuple(m * (1 - k) + c * k for m, c in zip(made.rgb, look.rgb))  # type: ignore[return-value]


def material_of(look: Look, sided: bool, wear: Wear = Wear(), made: Made | None = None, glb: Glb | None = None) -> dict:
    metal, rough = surfaced(made) if made else FINISHES.get((look.finish or "").lower(), (0.0, PLASTIC_ROUGHNESS))
    lit = max(wear.glow, look.glow)
    pictured = made is not None and made.albedo is not None and glb is not None
    k = wear.spec.get("tint", 0) / 100
    rgb = tuple(1 - k + c * k for c in look.rgb) if pictured else seen_colour(look, wear, made)
    alpha = 1.0 if made else look.alpha
    out = {
        "name": (made.name if made else look.name) + (" glowing %d%%" % round(wear.glow * 100) if wear.glow else "") + (" two-sided" if sided else ""),
        "pbrMetallicRoughness": {"baseColorFactor": [round(srgb_to_linear(c), 6) for c in rgb] + [round(alpha, 4)], "metallicFactor": metal, "roughnessFactor": rough},
        "doubleSided": sided,
        "extras": {"ldraw_colour": look.code, "finish": look.finish or "solid"} | ({"material": wear.spec} if made else {}),
    }
    if pictured:
        out["pbrMetallicRoughness"]["baseColorTexture"] = {"index": glb.add_picture(made.albedo)}
        if made.normal is not None:
            out["normalTexture"] = {"index": glb.add_picture(made.normal), "scale": round(wear.spec.get("depth", 100) / 100, 3)}
    if alpha < 1.0:
        out["alphaMode"] = "BLEND"
    if lit:
        shown = hex_rgb(wear.ink) if wear.ink and wear.glow else seen_colour(look, wear, made)
        out["emissiveFactor"] = [round(srgb_to_linear(c) * lit, 6) for c in shown]
    return out


def write_glb(model: Model, builder: Builder, title: str, version: str, size: str | None = None) -> tuple[bytes, dict]:
    unit = unit_of("glb", size)
    grown = unit / METRES_PER_LDU
    near, far = round(0.001 * grown, 6), round(100.0 * grown, 6)
    glb = Glb()
    meshes: list[dict] = []
    mesh_index: dict[tuple[str, int, Wear], int | None] = {}
    corners: dict[tuple, list[dict]] = {}
    materials: list[dict] = []
    material_index: dict[tuple[int, bool, bool, Wear], int] = {}
    nodes: list[dict] = []
    counts = {"parts": 0, "triangles": 0, "vertices": 0}

    def material(code: int, sided: bool, main: bool, wear: Wear) -> int:
        made = builder.made_of(wear.spec["id"]) if main and wear.material else None
        key = (code, sided, made is not None, wear)
        if key not in material_index:
            materials.append(material_of(builder.look_of(code), sided, wear, made, glb))
            material_index[key] = len(materials) - 1
        return material_index[key]

    def mesh(part: str, colour: int, wear: Wear) -> int | None:
        key = (part.lower(), colour, wear)
        if key not in mesh_index:
            shape = builder.shape(part, colour)
            if shape is None:
                mesh_index[key] = None
            else:
                pictured = wear.spec["size"] if wear.material and builder.made_of(wear.spec["id"]).albedo else 0.0
                at_key = (part.lower(), colour, pictured)
                if at_key not in corners:
                    corners[at_key] = [glb.add_surface(pos, nor, laid(pos, pictured) if pictured and main else None) for _code, _sided, main, pos, nor in shape.groups]
                prims = [at | {"material": material(code, sided, main, wear)} for at, (code, sided, main, _pos, _nor) in zip(corners[at_key], shape.groups)]
                meshes.append({"name": "%s %s" % (part, builder.look_of(colour).name), "primitives": prims})
                mesh_index[key] = len(meshes) - 1
        return mesh_index[key]

    def node(item) -> int:
        entry: dict = {"matrix": [round(float(v), 7) + 0.0 for v in item.matrix.T.reshape(16)]}
        if isinstance(item, Use):
            entry["name"] = item.name
            kids = [node(child) for child in item.children]
            if kids:
                entry["children"] = kids
        else:
            entry["name"] = "%s %s" % (item.part.rsplit(".", 1)[0], builder.look_of(item.colour).name)
            found = mesh(item.part, item.colour, item.wear)
            if found is not None:
                entry["mesh"] = found
                shape = builder.shape(item.part, item.colour)
                counts["parts"] += 1
                counts["triangles"] += shape.triangles if shape else 0
        nodes.append(entry)
        return len(nodes) - 1

    root_children = [node(item) for item in tree(model, model.main)]
    nodes.append({"name": title, "children": root_children} | ({} if unit == 1.0 else {"scale": [unit] * 3}))
    scene_nodes = [len(nodes) - 1]
    cams = []
    for cam in cameras_of(model):
        translation, rotation = aim(cam["position"], cam["focus"], cam.get("up", (0.0, -1.0, 0.0)), unit)
        fov = math.radians(float(cam.get("fov", 30.0)))
        wide = camera.ratio_of(cam)
        if str(cam.get("projection", "perspective")).lower() == "orthographic":
            reach = float(np.linalg.norm(np.asarray(cam["position"]) - np.asarray(cam["focus"]))) * unit * math.tan(fov / 2)
            cams.append({"name": cam["name"], "type": "orthographic", "orthographic": {"xmag": round(reach * (wide or 1.0), 6), "ymag": round(reach, 6), "znear": near, "zfar": far}})
        else:
            cams.append({"name": cam["name"], "type": "perspective", "perspective": ({"aspectRatio": round(wide, 6)} if wide else {}) | {"yfov": round(fov, 6), "znear": near, "zfar": far}})
        nodes.append({"name": cam["name"], "camera": len(cams) - 1, "translation": translation, "rotation": rotation})
        scene_nodes.append(len(nodes) - 1)
    lamps = []
    for light in lights_of(model):
        kind = LIGHT_KINDS.get(light.get("kind", "point"), "point")
        made = {"name": light.get("name", "Light"), "type": kind, "color": [round(srgb_to_linear(c), 4) for c in hex_rgb(light.get("colour", "#ffffff"))], "intensity": float(light.get("intensity", 1.0))}
        if kind == "spot":
            outer = math.radians(float(light.get("angle", 45.0)) / 2)
            made["spot"] = {"innerConeAngle": round(outer * lights.core_of(light), 6), "outerConeAngle": round(outer, 6)}
        if kind != "directional":
            made["intensity"] *= grown * grown
            if light["range"] > 0:
                made["range"] = max(round(light["range"] * unit, 6), 1e-6)
        lamps.append(made)
        translation, rotation = aim(light["position"], light.get("target", (0.0, 0.0, 0.0)), unit=unit)
        nodes.append({"name": made["name"], "extensions": {"KHR_lights_punctual": {"light": len(lamps) - 1}}, "translation": translation, "rotation": rotation})
        scene_nodes.append(len(nodes) - 1)
    counts["vertices"] = counts["triangles"] * 3
    doc: dict = {
        "asset": {"version": "2.0", "generator": "FormBlocks %s" % version, "extras": {"title": title, "units": "ldu" if unit == 1.0 else "m", "ldu_m": METRES_PER_LDU}},
        "scene": 0,
        "scenes": [{"name": title, "nodes": scene_nodes}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": materials,
        "buffers": [{"byteLength": len(glb.blob)}],
        "bufferViews": glb.views,
        "accessors": glb.accessors,
    }
    if glb.images:
        doc["images"] = glb.images
        doc["samplers"] = [{"wrapS": REPEAT, "wrapT": REPEAT}]
        doc["textures"] = [{"source": i, "sampler": 0} for i in range(len(glb.images))]
    if cams:
        doc["cameras"] = cams
    if lamps:
        doc["extensionsUsed"] = ["KHR_lights_punctual"]
        doc["extensions"] = {"KHR_lights_punctual": {"lights": lamps}}
    text = json.dumps(doc, separators=(",", ":")).encode("utf-8")
    text += b" " * (-len(text) % 4)
    blob = bytes(glb.blob) + b"\0" * (-len(glb.blob) % 4)
    total = 12 + 8 + len(text) + 8 + len(blob)
    data = struct.pack("<III", GLB_MAGIC, 2, total) + struct.pack("<II", len(text), JSON_CHUNK) + text + struct.pack("<II", len(blob), BIN_CHUNK) + blob
    counts["cameras"], counts["lights"] = len(cams), len(lamps)
    return data, counts


def _placed(builder: Builder, model: Model):
    for item in flat(tree(model, model.main)):
        shape = builder.shape(item.part, item.colour)
        if shape is None:
            continue
        rot, move = item.matrix[:3, :3], item.matrix[:3, 3]
        mirrored = np.linalg.det(rot) < 0
        upright = np.linalg.pinv(rot)
        for code, sided, _main, pos, nor in shape.groups:
            points = pos.astype(np.float64) @ rot.T + move
            normals = nor.astype(np.float64) @ upright
            length = np.linalg.norm(normals, axis=1, keepdims=True)
            length[length == 0] = 1
            normals = normals / length
            if mirrored:
                points = points.reshape(-1, 3, 3)[:, (0, 2, 1)].reshape(-1, 3)
                normals = normals.reshape(-1, 3, 3)[:, (0, 2, 1)].reshape(-1, 3)
            yield item, code, sided, points, normals


def _mtl(code: int, wear: Wear, worn: list[Wear]) -> str:
    """A short name for each look: the colour, how it glows, and a number for a glow colour or a material of its own."""
    lit = round(wear.glow * 100)
    name = "c%d_glow%d" % (code, lit) if lit else "c%d" % code
    if not wear.ink and not wear.material:
        return name
    if wear not in worn:
        worn.append(wear)
    return "%s_look%d" % (name, worn.index(wear) + 1)


def write_obj(model: Model, builder: Builder, title: str, version: str, mtl_name: str, size: str | None = None) -> tuple[bytes, bytes, dict]:
    unit = unit_of("obj", size)
    lines = ["# %s, written by FormBlocks %s" % (title, version), "# units: %s, +Y up" % ("LDraw units" if unit == 1.0 else "metres"), "mtllib %s" % mtl_name]
    used: dict[str, tuple[Look, Wear, Made | None]] = {}
    worn: list[Wear] = []
    vertex = shade = 1
    counts = {"parts": 0, "triangles": 0, "quads": 0}
    for item in flat(tree(model, model.main)):
        shape = builder.shape(item.part, item.colour)
        if shape is None:
            continue
        cut = shape.cut
        counts["parts"] += 1
        lines.append("o %s_%d" % (item.part.rsplit(".", 1)[0], counts["parts"]))
        rot = item.matrix[:3, :3]
        turned = -1 if np.linalg.det(rot) < 0 else 1
        normals = cut.normals @ np.linalg.pinv(rot)
        length = np.linalg.norm(normals, axis=1, keepdims=True)
        length[length == 0] = 1
        lines.extend("v %.6f %.6f %.6f" % tuple(v) for v in (cut.points @ rot.T + item.matrix[:3, 3]) * unit)
        lines.extend("vn %.4f %.4f %.4f" % tuple(n) for n in normals / length)
        plain = Wear(item.wear.glow, item.wear.ink)
        made = builder.made_of(item.wear.spec["id"]) if item.wear.material else None
        codes = [(item.colour if c in (MAIN_COLOUR, EDGE_COLOUR) else c, made is not None and c == MAIN_COLOUR) for c in cut.colours]
        now = group = None
        for at in sorted(range(len(cut.faces)), key=lambda i: (codes[i], cut.groups[i])):
            if codes[at] != now:
                now = codes[at]
                wear = item.wear if now[1] else plain
                name = _mtl(now[0], wear, worn)
                used.setdefault(name, (builder.look_of(now[0]), wear, made if now[1] else None))
                lines.append("usemtl %s" % name)
            if cut.groups[at] != group:
                group = cut.groups[at]
                lines.append("s %d" % group)
            corners, shades = cut.faces[at]
            lines.append("f " + " ".join("%d//%d" % (vertex + a, shade + b) for a, b in list(zip(corners, shades))[::turned]))
            counts["quads"] += len(corners) == 4
        vertex += len(cut.points)
        shade += len(cut.normals)
        counts["triangles"] += shape.triangles
    mtl = ["# materials for %s" % title]
    for name, (look, wear, made) in sorted(used.items(), key=lambda row: (row[1][0].code, row[0])):
        metal, rough = surfaced(made) if made else FINISHES.get((look.finish or "").lower(), (0.0, PLASTIC_ROUGHNESS))
        shine = max(wear.glow, look.glow)
        rgb = seen_colour(look, wear, made)
        lamp = hex_rgb(wear.ink) if wear.ink and wear.glow else rgb
        mtl += ["newmtl %s" % name, "# %s" % (made.name if made else look.name), "Kd %.4f %.4f %.4f" % rgb]
        mtl += ["Ke %.4f %.4f %.4f" % tuple(c * shine for c in lamp)] if shine else []
        mtl += ["Ks %.2f %.2f %.2f" % ((0.6,) * 3 if metal else (0.15,) * 3), "Ns %d" % int((1 - rough) * 200), "d %.4f" % (1.0 if made else look.alpha), "illum 2", "Pr %.2f" % rough, "Pm %.2f" % metal, ""]
    return ("\n".join(lines) + "\n").encode("utf-8"), ("\n".join(mtl) + "\n").encode("utf-8"), counts


def write_stl(model: Model, builder: Builder, title: str, size: str | None = None) -> tuple[bytes, dict]:
    """Binary STL with +Z up: in millimetres, as slicers expect, or one unit to the LDU at scene size."""
    unit = unit_of("stl", size)
    chunks = []
    count = parts = 0
    for _item, _code, _sided, pos, _nor in _placed(builder, model):
        parts += 1
        sized = pos * unit
        zup = np.column_stack([sized[:, 0], -sized[:, 2], sized[:, 1]]).astype(np.float32).reshape(-1, 3, 3)
        normal = np.cross(zup[:, 1] - zup[:, 0], zup[:, 2] - zup[:, 0])
        size = np.linalg.norm(normal, axis=1, keepdims=True)
        size[size == 0] = 1
        normal = (normal / size).astype(np.float32)
        record = np.zeros(len(zup), dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")])
        record["n"], record["v"] = normal, zup
        chunks.append(record.tobytes())
        count += len(zup)
    head = ("FormBlocks STL, %s, +Z up: " % ("LDraw units" if unit == 1.0 else "millimetres") + title).encode("ascii", "replace")[:80].ljust(80, b" ")
    return head + struct.pack("<I", count) + b"".join(chunks), {"parts": parts, "triangles": count}
