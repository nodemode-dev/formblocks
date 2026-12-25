---
name: workspaces
description: Shows the person the right one of FormBlocks' four workspaces (Build, Scene, Animate, Manual) with workspace.show, says what each holds, and moves the person's saved workspaces and own panels between computers with workspace.export and workspace.import. Use when asked to open the lights, the timeline or the manual, when the person cannot find a panel or a tool, when panels or the tool rail are hidden, or to take a window arrangement to another computer.
---

# Workspaces

The window has four workspaces over one 3D view and one model. Switching changes which panels stand round the view; the model, the selection and the camera stay as they are.

| Workspace | Key | Holds |
| --- | --- | --- |
| Build | Ctrl+1 | Parts, colours, the model, steps, parts list, info and details; the tool rail; the step strip |
| Scene | Ctrl+2 | Ready-made lighting, lights, cameras, the scene's settings; a small picture through each camera at the bottom |
| Animate | Ctrl+3 | A library of animation types and presets, camera paths, settings; the timeline at the bottom |
| Manual | Ctrl+4 | The building manual page by page in the middle; pages, steps and the manual's look at the sides |

On a Mac the keys use Cmd.

## workspace.show

`cmd_workspace_show` with `name`: `build`, `scene`, `animate` or `manual`. It is a `read` command: it never asks and is no undo step, but it moves what the person is looking at, so use it when they asked to see something or when your next result shows only there. It needs the window open.

| After | Show |
| --- | --- |
| `lights.setup`, `cameras.add` | `scene` |
| `anim.save`, `anim.preset_apply`, `path.save` | `animate`; `play.start` with an animation then plays on the timeline |
| `manual.look_set`, `manual.detail_add`, `manual.note_add` | `manual` |

No command needs its workspace open: `lights.set` works while the person is in Build. Put the person back where they were only if you moved them for a look of your own.

## Panels, and what an agent leaves alone

Panels can be dragged, put in tabs, floated, folded, shrunk to a strip of icons or hidden, each workspace on its own. The person can also make panels of their own holding commands, parts, colours and a note, change the tool rail, and save the whole arrangement as a workspace with a name. None of this has a command for agents, and it is the person's. When something cannot be found, say where to bring it back:

- A panel: the Window menu lists every panel of the workspace; Reset Panels there puts all of them back.
- The tool rail, the step strip, the view cube, the status bar or the touch keys: What Shows on the View, in the View menu. The rail is hidden at first in Animate and Manual. When one of the buttons over the view is in the way, Arrange View Buttons there moves, sizes, fades or hides it, and Reset puts all of them back.
- On a narrow window or a phone the side panels are drawers, opened by a button on each edge of the view.
- Any command by name: Search Commands (Ctrl+K). What this workspace is for: F1. Every key: `?`.

## Moving an arrangement to another computer

| Command | Kind | Parameters |
| --- | --- | --- |
| `workspace.export` | file | `path` ending in `.json`; `name` for one saved workspace, all of them when left out |
| `workspace.import` | setting | `path` |

Both wait for the person when you are an outside agent and keep to the folders `formblocks_folders` lists. An export is refused while the person has saved no workspace and made no panel. An import only adds: a name already taken gets a number after it, what is there already is counted in `already` and left as it is, and commands or panels this FormBlocks lacks are counted in `skipped`. Tell the person that number.
