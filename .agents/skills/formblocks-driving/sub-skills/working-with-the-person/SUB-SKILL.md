---
name: working-with-the-person
description: Works with the person who has FormBlocks open, whose window asks them before an outside agent changes their model. Use when a change waits or is refused, when deciding what to say before changing or saving, when the person declines, when they edit at the same time, or when undoing could take back their work.
---

# Working with the person in the window

The person and the agent work on the same open model. Everything the agent changes shows in the window as it lands, goes into the same undo history, and can be undone by the person. The person decides what an outside agent may change.

## When the window asks

Read and view commands never ask. A `change` or `file` command, and undo and redo, sent by an outside agent through `./formblocks mcp`, waits while the window asks the person, for up to two minutes. The question names your program and the tool.

| The person answers | What happens |
| --- | --- |
| Deny | The call is refused and nothing changes. |
| Allow once | This call runs. The next change asks again. |
| Always allow | This call runs, and later changes from a program of the same name run without asking. |

So the first change asks, and once the person has chosen Always allow, it does not ask again, with one exception: `model.save_as`, `parts.list_save`, `picture.save` or `picture.steps` writing outside the folder of the model's own file asks every time, and the question then names the command and the path, whatever the person chose before. A model with no file yet has no folder, so its first save as always asks.

The question is the person's alone. Never answer it, never change the standing choice, and never reach for the engine's own routes or the window to do either: an approval you give yourself is not the person's (`sub-skills/agent-dock/SUB-SKILL.md`).

Each of your calls, and how it ended (`done`, `refused`, `failed`), is written into the read-only Outside agents tab of the window's dock, so the person can see what you asked for while the question is open. The person sets the standing choice, and forgets a program allowed by name, in the Outside agents dialog from the dock's menu.

`formblocks_status` answers the person's standing choice in `outside_agents`:

| `outside_agents` | `engine` | A change |
| --- | --- | --- |
| `ask` | `running` | Waits for the person's answer. |
| `allowed`, or your program allowed always | either | Runs at once (a save outside the folder still asks). |
| `blocked` | either | Refused. |
| `ask` | `headless` | Refused: no window is open, so nobody can allow it. Ask the person to start FormBlocks. |

A program in a tab of the window's agent dock is the person's own and is not asked (`sub-skills/agent-dock/SUB-SKILL.md`), unless agents are blocked.

## Before the first change

Say in one or two sentences what you are going to build or change, so the question in the window makes sense when it appears. Group the work: a person asked twenty times in a row will choose Always allow or Deny out of tiredness, and either is worse than a clear first question.

## When the person declines

The answer is final for that change. Do not resend it, do not do the same thing by other commands, do not try another tool. Say what you wanted to do and why, and ask what they want instead. A timeout ("Nobody answered") is not a decline: ask them to look at the window, then send it once more.

## Saving

Say where a file will go before `model.save_as`, and use the folder the person named. Saving next to the model's own file asks only by the person's standing choice; anywhere else asks every time, which is the person's protection against files written where they did not expect.

## Sharing the undo history

- `formblocks_undo` takes back the newest change in the model, whoever made it. Undo only right after your own change, and read `labels` in the answer to confirm it took back yours.
- If the person may have changed something since, read `model.tree` first and fix your mistake with a change command instead of undo.
- Every change answers `undo`, its label in the Edit menu, so you can tell the person exactly what to undo.

## Editing at the same time

The person can select, move and delete parts while you work. Before acting on an id you read a while ago, read it again: `formblocks_status` answers the revision, which rises with every change by either of you. Pass `ids` instead of relying on the selection.

## Discarding

Never pass `discard: true` to `model.new` or `model.open` unless the person has said, in this conversation, to drop their unsaved changes.
