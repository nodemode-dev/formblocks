---
name: planning-session
description: Runs a planning session with the person before any part of a FormBlocks model is placed, and keeps the agreed plan in the model with plan.set, plan.get and plan.clear, so every later step is built against it. Use when the person asks to design, plan or think through a model first, when a new model is empty, or when an agent is about to build something the person only described in words.
---

# Planning session

A model built straight from a sentence drifts: the agent guesses the size, the colours and the order, and the person sees the guesses only once parts are placed. A planning session settles those first, in words, and keeps the result in the model so it survives the session, a new agent, or a closed window.

## The plan

`plan.set` writes it; only the fields given change. `plan.get` reads it back; the Info panel shows it to the person under Plan. It is saved only in `.fblk` project files (an `.ldr` or `.mpd` keeps the model, not the plan).

| Field | What to settle | Example |
| --- | --- | --- |
| `title` | What it is called; also the manual's title | `Corner Bakery` |
| `goal` | One or two sentences on what it is and what it must do | `A two-storey shop with an opening front and a removable roof.` |
| `builder` | Who builds it from the manual | `ages 8 and up` |
| `footprint` | The base in studs, across (X) and deep (Z), two whole numbers | `[16, 16]` |
| `height` | In bricks, a number | `20` |
| `colours` | The palette as colour codes (`colours.list` gives code and name) | `[19, 320, 15]` |
| `sections` | The big parts in building order, as a list | `["base and floor", "ground floor walls", "upper floor", "roof"]` |
| `submodels` | Groups built on the side, with how many | `["window x4", "awning x1"]` |
| `steps` | A step outline, a line per step or run of steps | `["1-3 base plate and floor tiles", "4-9 walls to the window line"]` |
| `notes` | Anything else: parts to avoid, a must-have detail | |
| `agreed` | `true` only after the person said yes to the plan | |

Changing any field other than `notes` sets `agreed` back to `false` unless `agreed` is given in the same call, because a changed plan is a new plan the person has not seen.

## The session

1. `plan.get`. When there is a plan, read it to the person and ask what changed; do not start over.
2. Ask the few questions that decide the build, in one message, with choices where they help: what it is and for whom, how big, which colours, what must open, move or come off. Leave everything else to sensible defaults and say what they are.
3. Write the answers with one `plan.set`, then show the plan back in a few lines.
4. Propose `sections`, `submodels` and a `steps` outline. Sections follow building order (base first, roof last); a repeated group becomes a submodel (`submodel-callouts`); a step adds one idea (`step-design`).
5. Ask the person to agree. Only after a clear yes, `plan.set` with `agreed: true`.
6. Gather the parts next (`parts-bin`), then build in the order of `sections`, one step per outline line, starting each with `step.break_after` and no `id`.

`plan.set`, `plan.clear` and `agreed` are changes to the model: one undo step each, and they wait for the person's approval when you are an outside agent. `plan.get` never asks.

## While building

Build against the plan. When the build shows the plan was wrong (a wall too thin, a colour missing from the library), stop, say so, change the plan with `plan.set`, and ask for agreement again before going on. Never quietly build something other than the plan.
