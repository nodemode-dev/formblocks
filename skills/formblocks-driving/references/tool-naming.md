# Tool naming

## Contents

- One catalogue, three ways in
- The seven fixed tools
- The cmd_ tools
- The command line
- The same call three ways
- Names that do not exist

## One catalogue, three ways in

Every action on the model is a command in the engine's one catalogue, with an id written `area.verb` (`part.place`, `step.rename`). The window's buttons, the command line and the MCP tools all run the same command with the same parameters, so a parameter name learned in one place holds in the others. `formblocks_list_commands` (or `./formblocks cli commands`) answers the live catalogue, and wins over any copy of it written into this pack.

Each command has a kind, which decides what it may do:

| Kind | What it does | Undo step | Waits for the person when sent from outside the window |
| --- | --- | --- | --- |
| `read` | Reads only. | No | No |
| `view` | Changes the selection, the step shown or the submodel being edited. | No | No |
| `change` | Changes the model, hiding and showing included. | One, however many parts it touches | Yes |
| `file` | Starts, opens or writes a file. | Never; new and open start a new history | Yes |
| `setting` | Changes something the person keeps for every model: a key, an animation type or preset, favourites, saved workspaces. | Never | Yes |

## The seven fixed tools

| Tool | What it does |
| --- | --- |
| `formblocks_status` | Version, revision, placement count, file, unsaved mark, command count, data folder, whether the window's engine is running, and the person's standing choice for outside agents. Call it first. |
| `formblocks_list_commands` | The catalogue: name, title, summary, typed parameters, kind and the `cmd_` tool; `filter` keeps commands whose name, title or summary holds a word. |
| `formblocks_get_doc` | The whole open model, the view and the revision. Large on a big model; `cmd_model_tree` answers one submodel. |
| `formblocks_folders` | The folders an outside agent may read model files from and write files to: the open model's own and, under `output`, the agent folder. |
| `formblocks_execute` | Runs any command by id: `{"command": "part.place", "params": {...}}`. |
| `formblocks_undo` | Takes back the newest changes, one per command; `steps` for more than one. |
| `formblocks_redo` | Puts back what undo took back. |

A program started from a tab of the window's agent dock sees the same tools under a server named `formblocks_tab`; a program registered by `./formblocks agents install` sees them under `formblocks`.

## The cmd_ tools

Each command is also a tool of its own, named `cmd_` and the id with every dot and dash made an underscore: `part.place` is `cmd_part_place`, `step.break_after` is `cmd_step_break_after`, `overlap.check` is `cmd_overlap_check`. Its arguments are the command's parameters, checked against the schema before the call runs: a missing required argument, an argument the command does not take, or a value of the wrong type is refused with one sentence and nothing runs.

The tool's description ends with its kind in words: "Only reads", "Changes only the view", "Changes the model; one undo step", "Opens, starts or writes a model file" or "Changes a setting the person keeps". Its annotations say the same: `readOnlyHint` true for `read` commands only.

## The command line

`./formblocks cli run [id] [name=value ...]` runs one command and prints one JSON object. Values are read as JSON when they are JSON and as text otherwise: `colour=4`, `position=[0,-24,0]`, `snap=false`, `part=3001`. Quote a value that holds brackets or spaces for the shell: `'position=[0,-24,0]'`. One JSON object can stand for all the parameters instead, the easier way for a whole animation or a manual's look: `./formblocks cli run manual.look_set '{"style":"classic","values":{"view":"front"}}'`. `--compact` after the words prints the answer on one line.

Beside `run` the command line has its own subcommands for what is not a catalogue command: `commands`, `doc`, `undo`, `redo`, `mcp`, `parts search`, `parts show`, `part-mesh`, `library status`, `library use`, `library fetch`, `library check-update` and `colours`. `./formblocks cli --help` lists them.

When an engine is running on the same data folder, `cli` sends the command through it and the window shows the change at once; with none it runs in its own process on the same data folder, so the open model and its undo history carry over between runs.

## The same call three ways

| Way in | Call |
| --- | --- |
| A `cmd_` tool | `cmd_part_place` with `{"part": "3001", "colour": 4, "position": [0, -24, 0]}` |
| The fixed tool | `formblocks_execute` with `{"command": "part.place", "params": {"part": "3001", "colour": 4, "position": [0, -24, 0]}}` |
| The command line | `./formblocks cli run part.place part=3001 colour=4 'position=[0,-24,0]'` |

All three answer `{ok, command, result, revision}`; a change also answers `undo`, the label the Edit menu shows for it.

## Names that do not exist

- The tables of `spec/SPEC.md` sections 1 to 19 were written before the catalogue and use some older ids (`selection.move`, `file.save`, `step.show`). The catalogue's ids are the ones that run: `part.move`, `model.save_as`, `step.goto`.
- Undo and redo are not catalogue commands: there is no `edit.undo` tool. Use `formblocks_undo` and `formblocks_redo`, or `./formblocks cli undo` and `redo`.
- Fetching the library is not a command and no tool starts it (`sub-skills/parts-library/SUB-SKILL.md`).
- A tool the server does not list does not exist. Do not guess a name from a pattern; read `formblocks_list_commands`.
