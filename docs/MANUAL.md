# FormBlocks manual

This manual is for a person who wants to build with bricks on a computer. It describes FormBlocks 0.4.0 as it runs in its window, and it says plainly at the end what does not work yet. Nothing here needs you to read code. Words in **bold** are the names you see on screen; keys are written as Ctrl+S (on a Mac read Ctrl as Cmd and Alt as Option).

Contents: [Starting](#starting-and-the-parts-library) · [The window](#the-window) · [Finding parts and colours](#finding-parts-and-colours) · [Placing, snapping and the grid](#placing-snapping-and-the-grid) · [Moving, turning and deleting](#moving-turning-and-deleting) · [Selecting](#selecting) · [Submodels](#submodels) · [Steps](#steps) · [The Parts tab](#the-parts-tab-and-its-csv) · [Save Picture](#save-picture) · [Files](#files) · [Preferences and themes](#preferences-and-themes) · [Keys and mouse](#keys-and-mouse) · [The agent dock](#the-agent-dock) · [What does not work yet](#what-does-not-work-yet)

## Starting and the parts library

FormBlocks is a brick building app that runs on your own computer. You start it with `./formblocks` from its folder (or from the desktop app) and it opens a window at `http://localhost:5330`. It has no account and no telemetry, and it reaches the internet only when you ask it to fetch the parts library.

The bricks themselves are not part of FormBlocks. They are the **LDraw Parts Library**, an open collection of brick shapes made by many people and kept at `library.ldraw.org`. A model you save is an ordinary LDraw file that refers to parts by number, so other LDraw programs open it too.

### The first start

On the first start FormBlocks has no library, so the viewport shows a card called **The parts library** and the palette on the left says "No parts library yet". The card offers two ways forward and does nothing until you choose.

1. **Use a library folder on this computer.** If you already have an LDraw library, type the folder's full path (it must hold `parts`, `p` and `LDConfig.ldr`) and press **Use this folder**. FormBlocks reads it where it is and never writes into it.
2. **Fetch the library.** The card shows exactly what will happen before it happens:
   - **From**: `https://library.ldraw.org/library/updates/complete.zip`, the only address it will contact.
   - **Size**: unknown until you press **Ask the server**, which asks `library.ldraw.org` how big the archive is and downloads nothing. The archive is about 147 MB.
   - **Licence**: CC BY 2.0 and CC BY 4.0. The parts are the work of the library's many authors; each part's own file names its author and licence, and the card ends with the credit line, which is also in Preferences under Library and agents.
   - A paragraph in plain words saying that FormBlocks will download the library and keep it on this computer, and that it fetches nothing else.

   The download starts only when you press **Fetch the library**. That press is your consent. The status bar then reports the stages (starting, downloading, unpacking, reading the release, indexing parts). An agent program cannot press it for you: the engine refuses a fetch that an agent asks for, even one that quotes the address and the licence.

A fetched library is kept in the `library` folder inside FormBlocks' data folder, which is `~/Library/Application Support/FormBlocks` on macOS, `%APPDATA%\FormBlocks` on Windows and `~/.local/share/FormBlocks` on Linux (or the folder named by `XDG_DATA_HOME`). Nothing is checked for updates by itself; **Check for an update** in Preferences asks the server whether a newer archive exists and downloads nothing.

When a library is in place the card goes away, the palette lists the library's categories (83 in release 2026-10), and a card called **Start building** offers **New model** and **Open...**.

### Using FormBlocks without the window

The same engine answers a command line and an MCP server, so a script or an agent program can do what the window does. `./formblocks help` lists the commands; `./formblocks cli help` lists the command line's own. Only you can give the consent to fetch the library.
