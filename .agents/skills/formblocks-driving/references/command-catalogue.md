# FormBlocks command catalogue

Written by `./formblocks agents sync` from the engine's command catalogue; never edit it by hand. `./formblocks agents check` fails when it differs from the catalogue.

## MCP tools

| Tool | Reads only | What it does |
| --- | --- | --- |
| `formblocks_execute` | no | Run any command by name with a JSON object of its parameters, for example {command: 'part.place', params: {part: '3001', colour: 4, position: [0, 0, 0]}}. formblocks_list_commands gives the names and parameters. Returns {ok, command, result, revision}. |
| `formblocks_get_doc` | yes | Read the whole open model: {model: {main, submodels, data}, selection, step, steps, submodel, editing, path, kind, dirty, undo, redo, revision}, each submodel with its steps and placements (id, part, colour, position, rotation, hidden). The revision rises with every change, undo and redo included. |
| `formblocks_list_commands` | yes | List the command catalogue: each command's name, title, one-sentence summary, typed parameters, whether it only reads, and the cmd_* tool that runs it. An optional filter keeps the commands whose name, title or summary contains the word. |
| `formblocks_redo` | no | Redo changes that formblocks_undo took back, one step each. A new change after an undo empties what can be redone. Returns {revision, labels, label}. |
| `formblocks_status` | yes | Read what this FormBlocks is: its version, the model's revision, placement count, file and unsaved mark, how many commands there are, its data folder, whether the window's engine is running, and the person's standing choice for outside agents (ask, allowed or blocked). Call it first. |
| `formblocks_undo` | no | Undo the last changes, one step per command. Returns {revision, labels, label}: the new revision and the titles of the commands taken back, newest first. Nothing to undo answers an empty labels list. |
| `cmd_colours_list` | yes | List the library's colours with code, name, value, edge and finish, or the swatches of one group, hue family or name words. Only reads. |
| `cmd_library_status` | yes | Read whether a parts library is in use, where it was found, its update, whether its index is ready, the fetch in progress if any, and the consent and attribution the library card shows. Reading never fetches; only the person can consent to a fetch. Only reads. |
| `cmd_model_insert` | no | Bring another .ldr, .mpd or .fblk file into the open model as new submodels and place one use of its main model. Changes the model; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_model_new` | no | Start a new model named Untitled with one empty step, and a new history. Opens, starts or writes a model file; not an undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_model_open` | no | Open a .fblk, .ldr, .mpd or .dat file by its full path; a library part file opens as a new model holding one placement of the part. Opens, starts or writes a model file; not an undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_model_recent` | yes | Read the last ten files opened or saved, newest first, each with whether it still exists. Only reads. |
| `cmd_model_report` | yes | Read what opening the model reported: lines that could not be read, with their line numbers, and the text encoding. Only reads. |
| `cmd_model_save` | no | Save the model to the project file it came from; a model from an LDraw file or never saved needs model.save_as with a .fblk path. Opens, starts or writes a model file; not an undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_model_save_as` | no | Write the model to a new path: .fblk saves the project file and makes it the model's file; .ldr or .mpd exports LDraw without FormBlocks' own state. Opens, starts or writes a model file; not an undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_model_tree` | yes | Read one submodel's steps and placements, each with its id, part, colour, position, rotation, step and hidden mark, and the submodels with their uses. Only reads. |
| `cmd_overlap_check` | yes | List each pair of overlapping placements with the depth of the overlap in LDU, for the given placements or the whole model; parts joined through seated connectors never count. Only reads. |
| `cmd_part_connectors` | yes | List a library part's connectors as the connection model derives them: kind, position, axis and where each came from, with the counts, the body box and the footprint. Only reads. |
| `cmd_part_delete` | no | Remove placements from the model; deleting the last use of a submodel keeps the submodel. Changes the model; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_part_duplicate` | no | Copy placements, keeping colours and relative places, offset by delta; the copies go into the step shown and become the selection. Changes the model; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_part_fit` | yes | Answer where a part would go and which connectors it would join, from a position, a placement to seat on, or a pointer ray, with snapping, the grid step and the overlap check as set; changes nothing. Only reads. |
| `cmd_part_hide` | no | Hide placements: they stay in the model but are not drawn or picked, and the project file remembers it. Changes the model; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_part_hide_others` | no | Hide every placement of the submodel being edited except the given ones or the selection, to work on one area alone. Changes the model; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_part_move` | no | Move placements by an offset in LDU, exactly, with no snapping. Changes the model; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_part_place` | no | Place a part, or a use of a submodel, in a colour: at a position, seated on its connectors when snapping is on, or seated on another placement with on; it goes into the step shown and becomes the selection. Changes the model; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_part_recolour` | no | Give placements a colour; a use of a submodel in colour 16 passes it to its parts in colour 16. Changes the model; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_part_rotate` | no | Turn placements by quarter turns about the X, Y or Z axis through a point, by default the centre of their origins. Changes the model; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_part_set_transform` | no | Put one placement at an exact position, rotation or both, as the details panel does. Changes the model; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_part_show` | no | Show hidden placements again; every hidden placement in the model when no ids are given (Show all). Changes the model; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_parts_search` | yes | Search the parts library by words, part number or category, ranked as the parts palette ranks them; each hit has its number, description, category and keywords, and a moved number says where it moved. Only reads. |
| `cmd_parts_show` | yes | Show one part of the library: its description, category, keywords, author and licence, following a moved number to the part it moved to. Only reads. |
| `cmd_select_add` | yes | Add placements to the selection. Changes only the view (the selection, the step shown or the submodel being edited); no undo step. |
| `cmd_select_all` | yes | Select every visible placement of the submodel being edited. Changes only the view (the selection, the step shown or the submodel being edited); no undo step. |
| `cmd_select_by_colour` | yes | Select every visible placement in a colour, or in the colours of the selection when no colour is given. Changes only the view (the selection, the step shown or the submodel being edited); no undo step. |
| `cmd_select_by_part` | yes | Select every visible placement of a part, or of the parts of the selection when no part is given; a printed part is a different part. Changes only the view (the selection, the step shown or the submodel being edited); no undo step. |
| `cmd_select_clear` | yes | Clear the selection. Changes only the view (the selection, the step shown or the submodel being edited); no undo step. |
| `cmd_select_get` | yes | Read the selection: the placements, how many, in how many colours, and the centre of their origins. Only reads. |
| `cmd_select_invert` | yes | Select every visible placement that was not selected and let go of the rest. Changes only the view (the selection, the step shown or the submodel being edited); no undo step. |
| `cmd_select_remove` | yes | Let go of placements without touching the rest of the selection. Changes only the view (the selection, the step shown or the submodel being edited); no undo step. |
| `cmd_select_set` | yes | Make the selection exactly these placements; an empty list clears it. Changes only the view (the selection, the step shown or the submodel being edited); no undo step. |
| `cmd_step_break_after` | no | Start a new step after a placement, moving the placements after it in its step into the new step; with no id, add an empty step after the step shown and show it. Changes the model; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_step_delete` | no | Delete a step; its placements move to the start of the next step, or to the end of the step before when it is the last. Changes the model; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_step_goto` | yes | Show a step of the submodel being edited: every placement of steps 1 to it is drawn, and new parts go into it. Changes only the view (the selection, the step shown or the submodel being edited); no undo step. |
| `cmd_step_list` | yes | Read the steps of a submodel: each step's number, name and placement ids, and which step is shown. Only reads. |
| `cmd_step_move_parts` | no | Move placements of one submodel into another of its steps; one past the last step starts a new step at the end. Changes the model; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_step_rename` | no | Name a step, or clear its name with an empty name; the name is kept in the file as the step's first line. Changes the model; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_submodel_create` | no | Pack placements of one submodel into a new submodel and put one use of it in their place. Changes the model; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_submodel_delete` | no | Delete a submodel that is not the main model; one that still has uses is kept unless with_uses is true, which deletes the uses too. Changes the model; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_submodel_dissolve` | no | Put a use's parts back into its parent at the same places, in the use's step; the submodel goes when its last use is unpacked. Changes the model; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_submodel_enter` | yes | Edit a submodel in place, by one of its uses in the submodel being edited or by its name; new parts, steps and the selection then act inside it. Changes only the view (the selection, the step shown or the submodel being edited); no undo step. |
| `cmd_submodel_independent` | no | Copy the submodel of one use under a new name for that use alone, so it can be changed without touching the other uses. Changes the model; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_submodel_leave` | yes | Stop editing the submodel and go back to the one above it. Changes only the view (the selection, the step shown or the submodel being edited); no undo step. |
| `cmd_submodel_list` | yes | Read every submodel of the model with its title, step count, placement count and uses; a submodel with no uses is unused. Only reads. |
| `cmd_submodel_rename` | no | Rename a submodel and every use of it; its Name: line follows. Changes the model; one undo step. An outside agent waits for the person to allow it in the window. |

## Commands

| Command | Title | Reads only | Parameters | What it does |
| --- | --- | --- | --- | --- |
| `colours.list` | Colours | yes | `text` (string, optional), `group` (string, optional), `hue` (string, optional) | List the library's colours with code, name, value, edge and finish, or the swatches of one group, hue family or name words. |
| `library.status` | Library Status | yes | none | Read whether a parts library is in use, where it was found, its update, whether its index is ready, the fetch in progress if any, and the consent and attribution the library card shows. Reading never fetches; only the person can consent to a fetch. |
| `model.insert` | Insert LDraw Model | no | `path` (string), `position` (array, optional), `submodel` (string, optional) | Bring another .ldr, .mpd or .fblk file into the open model as new submodels and place one use of its main model. |
| `model.new` | New Model | no | `discard` (boolean, optional) | Start a new model named Untitled with one empty step, and a new history. |
| `model.open` | Open | no | `path` (string), `discard` (boolean, optional) | Open a .fblk, .ldr, .mpd or .dat file by its full path; a library part file opens as a new model holding one placement of the part. |
| `model.recent` | Open Recent | yes | none | Read the last ten files opened or saved, newest first, each with whether it still exists. |
| `model.report` | Open Report | yes | none | Read what opening the model reported: lines that could not be read, with their line numbers, and the text encoding. |
| `model.save` | Save | no | none | Save the model to the project file it came from; a model from an LDraw file or never saved needs model.save_as with a .fblk path. |
| `model.save_as` | Save As | no | `path` (string) | Write the model to a new path: .fblk saves the project file and makes it the model's file; .ldr or .mpd exports LDraw without FormBlocks' own state. |
| `model.tree` | Model Tree | yes | `submodel` (string, optional) | Read one submodel's steps and placements, each with its id, part, colour, position, rotation, step and hidden mark, and the submodels with their uses. |
| `overlap.check` | Check Overlaps | yes | `ids` (array, optional) | List each pair of overlapping placements with the depth of the overlap in LDU, for the given placements or the whole model; parts joined through seated connectors never count. |
| `part.connectors` | Part Connectors | yes | `part` (string) | List a library part's connectors as the connection model derives them: kind, position, axis and where each came from, with the counts, the body box and the footprint. |
| `part.delete` | Delete | no | `ids` (array, optional) | Remove placements from the model; deleting the last use of a submodel keeps the submodel. |
| `part.duplicate` | Duplicate | no | `ids` (array, optional), `delta` (array, optional) | Copy placements, keeping colours and relative places, offset by delta; the copies go into the step shown and become the selection. |
| `part.fit` | Fit Part | yes | `part` (string), `rotation` (array, optional), `position` (array, optional), `on` (string, optional), `origin` (array, optional), `direction` (array, optional), `ids` (array, optional), `submodel` (string, optional), `snap` (boolean, optional) | Answer where a part would go and which connectors it would join, from a position, a placement to seat on, or a pointer ray, with snapping, the grid step and the overlap check as set; changes nothing. |
| `part.hide` | Hide | no | `ids` (array, optional) | Hide placements: they stay in the model but are not drawn or picked, and the project file remembers it. |
| `part.hide_others` | Hide Others | no | `ids` (array, optional) | Hide every placement of the submodel being edited except the given ones or the selection, to work on one area alone. |
| `part.move` | Move | no | `ids` (array, optional), `delta` (array) | Move placements by an offset in LDU, exactly, with no snapping. |
| `part.place` | Place Part | no | `part` (string), `colour` (integer), `position` (array, optional), `rotation` (array, optional), `submodel` (string, optional), `step` (integer, optional), `on` (string, optional), `snap` (boolean, optional) | Place a part, or a use of a submodel, in a colour: at a position, seated on its connectors when snapping is on, or seated on another placement with on; it goes into the step shown and becomes the selection. |
| `part.recolour` | Recolour | no | `ids` (array, optional), `colour` (integer) | Give placements a colour; a use of a submodel in colour 16 passes it to its parts in colour 16. |
| `part.rotate` | Rotate | no | `ids` (array, optional), `axis` (string), `quarter_turns` (integer), `about` (array, optional) | Turn placements by quarter turns about the X, Y or Z axis through a point, by default the centre of their origins. |
| `part.set_transform` | Set Position and Rotation | no | `id` (string), `position` (array, optional), `rotation` (array, optional) | Put one placement at an exact position, rotation or both, as the details panel does. |
| `part.show` | Show | no | `ids` (array, optional) | Show hidden placements again; every hidden placement in the model when no ids are given (Show all). |
| `parts.search` | Search Parts | yes | `text` (string, optional), `category` (string, optional), `list` (string, optional), `printed` (boolean, optional), `limit` (integer, optional), `offset` (integer, optional) | Search the parts library by words, part number or category, ranked as the parts palette ranks them; each hit has its number, description, category and keywords, and a moved number says where it moved. |
| `parts.show` | Part Details | yes | `part` (string) | Show one part of the library: its description, category, keywords, author and licence, following a moved number to the part it moved to. |
| `select.add` | Add to Selection | yes | `ids` (array) | Add placements to the selection. |
| `select.all` | Select All | yes | none | Select every visible placement of the submodel being edited. |
| `select.by_colour` | Select Same Colour | yes | `colour` (integer, optional) | Select every visible placement in a colour, or in the colours of the selection when no colour is given. |
| `select.by_part` | Select Same Part | yes | `part` (string, optional) | Select every visible placement of a part, or of the parts of the selection when no part is given; a printed part is a different part. |
| `select.clear` | Select None | yes | none | Clear the selection. |
| `select.get` | Selection | yes | none | Read the selection: the placements, how many, in how many colours, and the centre of their origins. |
| `select.invert` | Invert Selection | yes | none | Select every visible placement that was not selected and let go of the rest. |
| `select.remove` | Remove from Selection | yes | `ids` (array) | Let go of placements without touching the rest of the selection. |
| `select.set` | Select | yes | `ids` (array) | Make the selection exactly these placements; an empty list clears it. |
| `step.break_after` | New Step | no | `id` (string, optional) | Start a new step after a placement, moving the placements after it in its step into the new step; with no id, add an empty step after the step shown and show it. |
| `step.delete` | Delete Step | no | `step` (integer), `submodel` (string, optional) | Delete a step; its placements move to the start of the next step, or to the end of the step before when it is the last. |
| `step.goto` | Show Step | yes | `index` (integer) | Show a step of the submodel being edited: every placement of steps 1 to it is drawn, and new parts go into it. |
| `step.list` | Steps | yes | `submodel` (string, optional) | Read the steps of a submodel: each step's number, name and placement ids, and which step is shown. |
| `step.move_parts` | Move to Step | no | `ids` (array, optional), `step` (integer) | Move placements of one submodel into another of its steps; one past the last step starts a new step at the end. |
| `step.rename` | Rename Step | no | `step` (integer), `name` (string), `submodel` (string, optional) | Name a step, or clear its name with an empty name; the name is kept in the file as the step's first line. |
| `submodel.create` | Pack | no | `ids` (array, optional), `name` (string) | Pack placements of one submodel into a new submodel and put one use of it in their place. |
| `submodel.delete` | Delete Submodel | no | `name` (string), `with_uses` (boolean, optional) | Delete a submodel that is not the main model; one that still has uses is kept unless with_uses is true, which deletes the uses too. |
| `submodel.dissolve` | Unpack | no | `id` (string, optional) | Put a use's parts back into its parent at the same places, in the use's step; the submodel goes when its last use is unpacked. |
| `submodel.enter` | Edit in Place | yes | `id` (string, optional), `name` (string, optional) | Edit a submodel in place, by one of its uses in the submodel being edited or by its name; new parts, steps and the selection then act inside it. |
| `submodel.independent` | Make Independent | no | `id` (string), `new_name` (string, optional) | Copy the submodel of one use under a new name for that use alone, so it can be changed without touching the other uses. |
| `submodel.leave` | Leave Submodel | yes | none | Stop editing the submodel and go back to the one above it. |
| `submodel.list` | Submodels | yes | none | Read every submodel of the model with its title, step count, placement count and uses; a submodel with no uses is unused. |
| `submodel.rename` | Rename Submodel | no | `name` (string), `new_name` (string) | Rename a submodel and every use of it; its Name: line follows. |
