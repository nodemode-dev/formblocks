---
name: parts-library-and-scratch
description: Works with the LDraw parts library while developing FormBlocks, covering where the engine finds it, the consent-gated fetch, a scratch copy unpacked outside the tree for checks, throwaway data folders, and the caches the library feeds. Use when a check needs real parts, when library code changes, when a placement or mesh fails for want of a library, or before anything could put library files into the repository.
---

# The parts library and the scratch copy

The parts library is data the person fetches or already has, never part of FormBlocks: not in this repository, an installer, a release or a test folder. It is the work of its many authors under CC BY 2.0 and CC BY 4.0, and the attribution of `spec/LDRAW.md`, "The attribution FormBlocks shows", appears word for word in the About box, beside the consent and in `NOTICE.md`.

## Where the engine finds it

`library/locate.py` tries, in order:

1. The folder in the person's settings (`library_folder` in `settings.json`, set by "Find a folder" on the library card or `./formblocks cli library use FOLDER`).
2. The folder in `FORMBLOCKS_LDRAW_DIR`.
3. The copy fetched into the data folder, `library/` with its `manifest.json`.

A folder counts when it holds `parts`, `p` and `LDConfig.ldr`. FormBlocks reads a found folder in place and never writes into it. `./formblocks cli library status` (or `library.status`) answers which was used (`source`), the update, whether the index is ready, and every folder tried with what it lacked.

## The fetch

- One address only: `https://library.ldraw.org/library/updates/complete.zip`.
- It starts only with the person's consent: the Fetch button on the library card, or `./formblocks cli library fetch --i-consent "ADDRESS LICENCE"` typed by the person. No catalogue command and no MCP tool starts it, and the engine refuses a fetch an agent asks for.
- An agent never runs the fetch and never supplies the consent words, not even on a development machine, and never fetches the archive some other way to get around it.
- After a fetch the engine records the address, size, server date, SHA-256 and release (`spec/LDRAW.md`, "What FormBlocks records").
- A change to the fetch, the consent text or the attribution starts in `spec/` (`sub-skills/clean-room-and-spec/SUB-SKILL.md`).

## The scratch copy

On a check machine the library may already be unpacked outside the tree, as it is at `/tmp/fb-lib/ldraw` here. Point the engine at it for a check, and only for a check:

```bash
FORMBLOCKS_LDRAW_DIR=/tmp/fb-lib/ldraw FORMBLOCKS_DATA_DIR=/tmp/[folder] FORMBLOCKS_PORT=[port] ./formblocks backend
FORMBLOCKS_LDRAW_DIR=/tmp/fb-lib/ldraw ./formblocks cli run part.connectors part=3001 --settings-dir ''
```

- Never copy, commit, quote or bundle anything from it: no part file, no `LDConfig.ldr`, no generated index, no mesh cache, not in a fixture, a sample model's own lines or a screenshot committed to the tree. A model may name a part (`3001.dat`); it never holds the part's lines.
- Give each run a data folder of its own (`FORMBLOCKS_DATA_DIR`, or `--settings-dir ''` for a throwaway one) and a port of its own when other agents run the app, so you neither read their caches nor fight over the engine lock.
- The first use of a library builds its parts index (about 20,000 parts on the 2026-10 update), which takes a while; later runs load the saved index from the data folder.

## The caches the library feeds

All in the data folder, keyed so a library update rebuilds only what changed:

| Cache | Keyed by | Package |
| --- | --- | --- |
| The parts index (`library/` index files) | the library folder and update | `library/` |
| Part meshes (`meshes/`) | library update, quality and part | `mesh/` |
| Derived connectors (`cache/connectors/`) | library release and checksum, part, the overrides met, each kind's version | `connect/` |

When a check gives an old answer after a change to deriving or flattening, use a new data folder rather than deleting someone else's cache.

## When there is no library

Every command that needs a part answers "No LDraw parts library is installed". That is the right answer on a clean machine; do not work around it in code. Checks that need no parts (the selfcheck, `scripts/mcp_smoke.py`, which adds and undoes a step) still run.
