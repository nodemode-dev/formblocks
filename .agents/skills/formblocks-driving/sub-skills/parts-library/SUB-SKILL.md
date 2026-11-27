---
name: parts-library
description: Reads whether FormBlocks has an LDraw parts library in use, and what to do when it has none. Use when a placement or search answers that no library is installed, when asked about the library's update, folder or licence, or when someone asks the agent to download or fetch the library, which only the person can consent to.
---

# The parts library

FormBlocks draws and seats parts from the LDraw parts library, a set of files on the person's computer that FormBlocks never ships. Without it nothing can be searched or placed. The library is the work of its many authors, under CC BY 2.0 and CC BY 4.0; every part file names its own author and licence.

## Reading the status

`library.status` (`cmd_library_status`, or `./formblocks cli library status`) only reads. It answers:

| Field | Meaning |
| --- | --- |
| `found` | Whether a library is in use. |
| `folder`, `source` | Where it is, and how it was found (the person's setting, the fetched copy, or the `FORMBLOCKS_LDRAW_DIR` environment variable). |
| `update` | The library release, such as `2026-10`. |
| `index_ready`, `indexing`, `parts` | Whether the search index is built and how many parts it lists. Search waits for the index. |
| `fetch` | A fetch in progress, if any, with its stage and progress. |
| `card` | The address, licence, consent sentence and attribution the window's library card shows. |

Reading never fetches and never touches the network.

## The fetch is the person's to give

The library comes from one address, `https://library.ldraw.org/library/updates/complete.zip`, and only after the person consents: on the library card in the window, or by typing `./formblocks cli library fetch --i-consent "ADDRESS LICENCE"` themselves. The consent is theirs because the download is theirs: it uses their network and disk, and they accept the licence.

- No MCP tool starts a fetch, and the engine refuses a fetch an agent asks for.
- Never run `library fetch` yourself, even from a shell where you could, and never type the consent words for the person. Do not look for another way to download the library.
- When there is no library: say so in one sentence, name the two ways the person can give it (the library card in the window, or the command above, run by them), and stop building until `library.status` answers `found: true`.

## A library the person already has

If the person says they have the library unpacked already, it is a folder holding `parts`, `p` and `LDConfig.ldr`. The person can point FormBlocks at it on the library card ("Find a folder") or with `./formblocks cli library use FOLDER`; FormBlocks reads it in place and never writes into it. Suggest this; let the person do it, or run it only when they have asked you to and named the folder.

## Updates

`./formblocks cli library check-update` asks the library's server whether a newer archive is offered; it is a network call, so it is the person's to run too. Saved models keep part references, so a newer library opens them unchanged; parts the library has reshaped are drawn in their new shape.

## The attribution

When you tell the person about the library or credit it in something you write, use the `card.attribution` sentence `library.status` answers, word for word.
