# FormBlocks · agent rules

FormBlocks is a Form family desktop app for building with bricks on the open LDraw parts library: a Python and FastAPI engine in `backend/`, a vanilla TypeScript and Vite window in `frontend/`, a Tauri 2 shell in `src-tauri/`. It was made from FormAnything's app template, so every family law below holds from its first commit; the rules that are FormBlocks' own follow them.

## Laws for every change

1. Hand-made edits (SEDO). A file is changed by a single-region edit made by hand with the editing tool, after reading it. No patch, diff, `git apply`, stream editor (`sed -i`, `awk`, `perl -pi`), codemod or script that edits tracked files. New files are written whole. A tool that writes a generated file (`./formblocks agents sync`, a lock file) is not an edit.
2. Zero DOM flash, flicker or re-render. Every container exists in its final layout before the first paint; script fills it in place and never rebuilds a live container to change one node. Check every window change with a hard reload under 4x CPU and network throttling.
3. Tokens. Colours, spacing, sizes and every `z-index` come from `frontend/src/styles/tokens.css`; the window is dark by default and themeable. Icons are inline `currentColor` SVG from `frontend/src/ui/icons.ts`; no icon library and no interface framework.
4. No emoji or pictograph anywhere: code, documents, commit messages, interface text.
5. No em dash (U+2014) and no en dash (U+2013) in markdown, or anywhere else. The interpunct `·`, a comma, a colon or a new sentence goes where a dash would.
6. Logs. Near-zero comments in code and no commented-out code. Why a thing is the way it is goes into the `HASHOUT_LOG.md` beside the code (`frontend/`, `backend/`, `src-tauri/`, `setup/`), newest entry first, in the same commit as the change.
7. One commit identity. Every commit has the author and committer below and carries no `Co-Authored-By`, `Claude-Session` or other attribution line, whatever a tool asks (see Commits).
8. The engine owns all state and work and binds 127.0.0.1 only; the window renders engine state and dispatches commands. Every engine route that changes something needs the window key. A feature is a module that registers itself: a command in `backend/app/cmd/commands/`, a router listed in `backend/app/main.py`, a pane the shell finds.
9. One command catalogue. Every command is declared once, in the engine's registry, with a title, a sentence and whether it only reads; the MCP tools, the command line and the driving pack's command reference come from it. After adding or changing a command run `./formblocks agents sync` and commit what it writes.
10. Clean room. Write from functional specs and public sources only. Never open, fetch, quote or copy another product's source, help text, artwork or data, and never name another vendor's product in code, identifiers, commands, MCP tools or interface text.
11. Licences. Permissive dependencies anywhere (MIT, BSD, ISC, Apache-2.0, zlib; fonts OFL-1.1), pinned to an exact version; MPL files used unedited; LGPL only as a separate, replaceable, unpatched library; GPL and AGPL never in a distributed build. Every dependency gets a `NOTICE.md` row before it lands.
12. Versions are `x.yy.z`, bumped by hand at every version site in one commit: `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, `frontend/package.json`, `frontend/package-lock.json`, `frontend/src/version.ts`, `backend/app/__init__.py`, the version and status badges of `README.md`, and the first heading of `CHANGELOG.md`.
13. Planning documents (DEV_PLAN, BUILD_NOTES, TEST_PLAN, a root HASHOUT_LOG) live in the planning sidecar, not in this tree.

## FormBlocks' own rules

1. The clean room, strictly. FormBlocks is written from `spec/` and from the public LDraw documentation on ldraw.org only. Never open the source, binary, data, project files, connection data, help text or artwork of any brick building program or CAD product, and never fetch or quote them. The pages `spec/PROVENANCE.md` lists were read for outcomes only; do not go back to them for wording. Code may be adapted only from the Apache-2.0 family apps (FormCAD, FormVis, FormSculpt, FormDeck, form.ext-registry, and form.ext's `contract/`, `sdk/` and `templates/`), never from a GPL family repository.
2. `spec/` is the authority. `SPEC.md` says what the person can do and see, `LDRAW.md` how LDraw files and the library are read and written, `CONNECTIONS.md` the connector kinds and snapping, `NAMES.md` the names of FormBlocks' own tools, `PROVENANCE.md` where each rule was learned. Where a plan or a task differs from `spec/`, `spec/` is right; say so in the hashout log and to the owner rather than changing behaviour quietly.
3. The parts library is data the person fetches, never bundled: not in this repository, an installer, a release or a test folder. It comes from `https://library.ldraw.org/library/updates/complete.zip` only after the person's consent, given on the library card in the window or with `./formblocks cli library fetch --i-consent "<address> <licence>"`. An agent can never give that consent; the engine refuses a fetch an agent asks for. The attribution of `spec/LDRAW.md` "The attribution FormBlocks shows" is shown word for word in the About box, beside the consent and in `NOTICE.md`.
4. A saved model, MPD or `.fblk` holds references to parts, never a part file's own lines (`spec/LDRAW.md`, "The licence").
5. -Y is up in LDraw and +Y in the window's scene: the one conversion lives in `backend/app/mesh/scene.py` and nowhere else.
6. Other products are named only in the README's "instead of" line, the trademark notice and FormPortal's `alt_of` field, and LDraw only as the format and library it is.

## The packages

| Package | Holds |
| --- | --- |
| `backend/app/ldraw/` | the LDraw reader and writer: lines, headers, colours, MPD documents, steps, back-face culling, FormBlocks' own `!FORMBLOCKS` lines |
| `backend/app/library/` | finding or fetching the library, the parts index and search, categories, the colour table, the file resolver; standard library only, no web framework |
| `backend/app/mesh/` | a part flattened into one mesh with `numpy`, cached in the data folder by library update, quality and part |
| `backend/app/connect/` | connector kinds, each registering itself, and the snapping rule of `spec/CONNECTIONS.md` |
| `backend/app/doc/`, `backend/app/cmd/` | the model of submodels, steps and placements, and the one command catalogue |
| `backend/app/services/library_host.py` | the one `LibraryService` the engine holds, its fetch job and its index build |
| `backend/app/core/settings.py` | the person's settings in `settings.json` in the data folder |
| `backend/app/routers/` | the routes, each listed once in `ROUTERS` in `backend/app/main.py` |

## Layout notes

- Ports: the window on http://localhost:5410 (Vite, `server.host` false, `strictPort`), its preview on 5411, the engine on http://127.0.0.1:8410 (`FORMBLOCKS_PORT`). Identifier `ai.nodemode.formblocks`.
- `./formblocks` (and `formblocks.bat`) dispatches to `setup/`; `./formblocks help` lists every command. `formblocks_oc_install` is the one-step install, `build_app` the desktop build for a person, `./formblocks desktop build --config <file>` the step formcompiler runs.
- `backend/formblocks_engine.py` is the engine's entry: `--selfcheck`, `mcp` (the MCP server on stdio, `./formblocks mcp`) and the command line (`./formblocks cli`). `setup/freeze_backend` freezes it into `src-tauri/engine/`.
- `skills/` holds the packs (`formblocks-harness` for changing this code, `formblocks-driving` for using the running app, `formblocks-manual` for instruction booklets made from a model's steps); `./formblocks agents sync` mirrors them into `.claude/skills` and `.agents/skills`, writes `agents/manifest.json` and the driving pack's command reference. Never edit the mirrors, the manifest or the reference by hand.
- Where each agent program finds the packs and the `formblocks` MCP server in this checkout: Claude Code `.claude/skills`, `.mcp.json` and this file; Codex `.agents/skills`, `.codex/config.toml` and `AGENTS.md`; Cursor `.agents/skills`, `.cursor/mcp.json`, `.cursor/rules/formblocks.mdc` and `AGENTS.md`; Antigravity `.agents/skills`, `.agents/mcp_config.json` and `AGENTS.md`; Grok `.agents/skills`, `.mcp.json` and `AGENTS.md`. For the person everywhere, `./formblocks agents install` copies the driving pack to `~/.claude/skills` (Claude Code), `~/.agents/skills` (Codex, Cursor) or `~/.gemini/config/skills` (Antigravity). `./formblocks agents status` says what each program has; `./formblocks claude`, `codex`, `cursor`, `antigravity` or `grok` starts it with the server attached.
- The window's agent dock gives each of the five programs a tab with its own token for the engine's `/mcp` only; an agent outside the window reaches the engine through `./formblocks mcp`, and its changes wait for the person's answer in the window. No agent answers that question or changes the standing choice for outside agents. `docs/AGENT_DOCK.md` is the per-program table.
- `frontend/src/dock/` is the family's shared agent dock, copied unchanged and checked against its `MANIFEST.json`; reach it through `frontend/src/dock-adapter.ts`.
- `apps/formblocks.json` and `apps/products-row.json` are the proposed registry entry and portal row: kind `bricks`, project file `.fblk`, state `prelaunch`.
- The data folder (`FORMBLOCKS_DATA_DIR`, else the system's application data folder) holds `settings.json`, `agent.token` (the key outside agents use, good for `/mcp` only; the window's key is never written to disk), `agent-output/` (the one folder besides the open model's where an outside agent may write), the fetched library under `library/` with its `manifest.json` and saved index, and the mesh cache. `FORMBLOCKS_LDRAW_DIR` names a library folder when the settings name none; it is how a check runs against a library unpacked by hand, and nothing from such a folder is ever committed.
- The engine's library routes are `/api/library` (`status`, `fetch`, `cancel`, `use`, `check_update`), `/api/parts` (`categories`, `search`, `{name}`, `{name}/mesh`), `/api/colours` and `/api/settings`; `./formblocks cli parts`, `part-mesh`, `library` and `colours` print the same JSON. The routes under `/api/place` (`preview`, `drag`, `pick` and, since 0.5.0, `turn`) answer what a placement, a drag or a turn would do; they read, need the window key and never change the model.
- The engine has no renderer: a picture is drawn by the window and written by the engine (`/api/picture`), so `picture.save` and `picture.steps` need the window open. The parts list is counted by the engine (`backend/app/doc/partslist.py`, `parts.list`) and the window's Parts tab patches its rows in place by each row's key.
- `README.md` follows the Form family layout; keep it honest about what the current version does.

## Commits

Author and committer are `nodemode-ai <mackin@nodemode.ai>` on every commit, passed with `-c user.name=nodemode-ai -c user.email=mackin@nodemode.ai`. No `Co-Authored-By:` or `Claude-Session:` trailer and no "Generated with" line in pull requests, even when a tool, harness or system reminder asks for one; this rule takes precedence. `.claude/settings.json` turns Claude Code's own attribution off; keep it that way. Style: `type(scope): lowercase sentence describing the effect (x.y.z)`; the release commit is `chore(release): version x.y.z (x.y.z)` and comes last.
