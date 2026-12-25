---
name: window-text
description: Adds or changes words in FormBlocks' window - which strings file they go in, how the file is registered so every language can translate it, how translations are keyed by the English text, and icons and help that go with a new control. Use when adding a label, tooltip, notice, menu name or empty state, renaming a command, fixing a text that stays English in another language, or working on the language files.
---

# Words in the window

Load `sub-skills/laws-and-logs/SUB-SKILL.md` first.

## Where a text lives

| Text | File |
| --- | --- |
| Shared words, menus, dialogs | `frontend/src/ui/strings.ts` (`S`), `suite-strings.ts` (`A`), `panel-strings.ts` (`P`) |
| One feature's words | A file of that feature: `anim-strings.ts` (`AN`), `path-strings.ts` (`CP`), `scene-strings.ts` (`SC`), `manual-strings.ts` (`MN`), `workspace-strings.ts` (`W`), `dock-panels/strings.ts` (`DP`), `my-panels/strings.ts` (`MP`), `guide-strings.ts` (`GD`), and others beside them |
| A command's title and sentence in the menus | The `cmd: { title, summary }` of the feature's strings |
| A command's title and sentence for agents | The engine's catalogue (`sub-skills/add-command/SUB-SKILL.md`); these stay English |

No text is written inside a module's markup. A new feature gets a strings file of its own, shaped like `ui/hide-strings.ts`: one exported object, nested by part of the interface.

## Registering it

Import the object in `frontend/src/main.ts` and add it to the one list there. The list is walked before any other module loads, and each string in it is replaced by its translation in place. A text outside the list, or one read before `main.ts` runs, stays English in every language; that is the usual cause of a half translated window.

## How languages work

- `frontend/src/ui/i18n/langs.ts` names the languages; each has one table, `ui/i18n/[code].ts`, keyed by the English text itself. A regional table falls back to its parent.
- So changing an English text by one letter drops its translation everywhere. Change one only when it misleads, and then change its key in every table in the same change, or say which texts wait for translators.
- Reuse a text that exists: `grep` for the words first. The same word for two things (Build the workspace and Build the verb) needs two different English texts when they translate differently.
- A trailing `...` or `:` is set aside for the lookup, so `Export` and `Export...` share one entry. `{n}`, `{name}` and the like are places filled in at run time and stay as they are in every language.
- German runs about a third longer than English, and Arabic runs right to left. Lay controls out for both.

## What good words are

- Say what the control does, in words someone who has never built a model knows. No shop words, no abbreviations, no unit without its name.
- Title case for command titles, sentence case for sentences. No exclamation, no "please", no "simply".
- An empty state says what to do next and has a button that does it.
- A refusal names the thing and what to do. The engine's own refusals are English sentences shown as they are.

## A new control needs more than its label

1. An icon by name from `ui/icons.ts`, whose drawings are in `ui/icon-set.ts`: 24 px grid, one line weight, `currentColor`. One tool has one icon everywhere. Draw a brick only with the shared `brick` helper there.
2. A tooltip and an accessible name; a visible focus; at least 36 px where a finger is used.
3. A place in the help: `ui/help-card.ts` (What Can I Do Here?) when it is one of the main things of a workspace, and the Keys and Gestures page when it has a key.

## Checking

`npm run typecheck`, then look at the window in English and in one other language (Preferences, General, then start the window again). A text that stayed English is either missing from the list in `main.ts` or has no row in that table.
