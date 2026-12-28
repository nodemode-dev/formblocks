from app.cmd import args
from app.cmd.registry import CommandError, Param, command
from app.doc import views


@command(
    "part.glow",
    "Glow",
    "Make placements glow in their own colour, so parts of several colours glow each in its own: 0 is off and 100 the brightest. The glow is part of the model, reaches every part inside a use of a submodel, lights what stands around it in Render Image, and is kept in project and LDraw files. Colours the parts library gives a LUMINANCE glow by themselves. One undo step.",
    params=(args.ids_param(), Param("level", "integer", "How bright, 0 to 100; 0 stops the glow.")),
)
def glow(doc, level: int, ids: list | None = None) -> dict:
    if not 0 <= level <= 100:
        raise CommandError("level is a whole number from 0 to 100, not %d." % level)
    chosen = args.ids(doc, ids)
    changed = [pid for pid in chosen if args.placement(doc, pid).get("glow", 0) != level]
    for pid in changed:
        placement = doc.model.edit_placement(pid)
        if level:
            placement["glow"] = level
        else:
            placement.pop("glow", None)
    doc.label = "Glow %d%% on %s" % (level, args.count(len(chosen))) if level else "Stop Glow on %s" % args.count(len(chosen))
    return {"placements": [views.placement_json(doc.model, pid) for pid in chosen], "changed": changed}
