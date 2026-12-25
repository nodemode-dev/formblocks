# Errors and what to do about each

## Contents

- Exit codes of the command line
- How an MCP call fails
- Refusals by the person
- Refusals by a command
- Answers that succeed but need a second look

A failed call changes nothing: the model, the selection and the history are as they were. So the right move after any error is to read the sentence, fix the call, and send it once.

## Exit codes of the command line

| Exit | Meaning | What to do |
| --- | --- | --- |
| 0 | The command did what was asked. The JSON has `"ok": true`. | Read the result. |
| 1 | The command failed or was refused; `"ok": false` and `"error"` holds one sentence. | Fix what the sentence names. |
| 2 | A usage mistake: an unknown subcommand or a malformed option. A sentence goes to standard error. | Read `./formblocks cli --help`. |

## How an MCP call fails

| What comes back | Code | Meaning | What to do |
| --- | --- | --- | --- |
| A JSON-RPC error, "Unknown tool: ..." | -32602 | The tool name is not in `tools/list`. | Read `formblocks_list_commands`; call `formblocks_execute` with a listed id. |
| A JSON-RPC error, "Missing required argument ...", "Unknown argument ...", "Argument ... must be a ..." | -32602 | The arguments do not match the tool's schema. Nothing ran. | Fix the argument names and types. |
| A JSON-RPC error, "Method not found" | -32601 | Not an MCP method the server has. | Use `tools/list` and `tools/call`. |
| A JSON-RPC error, "Parse error" | -32700 | The line was not JSON. | Send one JSON object per line. |
| A JSON-RPC error, "Unsupported protocol version" | -32022 | The client asked for a protocol version the server does not speak; the error lists the supported ones. | Initialise with one of them. |
| A JSON-RPC error, "FormBlocks is not accepting connections at ..." | -32603 | The bridge started with `--connect` found no engine. The call did not run. | Ask the person to start FormBlocks, or run the server headless for reading. |
| A JSON-RPC error, "The reply was lost, so this call may have run" | -32603 | The engine stopped answering in the middle of a call. | Read the model (`cmd_model_tree`) before sending it again. |
| A JSON-RPC error, "Cannot read the window key file" | -32603 | The bridge cannot find the running engine's data folder. | Give the same `FORMBLOCKS_DATA_DIR` the app uses. |
| A tool result with `isError: true` and `"refused": true` | none | The person, or the absence of a person, stopped the change. See below. | Do not resend it unchanged. |
| A tool result with `isError: true` and `"ok": false` | none | The command refused the call. See below. | Fix what the sentence names. |

## Refusals by the person

These come back only for `change`, `file` and `setting` commands and for undo and redo, sent from outside the window.

| The sentence says | Why | What to do |
| --- | --- | --- |
| "The person declined this change in the FormBlocks window." | They chose Deny. | Say what you meant to do and let them choose. Do not try it another way. |
| "Nobody answered in the FormBlocks window within 90 seconds" | Nobody was looking. | Ask the person to look at the window, then send it once more. |
| "The person has blocked outside agents in FormBlocks." | Their standing choice is `blocked`. | Stop changing the model; reading still works. |
| "FormBlocks is not open, so nobody can allow this change." | The server is headless and the person has not allowed this program always. | Ask the person to start the app. |
| "No FormBlocks window is open, so nobody can allow this change." | The engine runs without a window. | Ask the person to open the window. |
| "... is outside the folders an agent may use, so nothing was asked and nothing changed." | The path is not in the open model's folder or the agent folder. | Use a folder `formblocks_folders` lists, or ask the person to save there themselves. |
| "... already exists, and an agent never writes over a file" | The name is taken. | Choose a new name. |
| "The arguments of this call are too long to show the person in full, so it was not asked" | An argument over 400 characters, or more than 16 of them. | Split the call. For long `ids`, select the parts with `select.set` and leave `ids` out; for an animation, save the clips first and the camera after, by `id`. |
| "An agent opened this model, so it may not save over the person's file" | `model.save` on a model you opened. | `model.save_as` with a new name. |

## Refusals by a command

A command's sentence starts with the parameter it is about (`part:`, `on:`, `ids:`), so the fix is in that argument.

| The sentence starts or says | What to do |
| --- | --- |
| "part: ... is not in the LDraw parts library in use" | Search with `parts.search` and place the number it answers. A number with letters (`3068b`) is a different part from the bare number. |
| "No LDraw parts library is installed" | Nothing can be placed. Tell the person; only they can find or fetch the library (`sub-skills/parts-library/SUB-SKILL.md`). |
| "position: give a position, a placement to seat on (on), or a pointer ray" | `part.place` needs `position` or `on`. |
| "position: the part would overlap ... by ... LDU with the overlap check on, so it was not placed." | The person's overlap check is on and the place is taken by more than 1 LDU of real shape. Pick another place; a part whose surface is not closed can be refused where it should fit, so tell the person if that happens. |
| "... must stay within 1000000 LDU of the origin" | A position or offset is out of range: check signs and units. |
| "on: ... has no free connector that ... can seat on" | Every stud of that placement is taken. Seat on another placement, or give a position. |
| "on: ... is hidden" | Hidden parts offer no connectors. Show it with `part.show` first, or use a position. |
| "on: ... is in ..., not in ..." | `on` must name a placement in the submodel the part goes into. |
| "ids: there is no placement ..." | The id is wrong or was deleted. Read `model.tree` for current ids. |
| "ids: give placement ids, or select parts first." | Pass `ids`; do not rely on the selection unless you set it. |
| "... is hidden; show it before selecting it." | Show it, or leave it out. |
| "... is not in ..., the submodel being edited." | Selection commands act inside the submodel being edited: `submodel.enter` or `submodel.leave` first. |
| "colour must be a colour code from 0" | Use a code from `colours.list`. |
| "rotation is flat (its determinant is zero)" | The nine numbers do not make a turn. Leave `rotation` out for no turn, or use `[0,0,1, 0,1,0, -1,0,0]` for a quarter turn about Y and `[0,0,-1, 0,1,0, 1,0,0]` for the other. |
| "axis must be x, y or z" | `part.rotate` takes the letter of an LDraw axis. |
| "step must be from 1 to ..." | Read `step.list`. For `part.place`, one past the last step starts a new step. |
| "step: ... has one step, which cannot be deleted." | A submodel keeps at least one step. |
| "discard: the open model has unsaved changes" | Ask the person whether to save first; pass `discard: true` only after they say to drop the changes. |
| "path: the model has no project file yet" | `model.save` needs a project file; use `model.save_as` with a `.fblk` path. |
| "name: the model already has a block named ..." | Pick another submodel name. |
| "part: ... holds ..., so a use of it there would hold itself." | A submodel cannot contain itself. Place it in another submodel. |
| "with_uses: ... has ... uses" | `submodel.delete` keeps a used submodel unless `with_uses` is true. Ask before deleting uses. |
| "index must be from 1 to ..." or "step.goto takes a step number in index or one of first, previous, next, last in to, not both or neither." | Give exactly one of `index` and `to` (`sub-skills/step-walking/SUB-SKILL.md`). |
| "scope is one of model, submodel, step, this_step." | `parts.list` and `parts.list_save` take those four words only. |
| "path must end in .csv, .tsv or .txt, not ..." | `parts.list_save` writes those three kinds of file. |
| "No FormBlocks window is open, and the engine cannot draw by itself" | Pictures, renders, `play.*`, `manual.make`, `workspace.show` and `manual.preview` without `draw: false` need the window. Ask the person to open FormBlocks. |
| "name: there is no light called ...; the lights are ..." | The sentence lists the names there are; use one of them. The same holds for cameras, animations and paths. |
| "name: an animation is already called ..." | Give another name, the saved one's `id` to change it, or `replace: true` to overwrite it. |
| "values.layout... is a whole number from ... to ..." | A manual's look has limits: read `manual.layout_options`. Nothing of the call was kept. |
| "formats: FormDesign was not found on this computer." | Leave `formats` out or ask for `html` (`sub-skills/building-manuals/SUB-SKILL.md`). |
| "There is nothing to export yet" | The person has saved no workspace and made no panel. |
| "path must end in .png, not ..." or "width and height: give both, or neither" | Fix the picture's path or size. |
| "folder is not an existing folder: ..." | `picture.steps` writes into a folder that exists; ask the person for one. |
| "grab: ... is a use of a submodel, which has no connectors to seat by" | Move uses with `part.move` or `part.set_transform` (`sub-skills/moving-parts/SUB-SKILL.md`). |
| "direction: the pointer ray meets no part and never reaches the ground" | The ray points away from the model, usually a ray in LDraw axes sent to a command that takes the scene's. |
| "There is no command ..." | The id is wrong; read the catalogue. |
| "... needs ... (...)" or "... takes no parameter ..." | A required parameter is missing, or a name is wrong; read the command's entry. |

## Answers that succeed but need a second look

- `part.place` answering `"seated": false`: the part did not join anything. With the overlap check off (its first setting) it was put on the grid step instead and may float in the air or sit inside another part. Undo it and fix the position, unless a loose part is what you meant.
- `part.place` with `on` seating on a different part of the target than you wanted: `on` takes the first free studs nearest the target's middle. Give a position for an exact place.
- `overlap.check` answering a `count` above 0: two parts share space. Undo the newer one or move it. A `nested_count` above 0 is not a fault: those parts sit in each other's hollows by design, and are listed only with `nested: true`.
- `model.open` answering an `issueCount` above 0: some lines could not be read; `model.report` lists them. The rest of the file opened.
- A JSON-RPC timeout on a `change` sent from outside: the person may still have the question open. Read the model before sending again.
