---
name: window-keys
description: Reads and changes the keys the FormBlocks window answers to with keys.list, keys.set and keys.reset. Use when asked what key does something, to give a window command a different key or no key, to swap two keys, or to put the first keys back. These are the person's own settings, so ask before changing them.
---

# The window's keys

Every window command, such as Next Pick Mode, Hide Tool or Save Picture, has the keys it answers to. The person changes them on the Keys page of Preferences; the engine keeps the changes in its `keys` setting in the data folder and the window applies each one at once. The three commands below do the same from the command line or MCP. They are `read` or `view` commands, so they do not wait for the person's approval, but a key is the person's setting like the grid step: read freely, change only when asked.

## The commands

| Command | Kind | What it does |
| --- | --- | --- |
| `keys.list` | read | Every window command with the keys it answers to now, its first keys, and whether the person changed them. |
| `keys.set` | view | `command`, `keys` (a list written like `Mod+Shift+S`, or an empty list for no key), and `swap`. A key another command has is refused unless `swap` is true, which gives that other command this command's present key. |
| `keys.reset` | view | `command` puts one command's first keys back; with none, every command's. Refused when another command now has one of that command's first keys: change that one first. |

Keys are written as the window writes them: `Mod` is Ctrl, or Cmd on a Mac, and `Alt` is Option on a Mac. Command ids are the window's own (`select.pickMode`, `edit.hideTool`), which `keys.list` shows; they are not the engine's catalogue ids.

## What to know

- With no window open the engine knows only the keys the person changed: `keys.list` answers `known: false` and says to open the window once. A key that clashes with a first key of the window cannot be seen then, so open the window before you set keys. In that state a command id the window does not have is accepted too (setting `part.nothing` to F9 was); copy ids from `keys.list`.
- The window refuses keys it needs for itself (those that move the focus, open a menu, reload the window or open the agent dock), and a refusal comes back as one sentence naming the key and the command that holds it. Read it, and choose another key or ask the person whether to swap.
- Never change a key to get around something that did not work: a different key does not change what a command does.
- Tell the person what you changed and how to put it back: the arrow beside the key on the Keys page, or `keys.reset`.
