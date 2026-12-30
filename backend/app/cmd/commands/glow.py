from app.cmd import args
from app.cmd.registry import CommandError, Param, command
from app.doc import surface, views


@command(
    "part.glow",
    "Glow",
    "Make placements glow, in their own colour unless another is given, so parts of several colours glow each in its own: 0 is off and 100 the brightest. How strongly every glow of the model shines together is scene.set's glow, halo and glow_light. The glow is part of the model, reaches every part inside a use of a submodel, lights what stands around it in Render Image, and is kept in project and LDraw files. Colours the parts library gives a LUMINANCE glow by themselves. One undo step.",
    params=(
        args.ids_param(),
        Param("level", "integer", "How bright, 0 to 100; 0 stops the glow."),
        Param("colour", "string", "The colour it glows in as #RRGGBB, or own for the part's own colour, which is what a new glow has. Left out, a glow keeps the colour it has.", False, 7),
    ),
)
def glow(doc, level: int, ids: list | None = None, colour: str | None = None) -> dict:
    if not 0 <= level <= 100:
        raise CommandError("level is a whole number from 0 to 100, not %d." % level)
    try:
        ink = None if colour is None else surface.ink(colour)
    except surface.SurfaceProblem as err:
        raise CommandError(str(err)) from None
    chosen = args.ids(doc, ids)
    changed = []
    for pid in chosen:
        was = args.placement(doc, pid)
        wanted = (was.get("glow_colour", "") if ink is None else ink) if level else ""
        if (was.get("glow", 0), was.get("glow_colour", "")) == (level, wanted):
            continue
        placement = doc.model.edit_placement(pid)
        for field, value in (("glow", level), ("glow_colour", wanted)):
            if value:
                placement[field] = value
            else:
                placement.pop(field, None)
        changed.append(pid)
    doc.label = "Glow %d%% on %s" % (level, args.count(len(chosen))) if level else "Stop Glow on %s" % args.count(len(chosen))
    return {"placements": [views.placement_json(doc.model, pid) for pid in chosen], "changed": changed}
