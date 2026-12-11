# FormBlocks wiki

FormBlocks is an Apache-2.0 brick building app for macOS, Linux and Windows. You find parts in the open LDraw parts library, place and snap them in a 3D view, colour them, build in steps, count what the model needs, save LDraw files and pictures, and an agent program can do the same through the engine's command line and MCP server.

Version: 0.12.0, built and released for macOS, Windows and Linux.

## Start here

- [[Building]] · install, boot, the commands, the desktop app, the release
- [[Window]] · the window's regions, turning parts, clips and hinges, overlaps and the Info tab in short
- [[Parts-Library]] · what is fetched, from where, under which licence, and who agrees to it
- [[Agents]] · the agent dock, the five programs, outside agents and what asks you first

The full user manual is `docs/MANUAL.md` in the repository: it walks through the window region by region, lists every key, and ends with what does not work yet. `docs/AGENT_DOCK.md` holds the dock's clause by clause table and what was run to prove it. `spec/SPEC.md` is the functional specification the app is written from.

## Three facts worth knowing early

1. The engine owns the model, the parts library and every command. The window only draws what the engine says and sends your clicks back, so reloading the window shows the same model, and an agent's changes appear at once.
2. The parts are not part of FormBlocks. They are the LDraw Parts Library, fetched once after you agree, or read from a copy you already have. Nothing is fetched or checked by itself.
3. A model is an ordinary LDraw file that names parts by number. FormBlocks' own `.fblk` project file is that same text plus a few lines other programs ignore.
