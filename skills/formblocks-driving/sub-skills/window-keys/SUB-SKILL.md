---
name: window-keys
description: Reads and changes the keys the FormBlocks window answers to with keys.list, keys.set and keys.reset. Use when asked what key does something, to give a window command a different key or no key, to swap two keys, or to put the first keys back. These are the person's own settings, so ask before changing them.
---

# The window's keys

Every window command, such as Hide Tool or Save Picture, has the keys it answers to. The person changes them on the Keys page of Preferences; the engine keeps the changes in its `keys` setting in the data folder and the window applies each one at once. The three commands below do the same from the command line or MCP. Reading never waits; `keys.set` and `keys.reset` are of kind `setting`, so an outside agent waits for the person. Change a key only when asked.

## The commands

| Command | Kind | What it does |
| --- | --- | --- |
| `keys.list` | read | Every window command with the keys it answers to now, its first keys, and whether the person changed them. |
| `keys.set` | setting | `command`, `keys` (a list written like `Mod+Shift+S`, or an empty list for no key), and `swap`. A key another command has is refused unless `swap` is true, which gives that other command this command's present key. |
| `keys.reset` | setting | `command` puts one command's first keys back; with none, every command's. Refused when another command now has one of that command's first keys: change that one first. |

Keys are written as the window writes them: `Mod` is Ctrl, or Cmd on a Mac, and `Alt` is Option on a Mac. Command ids are the window's own (`select.pickMode`, `edit.hideTool`), which `keys.list` shows; they are not the engine's catalogue ids.

## Keys added in 0.13.0

L starts the join tool and Shift+L switches Show Connection Points; Shift+G and Shift+A go back one grid step and one angle step; Ctrl+Shift with an arrow turns by the angle step. With the join tool previewing a join, Left and Right choose another way round and Up and Down another connector of a new part; those four are the join tool's own while it previews and are not in `keys.list`. Arrow Keys Turn Parts (window id `edit.arrowsTurn`) has no key of its own; give it one with `keys.set` if the person asks. Every one of these has an engine command too (`grid.prev`, `angle.prev`, `view.connectors`, `view.connectors_toggle`, `part.join`, `part.place_joined`), so an agent never needs a key to do what the key does.

Since 0.14.0 Ctrl+Shift+D (window id `edit.duplicateInPlace`, also in the right-click menu over a part) copies the selection exactly where it stands; its engine command is `part.duplicate` with no `delta`. Ctrl+D still holds copies under the pointer. Smooth Shading (window id `view.smooth`, the Display panel's Surfaces row) has no key; it is `view.display` with `smooth`. Reset Panel Widths (window id `view.panelWidthsReset`) has no key; it is `view.panel_widths` with `parts` 0 and `right` 0.

Since 0.16.0 Shift+B (window id `build.panel`, also Build Tools on the tool rail) opens the Build Tools panel, and Repeat Parts, Stack and Chain in the right-click menu open it on that tab (`build.arrayTool`, `build.stackTool`, `build.chainTool`; `build.wallTool` and `build.checkTool` from Search Commands). The panel's engine commands are in the building-in-bulk sub-skill.

Ctrl+Shift+M (window id `file.manual`) opens the Manual workspace; its engine commands are in the building-manuals and manual-pages sub-skills. Shift+P (window id `view.playBuild`) opens and closes the Play Build bar, and in the Animate workspace plays and pauses the animation there.

## Keys of the workspaces

| Key | Window id | What it does | Engine command |
| --- | --- | --- | --- |
| Ctrl+1 to Ctrl+4 | `workspace.build`, `workspace.scene`, `workspace.animate`, `workspace.manual` | Opens that workspace | `workspace.show` |
| F1 | `help.here` | What Can I Do Here?, a card about the open workspace | none |
| `?` | `help.keys` | Keys and Gestures, every key grouped by task | `keys.list` |
| V | `edit.selectTool` | Back to the Select tool | none needed |
| Shift+K | `path.addPoint` | Add Point Here, on a camera path in Animate | `path.save` |

Panels, What Shows on the View (`view.shows`), Arrange View Buttons (`view.arrange`), Lights and Cameras in the View (`scene.marks`), Add Camera From This View (`scene.addCamera`), Record My Moves (`path.record`) and New Panel (`panel.new`) have no key at first; give one with `keys.set` if the person asks. In the timeline and on a manual page the arrow keys, plus, minus, Delete and Esc act on what is chosen there; those are not in `keys.list`.

## What to know

- With no window open the engine knows only the keys the person changed: `keys.list` answers `known: false` and says to open the window once. A key that clashes with a first key of the window cannot be seen then, so open the window before you set keys. In that state a command id the window does not have is accepted too (setting `part.nothing` to F9 was); copy ids from `keys.list`.
- The window refuses keys it needs for itself (those that move the focus, open a menu, reload the window or open the agent dock), and a refusal comes back as one sentence naming the key and the command that holds it. Read it, and choose another key or ask the person whether to swap.
- Never change a key to get around something that did not work: a different key does not change what a command does.
- Tell the person what you changed and how to put it back: the arrow beside the key on the Keys page, or `keys.reset`.
