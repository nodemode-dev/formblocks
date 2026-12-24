---
name: add-command
description: Adds or changes a command in FormBlocks's one catalogue, so the window, the command line, the MCP server and the skill references all gain it at once. Use when adding a command, changing its parameters or title, or marking it read-only.
---

# Add a command

Load `sub-skills/laws-and-logs/SUB-SKILL.md` first. A command is the only way anything changes the document: the window, `./formblocks cli`, the MCP server and the agent dock all reach the engine through the same catalogue, so a command added here appears everywhere at once. Adding one is one change in one place, followed by `./formblocks agents sync`.

## Where commands live

- `backend/app/cmd/registry.py`: the `@command` decorator, `Param`, `CommandError`, and the catalogue every surface reads. Do not edit it to add a command.
- `backend/app/cmd/commands/`: one module per area (`model.py`, `part.py`, `pointer.py` for the commands that take a pointer ray, `select.py`, `step.py`, `submodel.py`, `connect.py`, `library.py`, `colours.py`, `switches.py`, `info.py` for model information and the parts list, `picture.py`, `lights.py`, `scene.py`, `saved_views.py`, `anim.py`, `paths.py`, `play.py`, the six `manual*.py`, `workspace.py`, and more: list the folder). `registry.load_modules()` imports every module in this package, so a new module needs no list edited anywhere. Shared parameter checks are in `backend/app/cmd/args.py`, the snapping helpers in `backend/app/cmd/fitting.py` and the drag and ray placing in `backend/app/cmd/placing.py`, beside the package so the loader does not take them for commands.
- A command whose work needs the window (a picture) asks it through a broker and lets go of the document's lock while it waits: `sub-skills/picture-round-trip/SUB-SKILL.md`. What can be checked before the person is asked (the window, a name, a limit) goes into a `@precheck("area.verb")` function beside the command; it runs only for the kinds that ask, so a `read` command that needs the window checks for it itself.
- `backend/app/automation/granted.py`: a command that reads or writes a file at a path the caller gives is listed in `PATHS` with that parameter, so an outside agent's call is refused, unasked, when the path is outside the folders it may use or would write over a file. A command that starts another program or sends something out belongs in `ASK_EVERY_TIME`. Leaving a new command out is a hole, not a detail: say in the hashout log why, if you mean to.
- `backend/app/cmd/runner.py`: runs a command by name, the way its kind says. A `change` runs inside `doc.change(title, ...)`, which records the difference as one undo step, bumps the revision, saves and tells the window; if the command raises, the model is put back. A `view` runs inside `doc.look`, which moves the revision when the selection, the step shown or the path changed, with no undo step. A `read`, `file` or `setting` command runs under the document's lock; file commands call `doc.replace` or `doc.mark_saved` themselves.

## Steps

1. Pick an id in the form `area.verb` (`step.rename`), a title in title case (`Rename Step`), one sentence that says what it does and a kind: `read`, `view`, `change`, `file` or `setting` (something the person keeps for every model: it waits for the person and is no undo step), as `spec/SPEC.md` 0.3 and 16.2 decide. Every command needs all of them (clause 5.2 of the Form App Contract).
2. Write the function in the area's module, or a new module under `backend/app/cmd/commands/`:

   ```python
   @command(
       "step.rename",
       "Rename Step",
       "Name a step, or clear its name with an empty name.",
       params=(Param("step", "integer", "The step's number, from 1."), Param("name", "string", "The new name.", True, 200)),
   )
   def rename(doc, step: int, name: str) -> dict:
       ...
       return {"step": step, "name": name}
   ```

   The function takes the document and the parameters by name and returns a small dict. It refuses bad input with `CommandError("A plain sentence.")`, which every surface shows as it is; name the parameter in it. Parameter types are `string`, `integer`, `number`, `boolean`, `object` and `array` (with `items` and lengths); give strings a maximum length. Pass `kind="read"` for a command that only reads and `kind="view"` for one that changes only the view.

   Write the sentence and every parameter's text for an agent that sees nothing else: the choices, the limits, the unit, the axes, and what happens when it is left out. Do not share a text between an `add` and a `set` command when "left out" means a default in one and "stays as it is" in the other. No angle brackets: the texts are copied into a skill pack; write `[id]`. An outside agent may send at most 400 characters in one argument, because the person is shown all of it, so a command must not need one long object.
3. Change only the model through `doc.model` (`edit_placement`, `edit_submodel`, `insert`, `take_out`: values are copied on write, so never change one in place) or the view in `doc.view`; never write files, start processes or keep state of your own there. Set `doc.label` for an undo label such as "Move 3 parts". Anything the window must show comes from the document, never from the command's return value alone.
4. Run `./formblocks agents sync`. It rewrites `agents/manifest.json` and the generated tool reference in the formblocks-driving pack, and mirrors the skills. The MCP server gains one tool for the command; read its name from `tools/list`, never guess it.
5. Verify: the selfcheck (its `commands` count goes up by one), `./formblocks cli commands [id]` to see the entry, `./formblocks cli run [id] key=value --settings-dir ''` once on a throwaway folder, `./formblocks agents sync --check`, then `scripts/mcp_smoke.py`. Log the decision in `backend/HASHOUT_LOG.md` in the same commit.
6. Keep the documents in step: `spec/SPEC.md` section 21.2 lists every catalogue command with its kind, and a command added is added there in the same change (`sub-skills/clean-room-and-spec/SUB-SKILL.md`). Tell whoever owns the formblocks-driving pack, so the sub-skill for that area names the new command.

## Changing a command

An id is permanent once released: agents and saved scripts call it. Add a parameter as optional, never retype or remove one; give a replacement command a new id and keep the old one until the owner says otherwise. Run `agents sync` after any change to a title, a sentence or a parameter.
