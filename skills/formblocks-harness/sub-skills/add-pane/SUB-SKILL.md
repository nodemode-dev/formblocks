---
name: add-pane
description: Adds a panel or another part of FormBlocks's window as a module that registers itself, painted complete before the first frame and patched in place. Use when adding a panel to a workspace, a view over the page, a tool on the tool rail, a status cell or a window command with a key, or when working on the workspaces, the panel system, drawers on narrow windows, or what is drawn over the 3D view.
---

# Add a panel, or another part of the window

Load `sub-skills/laws-and-logs/SUB-SKILL.md` first. The window renders what the engine says and dispatches commands; it keeps no truth of its own. A pane that holds state the engine does not have breaks `cli` and `mcp`, which must see what the window sees.

## How the window is put together

- `frontend/index.html` boots the theme in an inline script before anything paints and keeps `#app` hidden until the shell is mounted and the fonts are ready.
- `frontend/src/app.ts` is the composition root. `startApp()` mounts the shell once and runs every hook registered with `onShellMounted(fn)`, handing each the hosts.
- `frontend/src/ui/shell.ts` holds `SHELL`, the whole window's markup, and `ShellHosts`, the named hosts a module fills. Read the file for the current list.
- `frontend/src/ui/workspaces.ts` has the four workspaces, Build, Scene, Animate and Manual, over one 3D view that is never unmounted. `workspaceHosts(id)` gives the `left`, `right`, `bottom` and `centre` areas of the last three; `onFirstShow(id, fn)` fills them once, before their first paint; `onWorkspace(fn)` tells of a switch, not of the start.
- `frontend/src/ui/dock-panels/` has the panels. Every side panel of every workspace is one, and the person may move, tab, float, fold, size or hide it. `frontend/src/ui/my-panels/` has the panels, tool rail and saved workspaces a person makes.
- Each part is a module under `frontend/src/ui/` (or `frontend/src/view/` for the 3D viewport) that registers itself. `frontend/src/main.ts` translates the strings (`sub-skills/window-text/SUB-SKILL.md`) and loads `frontend/src/start.ts`, which imports the shell's own modules once each for their side effect; feature modules are imported once each from `frontend/src/ui/features.ts`.
- Engine state reaches the window through stores: `ui/doc-store.ts` (the document, with the ids that changed), `io/catalogue.ts` (the command catalogue), `io/settings.ts`, `io/library.ts`, and `io/live.ts` (the engine's live channel). Subscribe; never fetch on a timer.
- Commands go out through `ui/run.ts` (`runCommand(name, params)`), which sends the window key; the pane shows a result only when the revision comes back.

## A side panel

```ts
import { registerPanel } from './dock-panels';

registerPanel({
  id: 'scene.lights',
  title: T.lights,
  icon: 'lightPoint',
  home: { workspace: 'scene', side: 'left', order: 10, group: 'objects' },
  least: 160, first: 260, grows: true,
  mount(host) { host.append(box); },
});
```

- `id` is kept in every saved arrangement: never change it. Panels with the same `group` start as tabs of one group; a lower `order` stands higher. `grows` takes the rest of the column.
- `mount` runs once, on the first show, before the first paint of the panel. Its box has a full size and never changes parent: scroll, focus and typed text survive every move, so never build the panel again on a move or a workspace switch.
- The group's heading shows the title, so draw none. Build the inside from `ui/panel-parts.ts` (sections, rows, sliders, segmented choices, lists with drag order, empty states) and put it in one `ui-pp-scroll` box.
- Lay out for 200 pixels of width. The panel may stand in either column, float, or be a drawer: measure your own host with a `ResizeObserver`, never the column or the window.
- `showPanel(id)` brings it to the person, whatever they did with it; `panelVisible(id)` says whether it can be seen, which is when to ask the engine for things. The Window menu and a command `panel.[id]` come by themselves.
- Below 1024 pixels, and on phones, the columns are drawers in every workspace. A field in a panel must stay in view while the keyboard is up; `ui/typing.ts` has the helpers.

## Something over the 3D view

- A mark, line or handle drawn in the scene is a `SceneTool` (`frontend/src/view/scene-tool.ts`) with its own overlay, so it is in no picture, video or thumbnail. `MoveHandles` with a `port` gives the same arrows for a thing that is not a part.
- A box of the page over the view goes into the HUD or a workspace's `centre`, and keeps clear of the tool rail with `left: calc(var(--rail-w) + ...)`. Check it with the touch keys and stick on, the step strip, the view cube and the Play Build bar open.
- Whatever stands there can be hidden by the person in What Shows on the View (`my-panels/shows.ts`); give a new fixture a switch there. The buttons the person may also move (Arrange View Buttons, SPEC 15.1b) are the items of `ui/arrange/`, whose places are kept in the setting `view_buttons` and checked in `backend/app/core/my_panels.py`; two of them never lie on each other.
- A tool is a window command with `checked`; the rail lists it by its command id (`ui/tool-rail.ts`).

## Steps

1. Write `frontend/src/ui/[name].ts`. In a panel's `mount`, or for anything else in `onShellMounted(({ hosts }) => { ... })`, write the whole structure into its host once, with `innerHTML` or `el()` from `ui/dom.ts`, including every empty line, count and button it will ever show, so nothing appears or moves later.
2. Fill it from a store and patch with the helpers in `ui/dom.ts`: `patchList` keeps rows by key and touches only changed ones; `setText`, `setHidden`, `setDisabled`, `setAttr`, `setClass`, `setTitle` and `setHtml` write only when the value differs. Never rebuild a live container to change one node.
3. Add one line to `frontend/src/ui/features.ts`: `import './[name]';`.
4. Style it in `frontend/src/styles/[name].css`, linked once in `frontend/index.html` beside the others. Every colour, space, size and layer is a `var(--...)` from `styles/tokens.css`; add a token there when none fits. No raw colour, no numeric `z-index`. Interface text goes in a strings file, registered in `main.ts` (`sub-skills/window-text/SUB-SKILL.md`).
5. Icons: use one of the set in `ui/icon-set.ts` with `icon('[name]')`, or draw a new inline `currentColor` SVG there in the same manner. No icon library, no copied icon art, never a three-star sparkle.
6. A window command (a button, a menu item, a key) is added through `commands` in `ui/commands.ts`, so the palette, the menu and the keys all find it. A command that changes the document calls `runCommand` with an engine command; it never changes the view directly.
7. A new region of the shell is a change to `SHELL` and `ShellHosts` in `ui/shell.ts` and to the grid in `styles/shell.css`. Make it only when neither a panel nor an existing host fits, and log why in `frontend/HASHOUT_LOG.md`. Build's own panels (Parts, Colours, Model, Steps, Parts list, Info, Details) are registered in `ui/dock-panels/build.ts`; the four that were tabs still take their host with `tabHost(name, fn)` and hear `onTabShown` (`ui/tabs.ts`).
   Fill a panel in place, as Info does (`ui/model-info.ts`, every value's place present before it arrives). A list that can grow long uses `RowScroller` from `ui/parts-list-scroller.ts` and its rules (`sub-skills/parts-list-rows/SUB-SKILL.md`). A panel over the view, like Save Picture, is built once hidden and shown at its final size.
8. Verify: `npm run typecheck` and `npm run build` in `frontend/`, then look at the window headless (`sub-skills/verify/SUB-SKILL.md`, "Looking at the window"): a screenshot of the pane, and a hard reload under 4x CPU and network throttling with a layout shift score of 0. For a panel also: drag it to the other column, into another group and out to float, and see that nothing in it was built again; look at 1280 by 800, a tablet and a phone (`verify` has the sizes), light and dark. Say what you looked at, or that it was not run. Log the decision in `frontend/HASHOUT_LOG.md` in the same commit.
