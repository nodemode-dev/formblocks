from __future__ import annotations

from pathlib import Path

from app.cmd.registry import CommandError, Param, command
from app.doc import files
from app.manual import formdesign_doc
from app.services import formdesign_link


@command(
    "manual.formdesign_status",
    "FormDesign Status",
    "Look for FormDesign, which makes manual.fdes and manual.pdf: the place chosen in Preferences (formdesign_path), the FORMBLOCKS_FORMDESIGN variable, the FormDesign that is open, the installed app, FormDesign's source folder, then the PATH."
    " Answers found; how (setting, variable, running, installed, source or path); path; version; running; can_make and can_open; when something is wrong a reason (missing, setting, core or mobile) with the problem in a sentence and what to do;"
    " the last document FormBlocks made (last) and how opening it went (opening: state none, waiting, opened or failed). Reads only.",
    kind="read",
)
def formdesign_status(doc) -> dict:
    last = formdesign_doc.last_made()
    return formdesign_link.status() | {"last": str(last) if last else None}


@command(
    "manual.open_in_formdesign",
    "Open Manual in FormDesign",
    "Open a manual.fdes in FormDesign to edit it there: in the FormDesign that is open, which asks the person first in its own window, else by starting the app with the file. With no file, opens the last one manual.make wrote."
    " Answers state: opened, or waiting while FormDesign asks (manual.formdesign_status then says how it went). Changes nothing in the model.",
    params=(Param("file", "string", "The full path of the .fdes file, or of a folder holding manual.fdes; the last one made when left out.", False, 4096),),
    kind="file",
)
def open_in_formdesign(doc, file=None) -> dict:
    if file:
        try:
            path = files.resolve(file, "file")
        except files.FileProblem as err:
            raise CommandError(str(err)) from None
        if path.is_dir():
            path = formdesign_doc.newest(path) or path / "manual.fdes"
    else:
        path = formdesign_doc.last_made()
        if path is None:
            raise CommandError("file: no manual has been made for FormDesign yet. Make the manual first, with FormDesign turned on.")
    if Path(path).suffix.lower() != ".fdes":
        raise CommandError("file: %s is not a FormDesign document (.fdes)." % path)
    if not path.is_file():
        raise CommandError("file: %s does not exist. Make the manual again." % path)
    try:
        return formdesign_link.open_document(path)
    except formdesign_link.LinkProblem as err:
        raise CommandError(str(err)) from None
