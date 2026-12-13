from app.cmd.registry import CommandError, Param, command
from app.doc import events
from app.doc.tabs import TabProblem, tabs

TAB = Param("id", "string", "A model's id as tabs.list gives it.", True, 16)


def _told(active) -> dict:
    listing = tabs().listing()
    events.publish({"type": "tabs", "tabs": listing, "active": active.tab})
    events.publish({"type": "doc", "revision": active.revision, "tab": active.tab})
    return {"tabs": listing, "active": active.tab}


@command("tabs.list", "Open Models", "List the models open in FormBlocks, one per tab, in the tabs' order: each one's id, file name and path (null until saved), whether it has unsaved changes, how many parts it has, and which one is shown. Every other command works on the model shown.", kind="read")
def listing(doc) -> dict:
    return {"tabs": tabs().listing(), "active": tabs().active().tab}


@command("tabs.new", "New Tab", "Open a new tab with a new empty model and show it; the models already open stay open, each with its own undo history.", kind="file")
def new_tab(doc) -> dict:
    try:
        return _told(tabs().open_new())
    except TabProblem as err:
        raise CommandError(str(err)) from None


@command("tabs.switch", "Show Tab", "Show another open model, by its id from tabs.list; every command then works on it. Nothing is saved or lost.", params=(TAB,), kind="file")
def switch(doc, id: str) -> dict:
    try:
        return _told(tabs().switch(str(id)))
    except TabProblem as err:
        raise CommandError(str(err)) from None


@command(
    "tabs.close",
    "Close Tab",
    "Close an open model, by its id from tabs.list. A model with unsaved changes is refused unless discard is true. Closing the last tab leaves one new empty model open.",
    params=(TAB, Param("discard", "boolean", "true to close it even with unsaved changes, which are lost.", False)),
    kind="file",
)
def close(doc, id: str, discard: bool | None = None) -> dict:
    held = tabs()
    try:
        target = held.get(str(id))
    except TabProblem as err:
        raise CommandError(str(err)) from None
    if target.dirty and not discard:
        raise CommandError("%s has unsaved changes; save it first, or close it with discard true." % (target.file or "This model"))
    return _told(held.close(str(id)))


def _step(by: int) -> dict:
    held = tabs()
    order = [t["id"] for t in held.listing()]
    at = order.index(held.active().tab)
    return _told(held.switch(order[(at + by) % len(order)]))


@command("tabs.next", "Next Tab", "Show the open model in the next tab, wrapping round after the last.", kind="file")
def next_tab(doc) -> dict:
    return _step(1)


@command("tabs.prev", "Previous Tab", "Show the open model in the previous tab, wrapping round before the first.", kind="file")
def prev_tab(doc) -> dict:
    return _step(-1)
