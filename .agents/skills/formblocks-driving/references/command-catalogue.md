# FormBlocks command catalogue

Written by `./formblocks agents sync` from the engine's command catalogue; never edit it by hand. `./formblocks agents check` fails when it differs from the catalogue.

## MCP tools

| Tool | Reads only | What it does |
| --- | --- | --- |
| `formblocks_execute` | no | Run any command by name with a JSON object of its parameters, for example {command: 'note.add', params: {text: 'Buy milk'}}. formblocks_list_commands gives the names and parameters. Returns {ok, command, result, revision}. |
| `formblocks_get_doc` | yes | Read the document: {notes: [{id, text}], revision}. The revision rises by one with every change, undo and redo included. |
| `formblocks_list_commands` | yes | List the command catalogue: each command's name, title, one-sentence summary, typed parameters, whether it only reads, and the cmd_* tool that runs it. An optional filter keeps the commands whose name, title or summary contains the word. |
| `formblocks_redo` | no | Redo changes that formblocks_undo took back, one step each. A new change after an undo empties what can be redone. Returns {revision, labels, label}. |
| `formblocks_status` | yes | Read what this FormBlocks is: its version, the document's revision and note count, how many commands there are, its data folder, whether the window's engine is running, and the person's standing choice for outside agents (ask, allowed or blocked). Call it first. |
| `formblocks_undo` | no | Undo the last changes, one step per command. Returns {revision, labels, label}: the new revision and the titles of the commands taken back, newest first. Nothing to undo answers an empty labels list. |
| `cmd_note_add` | no | Add a note with the given text to the end of the list. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_note_clear` | no | Remove every note from the list. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |
| `cmd_note_remove` | no | Remove the note with the given id from the list. Changes the notes; one undo step. An outside agent waits for the person to allow it in the window. |

## Commands

| Command | Title | Reads only | Parameters | What it does |
| --- | --- | --- | --- | --- |
| `note.add` | Add Note | no | `text` (string) | Add a note with the given text to the end of the list. |
| `note.clear` | Clear Notes | no | none | Remove every note from the list. |
| `note.remove` | Remove Note | no | `id` (string) | Remove the note with the given id from the list. |
