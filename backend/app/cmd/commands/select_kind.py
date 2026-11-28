from app.cmd import args, fitting
from app.cmd.commands.select import ADD, _answer, _pickable, _visible, choose
from app.cmd.registry import CommandError, Param, command
from app.connect import Placed, Pose, joined, neighbours
from app.doc.model import key_of
from app.services import connect_host

REACH = 2.0
FROM = Param("ids", "array", "Placement ids such as p12, in the submodel being edited; the selection when left out.", False, args.ID_MAX, items="string", min_items=0)


def _from(doc, ids: list | None, what: str) -> list[str]:
    chosen = _pickable(doc, ids) if ids else doc.selection()
    if not chosen:
        raise CommandError("ids: give placements to %s, or select some first." % what)
    return chosen


@command(
    "select.by_part_colour",
    "Select Same Part and Colour",
    "Select every visible placement that matches one of the given placements, or of the selection, in both its part and its colour; a printed part is a different part.",
    params=(FROM, ADD),
    kind="view",
)
def select_by_part_colour(doc, ids: list | None = None, add: bool | None = None) -> dict:
    wanted = {(key_of(doc.model.placement(pid)["part"]), doc.model.placement(pid)["colour"]) for pid in _from(doc, ids, "match")}
    choose(doc, [pid for pid in _visible(doc) if (key_of(doc.model.placement(pid)["part"]), doc.model.placement(pid)["colour"]) in wanted], add)
    return _answer(doc)


def _placed(doc, pid: str) -> Placed | None:
    record = doc.model.placement(pid)
    if doc.model.find(record["part"]) is not None:
        return None
    return Placed.of(pid, 0, Pose.from_ldraw(record["position"], record["rotation"]), connect_host.service().info(record["part"]))


@command(
    "select.attached",
    "Select Attached",
    "Select the given placements, or the selection, and every visible placement joined to them through seated connectors, however far the chain goes; a use of a submodel joins nothing.",
    params=(FROM, ADD),
    kind="view",
)
def select_attached(doc, ids: list | None = None, add: bool | None = None) -> dict:
    start = _from(doc, ids, "start from")
    key = doc.editing
    stamp = fitting.stamp_of(doc)
    hidden = set(connect_host.hidden(doc.model, key, stamp))
    visible = set(_visible(doc))
    hash_ = connect_host.hash_of(doc.model, key, stamp)
    found = list(start)
    seen = set(start)
    frontier = list(start)
    while frontier:
        pid = frontier.pop()
        here = _placed(doc, pid)
        if here is None:
            continue
        for other in neighbours(hash_, here.info, here.pose, reach=REACH, exclude=hidden | seen):
            if other.key in seen or other.key not in visible:
                continue
            if joined(here, other):
                seen.add(other.key)
                found.append(other.key)
                frontier.append(other.key)
    choose(doc, found, add)
    return _answer(doc)
