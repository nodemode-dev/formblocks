---
name: animations
description: Builds saved animations of a FormBlocks model by chaining animation types and camera moves with anim.save, starts from ready-made presets with anim.preset_apply, keeps and shares presets, and plays or films the result with play.start, play.frame and play.frames. Use when asked to combine or stack animations, animate only some steps or colours, build and take apart, loop a build, move the camera during a build, or save an animation as a preset. For one plain kind, play-build is enough.
---

# Animations

An animation is a named list of clips that play one after another, with a track of camera moves beside them. It is saved in the model (`.fblk`, `.ldr`, `.mpd`), and every change is one undo step. A model holds at most 50, each with up to 60 clips and 60 camera moves.

## The quickest way: a preset

`anim.presets` lists nine ready-made ones and the person's own. `anim.preset_apply` with `preset` makes a new animation fitted to the open model's steps:

| Preset | What it does |
| --- | --- |
| Showcase | Floats together, then one slow turn round the model |
| Quick build | The whole build in five seconds |
| Build and take apart | Rains down, stands, comes apart; made to loop |
| Step tour | Step by step, the camera close to what is new |
| Drone fly-round | Rises in layers while the camera flies round, then climbs |
| Close-up assembly | Parts snap in one by one, then the camera pulls back |
| Loop for social | Eight seconds that start and end on nothing |
| Manual style | Turns the steps like pages |
| Three acts | Rain, then spiral, then pop, a third of the steps each |

## A chain of your own

Plain type names are enough for a first version:

```bash
./formblocks cli run anim.save name=Demo 'clips=["rain","steps","orbit"]'
```

That plays three whole builds in a row. To build one model in parts, give each clip its steps, in an `animation` object:

```json
{"animation": {"name": "Two halves",
  "clips": [
    {"type": "rain", "scope": {"what": "steps", "steps": [1, 4]}},
    {"type": "Snowfall", "scope": {"what": "steps", "steps": [5, 9]}, "join": {"how": "overlap", "seconds": 0.5}},
    {"type": "still", "length": 6}]}}
```

Then add the camera to it, by the `id` the answer gave:

```json
{"animation": {"id": "a1", "camera": [
  {"start": 0, "length": 6, "source": {"kind": "follow", "distance": 1}},
  {"start": 8, "length": 6, "source": {"kind": "orbit", "turns": 1}}]}}
```

Two calls rather than one for a reason: the window shows the person every argument in full, so a call from outside it with an argument over 400 characters is refused, unasked. Leave out every field that has its normal value. For a longer chain, start from a preset and change it.

### A clip

| Field | Meaning |
| --- | --- |
| `type` | One of the 15 kinds of `play.kinds`, `still` (the parts stand), or a type of `anim.types` by name or as `custom:[id]` |
| `scope` | `{"what": "all"}`, `steps` with `[first, last]`, `colours` with codes, or `parts` with placement ids |
| `length` | Seconds; null for the type's own |
| `speed`, `reverse` | 0.25 to 4; played backwards |
| `delay`, `hold` | Seconds before and after |
| `join` | How it follows the clip before: `cut`, `fade` or `overlap` with `seconds` |

A part shows the clip that is playing if that clip has it; else how the last earlier clip left it; else how the first later clip will find it, which for a building type is not there yet. So "rain for steps 1 to 4, pop for 5 to 9, then still" builds one model, and "rain, then rewind" builds it and takes it apart.

### A camera move

`start`, `length`, `ease`, `blend` (seconds of gliding from the move before) and a `source`:

| `source` | Meaning |
| --- | --- |
| `{"kind": "orbit", "turns": 1, "height": 25, "distance": 1}` | Round the model. `height` is degrees above its middle; `distance` 1 shows all of it, 0.5 is twice as near |
| `{"kind": "follow", "distance": 1}` | Looks at the newest part; 1 is close |
| `{"kind": "path", "path": "Ring"}` | Flies a camera path (`sub-skills/camera-paths/SUB-SKILL.md`); `reverse` turns it round |
| `{"kind": "view", "view": "Hero"}` | A saved view |
| `{"kind": "free"}` | The person has the camera |

Without camera moves, a type that moves the camera itself (orbit, macro, exploded, scatter) does so during its clip. The animation ends when the last clip and the last move are over, then holds for `endHold` seconds (2 when left out). To turn round the finished model, add a `still` clip as long as the move.

## Parts that move

For a crank, a gear, a door or stop motion, give parts keys of their own with `anim.move_key`: `animation`, `ids`, `at` in seconds, `shift` in LDU, and `axis`, `angle` and `about` for a turn; an angle may pass 360. Shift and angle count from where the part stands in the model. `ease` is how it gets there: `linear`, `in-out`, `hold` for stop motion, `bounce`, `spring` and others. Without `animation` a new one is made in which the model stands still; in one of your own, let a `still` clip last as long as the movement.

Two gears that mesh: turn each about its own axle, the second by minus the first's angle times the first's teeth over the second's. The engine works out no gears and holds no joints.

`anim.record_start`, moving parts with ordinary commands, `anim.record_key` with `at`, and `anim.record_stop` do the same by example; stop always puts the model back. Never leave a recording running. `anim.move_remove` takes keys or a whole movement away.

## Changing one

- `anim.list` answers all of them whole; `anim.get` answers one with everything it uses and `notes` in plain words about anything missing.
- `anim.save` with `{"animation": {"id": "a1", ...}}` changes only the fields given, but `clips` and `camera` are replaced whole: read the animation, change the list, send all of it back.
- `loop`, `anim.rename`, `anim.remove`. A name already used is refused unless `replace` is true.
- Read `notes` in every answer: a missing type became `still`, a missing path or view became free.

## Presets of the person's own

`anim.preset_save` with `animation` keeps one for any model: step ranges become shares of the steps, and its own types, paths and views go with it. `anim.preset_export` writes a `.json` file (or answers the text without `path`), `anim.preset_import` reads one, `anim.preset_delete` removes one. Saving, importing and deleting change what the person keeps on this computer (kind `setting`): not an undo step, and an outside agent waits for the person.

## Look, then film

1. `play.frame` with `animation`, `at` 0.1, 0.5 and 0.95, 640 by 360, and read the pictures: nothing there too early, the camera on the model, the finished model whole at the end.
2. `workspace.show name=animate`, then `play.start` with `animation` to show the person.
3. `play.frames` with `animation` for the video (`sub-skills/play-build/SUB-SKILL.md`). `manual.make` takes an animation's name in `animation` as well.
