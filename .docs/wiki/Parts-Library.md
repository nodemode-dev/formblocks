# The parts library

FormBlocks builds with the LDraw Parts Library, the open collection of brick shapes kept at ldraw.org by many authors. It is not bundled with FormBlocks and is never fetched without your consent.

## What is fetched, and from where

One archive, about 147 MB, from `https://library.ldraw.org/library/updates/complete.zip`. It holds the `parts` and `p` folders, the colour file `LDConfig.ldr` and the library's `CAreadme.txt`. FormBlocks contacts `library.ldraw.org` for three things only: to fetch that archive, to ask the server how big it is (a request that downloads nothing), and, when you choose **Check for an update**, to ask whether a newer archive is offered. It never checks for an update by itself, and the engine has no account and no telemetry.

## Licence

The parts and colours are the work of the library's many authors, under CC BY 2.0 and CC BY 4.0; each part's own file names its author and its licence. FormBlocks draws the parts from these files and does not change them. LDraw is a trademark owned and licensed by the Estate of James Jessiman; FormBlocks is not made or endorsed by LDraw.org. The library card in the window, Preferences (Library and agents) and `NOTICE.md` carry the credit.

## Who agrees

You do. On a first start the window shows a card, **The parts library**, with the address, the size (after you press **Ask the server**), the licence and a paragraph saying what will happen. Nothing downloads until you press **Fetch the library**. The command line asks for the same consent in words: `./formblocks cli library fetch --i-consent "https://library.ldraw.org/library/updates/complete.zip CC BY 2.0 and CC BY 4.0"`. The engine refuses a fetch asked by an agent program, even one that quotes the address and the licence.

## Using a copy you already have

Give FormBlocks a folder that holds `parts`, `p` and `LDConfig.ldr`, on the card or in Preferences, or with `./formblocks cli library use ~/ldraw`. It reads the folder where it is and never writes into it. `FORMBLOCKS_LDRAW_DIR` names a folder for the engine and the command line when your settings name none.

## Where a fetched library goes

Into `library/` inside the data folder: the downloaded archive, the unpacked `ldraw` folder, a manifest naming the release, and an index of the library's roughly 20,000 listed parts that the engine builds once and searches on every keystroke. Part meshes (the triangles and edge lines of a part, with its sub-files flattened) are kept in `meshes/`, keyed by the library update, so each part is flattened once.

## Commands

```sh
./formblocks cli library status        # found or not, where, the update, the consent text
./formblocks cli library check-update  # ask the server whether a newer archive is offered
./formblocks cli parts search brick 2 x 4
./formblocks cli parts show 3023       # a moved number follows to the part it moved to
./formblocks cli part-mesh 3001
./formblocks cli colours
```

A model refers to parts by number and never holds a library part's own lines, so a model is small, and opens in any program that has the library. A part the library does not have is kept in the model, listed as missing in the Parts tab and drawn as a marked box.
