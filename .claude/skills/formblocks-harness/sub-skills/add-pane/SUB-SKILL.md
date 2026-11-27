---
name: add-pane
description: Adds a pane or another part of FormBlocks's window as a module that registers itself, painted complete before the first frame and patched in place. Use when adding a view, a panel, a top bar tool, a status cell or a window command with a key.
---

# Add a pane

Load `sub-skills/laws-and-logs/SUB-SKILL.md` first. The window renders what the engine says and dispatches commands; it keeps no truth of its own. A pane that holds state the engine does not have breaks `cli` and `mcp`, which must see what the window sees.

## How the window is put together

- `frontend/index.html` boots the theme in an inline script before anything paints and keeps `#app` hidden until the shell is mounted and the fonts are ready.
- `frontend/src/app.ts` is the composition root. `startApp()` mounts the shell once and runs every hook registered with `onShellMounted(fn)`, handing each the hosts.
- `frontend/src/ui/shell.ts` holds `SHELL`, the whole window's markup, and `ShellHosts`, the named hosts a module fills: `topbar`, `menu`, `fileTools`, `tools`, `panel` (the parts palette), `main`, `viewport`, `hud`, `right`, `colours`, `tabs`, `details`, `strip` (the step controls) and `status`. Read the file for the current list; the window lane changes it.
- Each part is a module under `frontend/src/ui/` (or `frontend/src/view/` for the 3D viewport) that registers itself. `frontend/src/main.ts` imports the shell's own modules once each for their side effect; feature modules are imported once each from `frontend/src/ui/features.ts`.
- Engine state reaches the window through stores: `ui/doc-store.ts` (the document, with the ids that changed), `io/catalogue.ts` (the command catalogue), `io/settings.ts`, `io/library.ts`, and `io/live.ts` (the engine's live channel). Subscribe; never fetch on a timer.
- Commands go out through `ui/run.ts` (`runCommand(name, params)`), which sends the window key; the pane shows a result only when the revision comes back.

## Steps

1. Write `frontend/src/ui/[name].ts`. In `onShellMounted(({ hosts }) => { ... })`, write the pane's whole structure into its host once, with `innerHTML` or `el()` from `ui/dom.ts`, including every empty line, count and button it will ever show, so nothing appears or moves later.
2. Fill it from a store and patch with the helpers in `ui/dom.ts`: `patchList` keeps rows by key and touches only changed ones; `setText`, `setHidden`, `setDisabled`, `setAttr`, `setClass`, `setTitle` and `setHtml` write only when the value differs. Never rebuild a live container to change one node.
3. Add one line to `frontend/src/ui/features.ts`: `import './[name]';`.
4. Style it in `frontend/src/styles/[name].css`, linked once in `frontend/index.html` beside the others. Every colour, space, size and layer is a `var(--...)` from `styles/tokens.css`; add a token there when none fits. No raw colour, no numeric `z-index`. Interface text goes in `ui/strings.ts`.
5. Icons: add a hand-written inline `currentColor` SVG to `ui/icons.ts` and use `icon('[name]')`. No icon library, no copied icon art, never a three-star sparkle.
6. A window command (a button, a menu item, a key) is added through `commands` in `ui/commands.ts`, so the palette, the menu and the keys all find it. A command that changes the document calls `runCommand` with an engine command; it never changes the view directly.
7. A new region of the shell is a change to `SHELL` and `ShellHosts` in `ui/shell.ts` and to the grid in `styles/shell.css`. Make it only when no existing host fits, and log why in `frontend/HASHOUT_LOG.md`. The right column's tabs (Model, Steps, Parts, Info) come from the one list in `ui/tabs.ts`; a pane there takes its host with `tabHost(name, fn)` and hears `onTabShown`. The column is three sections, the colour palette, the tabs and the details panel, laid out and folded by `ui/splits.ts` with their least, default and greatest heights and the header height from `styles/tokens.css`; the tab section takes the room the other two leave, the heights and folds are kept in the engine's `right_column` setting and read before the first paint, and Reset Right Column is a window command.
   A new tab never changes those heights: give it a place in the one list and fill its host in place, as the Info tab does (`ui/model-info.ts`, every value's place present before it arrives). A list that can grow long uses `RowScroller` from `ui/parts-list-scroller.ts` and its rules (`sub-skills/parts-list-rows/SUB-SKILL.md`). A panel over the view, like Save Picture, is built once hidden and shown at its final size.
8. Verify: `npm run typecheck` and `npm run build` in `frontend/`, then look at the window headless (`sub-skills/verify/SUB-SKILL.md`, "Looking at the window"): a screenshot of the pane, and a hard reload under 4x CPU and network throttling with a layout shift score of 0. Say what you looked at, or that it was not run. Log the decision in `frontend/HASHOUT_LOG.md` in the same commit.
