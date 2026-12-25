# The program and its merge rules

Kept by the coordinating chat. Started 25 December 2026.

## Branches

`library-next` holds reviewed work. `codex/rebuild` does not move until Steve has looked. Nothing is pushed. The integration folder is `.claude/worktrees/library-next`.

**A module is merged only when all of this is true:**

1. A fresh chat that did not write it has tried to break it, reviewed its code against the [shared standard](README.md), and fixed or reported what it found.
2. Its own tests pass, the original 490 kit tests pass unchanged, and `check:kit` passes, after merging and on `library-next` itself.
3. It changes no existing file except its export line. Repairs are the exception.
4. The coordinating chat has read the code and rerun one central check by its own route.

## Rounds

| Round | Chats | State |
| --- | --- | --- |
| 1 · Build | Motion, meshes (two designs), implicit surfaces, special functions, Lie groups, World worklist, stable norms, repairs | Done |
| 2 · Break | [A fresh chat](breaking.md) for motion, special functions, Lie groups, implicit surfaces and stable norms | Running |
| 3 · Build | [The moving sheet](moving-sheet.md), [figures](figures.md), [mechanisms](mechanisms.md) | Next. The app runs five chats at once, so these start when the reviewers finish |
| 4 · Break and build | Review the three above. Build [the demo page](demo-page.md), lattices and elliptic functions, projective curves, light paths | Waiting |
| 5 · Use | Rebuild World scenes in batches, starting from the twenty in the [worklist](../world-worklist.md) | Waiting |

The worklist changed the order. World is held back mostly by drawing: a sheet that cannot move, graphs, and bars and slices.

**Meshes are not merged.** Steve chooses between the two designs.

Keep about eight chats running at most. At eleven the Mac reached a load of 141 on ten cores, mostly from parallel test suites.

## Decided

Steve approved these on 25 December: fix the stable norm bound. Stop at a crossing of motions. Require a key to zoom a figure in an article. Simple text labels for now, TeX later. Add arctangent to the formula language with its branch cut stated. When part of a page fails, the whole page stays at its last good inputs.

**Open:** whether undo covers sliders. The demo page builds it as one setting.

## Merged

- `693ffb3` The corrected outer stable norm polygon and note, checked against inner areas computed from explicit matrices.
- `760d98e` Repairs to four demos and the angle operation. Read in full. The metric rechecked against differences at 4,000 points, half of them at or beside t = ±π/2, and the tiles recounted.
- `52e4f6c` The World worklist. Documents only.
