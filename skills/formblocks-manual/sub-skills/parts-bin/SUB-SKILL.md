---
name: parts-bin
description: Gathers the parts for a FormBlocks build into a parts bin before building, with bin.add, bin.remove, bin.fill, bin.list and bin.clear, so the palette's This build tab shows only those parts and the manual opens with a pick list. Use when the person wants to sort out the parts first, build from a set of parts they own, see what is short, or print a list of parts to gather.
---

# Parts bin

A builder sorts the parts for a model out of the box before starting. The parts bin is that pile, kept in the model: each part and colour with a count. It does three things:

- The parts palette gains a **This build** tab listing only the parts in the bin, so the person and any agent pick from the pile, not from thousands of library parts.
- `bin.list` answers, per part and colour, how many were gathered (`count`), how many the model already uses (`placed`) and how many are left (`left`); `short` lists rows where the model uses more than were gathered, and `outside` lists parts the model uses that are not in the bin at all.
- The manual's pick list (`page-layout`) prints the bin, so the builder gathers exactly those parts.

The bin is saved only in `.fblk` project files.

## Two ways to fill it

**Gather first, then build.** After the plan is agreed (`planning-session`), work out the parts from the plan and add them: `bin.add` with `part` (a file name such as `3001.dat`), `colour` (a colour number) and `count`. Find part names with `parts.search` and colours with `colours.list` (`formblocks-driving`); never invent a part number. Then build from the This build tab. `bin.list` during the build shows what is left; a part in `short` or `outside` means the plan or the build changed, so tell the person.

**Build first, then gather.** For a model that is already built, `bin.fill` makes the bin exactly what the model uses. Use this before making a manual of an existing model, so the pick list matches the bill of materials.

`bin.remove` takes a part out, all of it or `count` of it; `bin.clear` empties the bin. Every change is one undo step and waits for the person's approval when you are an outside agent; `bin.list` never asks.

## Before the manual

Run `bin.list`. When `short` or `outside` has rows, the pick list would send the builder off with too few parts: either `bin.fill` (the model is right) or change the model (the bin is right), with the person's say. `collect_manual.py` writes the bin into the manifest as `bin`; the composer prints the bin as the pick list, or the bill of materials when the bin is empty.
