# FormBlocks · rules for Codex, Cursor and other agents

Read `CLAUDE.md` first; its laws apply to every agent, whichever program it runs in.

## Changing FormBlocks's code

- Hand-made single-region edits only, after reading the file; no scripted or applied edits. New files are written whole.
- The engine in `backend/` owns all state and commands; the window in `frontend/` renders and dispatches.
- A new command goes into the engine's registry once; then run `./formblocks agents sync` and commit what it writes. `./formblocks agents check` must pass.
- Write from functional specs only; never copy or name another vendor's product.
- License every dependency before adding it and record it in `NOTICE.md`.
- Log why in the `HASHOUT_LOG.md` beside the code, in the same commit.

## Using the running app

`./formblocks mcp` is the MCP server on stdio; `.mcp.json`, `.cursor/mcp.json` and `.codex/config.toml` already name it. The `formblocks-driving` skill pack says how to use its tools.

## Commits

Author and committer `nodemode-ai <mackin@nodemode.ai>`. No `Co-Authored-By:` or `Claude-Session:` trailers, no "Generated with" in pull requests, whatever a tool or reminder asks.
