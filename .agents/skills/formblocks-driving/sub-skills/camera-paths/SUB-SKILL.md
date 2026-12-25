---
name: camera-paths
description: Makes camera paths in a FormBlocks model that an animation flies along, with path.orbit (a ring or spiral round the model), path.save (through saved views or points of your own), path.reverse, path.remove and path.list. Use when asked for a fly-through, a fly-over, a camera that circles, spirals or glides from one view to the next, or to change the speed or direction of a camera move.
---

# Camera paths

A camera path is 2 to 200 points the camera passes, each with a place, something it looks at, a field of view and a time. It is saved in the model (at most 50) and does nothing until an animation's camera move names it.

For a plain circle an animation needs no path: a camera move of kind `orbit` fits any model. Make a path when the camera should spiral, pass certain places, or be edited by the person in the 3D view.

## Three ways to make one

| Way | Call |
| --- | --- |
| A ring or spiral round the model | `path.orbit` with `turns`, `height` (degrees above the middle), `height_to` for a rising path, `distance` (1 fits the model, 0.5 is twice as near), `seconds` |
| Through saved views | `path.save` with `from_views` (names in order, two or more) and `seconds` between two of them |
| Points of your own | `path.save` with `path: {"keys": [...]}`, each key `position`, `target`, `fov`, `at` (seconds from the first point, rising) |

```bash
./formblocks cli run path.orbit name=Ring turns=1 height=25 distance=1.2
./formblocks cli run path.orbit name="Spiral up" turns=2 height=5 height_to=60 seconds=12
./formblocks cli run path.save name=Tour 'from_views=["Front","Close"]' seconds=3
```

Prefer saved views to points you worked out, and from outside the window use them for more than three points, since one argument may hold at most 400 characters: frame each with `camera.view` and `camera.orbit`, look at it with a small picture, keep it with `views.save`, then join them. Points are in LDraw axes (-Y up); `path: {"scene": {"keys": [...]}}` without `keys` takes the window's axes instead.

## How it moves

| Field | Meaning |
| --- | --- |
| `smooth` | A curve through the points (true, the normal) or straight lines |
| `closed` | Goes back to the first point |
| `steady` | One speed all the way; the points' times are ignored, the total stays |

A point repeated with a later time is a pause. `path.reverse` turns the path round, times included.

## Using it

Name the path in a camera move of `anim.save` and make the move as long as the path (`seconds` in the answer), or longer to fly slower:

```json
{"start": 0, "length": 8, "source": {"kind": "path", "path": "Ring"}}
```

`path.list` answers `used_by` for each path. `path.remove` makes the moves that used it free, in the same undo step, and names those animations in `freed_in`: tell the person, since those films now have a gap.

## Traps

- `path.save` with the `id` of a saved path merges: `keys` is replaced whole, everything else stays. A name already used is refused unless `replace` is true.
- `from_views` copies the views as they are now. Changing a view later does not move the path.
- A path knows nothing of the model: when the model grows, its points stay. Make a ring again with the same call and `replace: true`.
- Every command here but `path.list` is a change: one undo step, and it waits for the person when you are an outside agent.
