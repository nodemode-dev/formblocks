# Development Workflow

How work on FormBlocks is done, checked and merged. The laws in `CLAUDE.md` bind people and agents alike; the branch model is in `.docs/BRANCHING.md`, releases in [[Releasing]].

## Conventions

- **Hand-made edits.** A file is changed by a single-region edit made by hand after reading it. No patch, diff, stream editor, codemod or script that edits tracked files.
- **Zero DOM flash.** Every container exists in its final layout before the first paint; script fills it in place. Check window changes with a hard reload under 4x CPU and network throttling.
- **Tokens and icons.** Colours, spacing, sizes and every `z-index` from `frontend/src/styles/tokens.css`; inline `currentColor` SVG icons from `frontend/src/ui/icons.ts`; no icon library, no interface framework.
- **No emoji or pictograph anywhere; no em dash and no en dash** in Markdown or anywhere else.
- **Logs, not comments.** Near-zero comments in code; reasons go to the `HASHOUT_LOG.md` beside the code (`frontend/HASHOUT_LOG.md`, `frontend/src/view/HASHOUT_LOG.md`, `backend/HASHOUT_LOG.md`, `backend/app/connect/HASHOUT_LOG.md`, `backend/app/ldraw/HASHOUT_LOG.md`, `backend/app/library/HASHOUT_LOG.md`, `backend/app/mesh/HASHOUT_LOG.md`, `src-tauri/HASHOUT_LOG.md`, `setup/HASHOUT_LOG.md`, `android/HASHOUT_LOG.md`), newest first, in the same commit.
- **The engine owns everything** and binds 127.0.0.1 only; a feature is a module that registers itself.
- **One catalogue.** Every command is declared once in the registry; after a change run `./formblocks agents sync`.
- **Clean room.** Write from `spec/` and the public LDraw documentation only; never another program's source, data or help text, and never name another vendor's product in code or interface text.
- **Licences.** Permissive dependencies pinned exactly; GPL and AGPL never in a distributed build; every dependency listed in `NOTICE.md`.
- **Versions** `x.yy.z` with dots. **Commits** of nodemode-ai's own work as `nodemode-ai <mackin@nodemode.ai>`; a contributor, and any chat or agent working for one, commits under the contributor's own name and GitHub email, and nobody else's commits are re-authored, re-signed, squashed or rebased. No attribution lines. Times in US Eastern.

## The checks CI runs

`.github/workflows/ci.yml` runs on pushes to `main` and `compile_v*` and on pull requests.

| Job | What it checks |
|---|---|
| `frontend` | `npm ci`, `npm run typecheck`, `npm run build` (Node from `.nvmrc`) |
| `backend` | Installs `backend/requirements.txt` and `backend/requirements-dev.txt`, `compileall`, `python formblocks_engine.py --selfcheck`, `pytest tests` (window authority and MCP tests, with a failing keyring backend), boots uvicorn on 8410 and probes `/api/health` |
| `scripts` | `bash -n` and executable bits on every shell script; no long dash in tracked Markdown and no pictograph in tracked text |
| `desktop` | After `frontend` and `backend`, on macOS (latest and Intel) and Windows: `./formblocks install --lite`, `install-desktop`, `freeze`, then `cargo check --locked` in `src-tauri` |
| `agents` | `setup/install_backend`, then `./formblocks agents check` (catalogue, manifest, references, mirrors) |

`.github/workflows/wiki.yml` publishes `.docs/wiki/` to the GitHub wiki on pushes to `main` that touch it.

## Pull requests

Branch from `main`, keep a pull request to one change, and merge with a merge commit (`fpush`) once CI passes. A maintainer bumps every version site together when releasing.

## Related

[[Releasing]] · [[Building]] · [[Troubleshooting]]
