# The moving sheet: report

`sheet` now has `update(surface)`. Three World scenes are rebuilt on it.

```ts
const mesh = sheet(torus(0.5), { samples: [129, 65] })
mesh.update(torus(0.7))   // same buffers and material, new shape, exact normals
```

[Guide for authors](../../../../kit/three/README.md) · [sheet.ts](../../../../kit/three/sheet.ts) · [formula-grid.ts](../../../../kit/three/formula-grid.ts) · [sheet-normals.ts](../../../../kit/three/sheet-normals.ts)

## What works, and how I know

| Claim | Evidence |
| --- | --- |
| An updated sheet equals a fresh one | Positions, normals, triangles, bounds and issues are identical for plain functions, with and without holes |
| Normals are exact with derivatives | Within 10⁻⁶ of the torus formula at every point, and equal across both seams. Triangle normals miss by over 0.01 on the same grid |
| Poles are right | Within 2 × 10⁻³ at a sphere's poles on a 49 × 33 grid, including one where rounding reverses the tangent |
| The formula path changes no result | Nine formulas give the same points, holes and issues as `sampleInto`, bit for bit |
| Shadows follow | On WebGPU, 0 pixels differ from a fresh sheet and its shadow, over five shapes |
| GPU memory is steady | Identical counts and bytes before and after 300 updates with holes opening and closing |
| A surface that throws is harmless | The last drawing is untouched |

Five deliberate breakages each made a test fail: stale triangles, an index not released, no test for vanishing tangents, ignored failures, and a stale box.

The GPU checks are in `test/kit/browser/moving-sheet.html`.

All 537 kit tests pass: the 519 that existed, unchanged, and 18 new ones. `npm run check:kit` passes. A fresh reader solved a new problem from the guide alone, and I filled the gaps it found.

## Time per update

Milliseconds, best of 12, side by side on a very busy machine (load average above 150). **Only the ratios mean anything, and those are rough.**

| | 100 × 100 | 300 × 300 | 500 × 500 |
| --- | ---: | ---: | ---: |
| A new sheet each time | 6.5 | 196 | 878 |
| `update`, plain function | 5.6 | 64 | 639 |
| `update`, formula | 2.5 | 13 | 113 |
| `update`, the kit's Taylor `partials` | 168 | 1244 | 5173 |

The formula path is about five times faster than a plain function at the two larger sizes, although it also computes exact normals. The torus demo ran at 66 ms a frame under that load. I have no figure for a quiet machine.

## Choices

- **The first drawing is unchanged.** Exact normals begin with the first `update`, because existing calls had to behave exactly as before. See the question below.
- **Work is sorted by variable, one row at a time.** This is the GPU study's lesson without its translator. Every operation works on a whole row, and those in one variable run once. It is about 100 lines, so I kept it. It is needed: `partials` computes second derivatives and is far too slow for motion.
- **Holes.** The triangle list is rewritten only when the holes change, and unused entries collapse to a point. A sheet that starts with holes has a short list, which is replaced once and released. I rejected a draw range because a host may be using it.
- **Second design considered:** `sheet(parameters => surface)`, where the sheet holds the parameters. It would hide when work happens, and `tube` already uses `update`.
- **The chart may change** between updates, as it can for `tube`.

## The scenes

| Demo | World scene | Differences |
| --- | --- | --- |
| `sudanese-mobius` | `topology/sudaneseMobius` | A test checks that the edge is a circle at four rotations |
| `world-maps` | `maps/mercatorMap`, with `archimedesMap` and `equirectangularMap` | Sliders run forward, no holes on the way, both poles trimmed. Added equal circles, which show what each map keeps |
| `flat-torus-modes` | `pde/eigenfunctionsTorus` | The frequency uses both radii. Colors sit where the shape is |

I looked at all three in a browser, with no console errors. The first two came from the numbers in the notes and World's formulas. I did not run World beside them.

They share two new files in `demos/_shared/studies/`: `moving-stage.ts` (camera, light, floor) and `three-sphere.ts` (rotation and projection).

## What surprised me

- `partials` on a formula surface throws an ordinary `RangeError` where a derivative fails, not an `EvaluationError`. Inside `sheet` only the formula path avoids this.
- Plain functions with many holes are slow, because every missing point throws an exception. Formulas do not have this cost.

## Changes wanted in existing files

1. `kit/README.md` says "`sheet` samples once". Change that and link to `kit/three/README.md`, which I added because I could not edit the main guide.
2. `kit/three/tsconfig.json`: include the three demo folders. I checked their types with a private configuration.
3. `kit/math/functions/taylor.ts`: throw an `EvaluationError` for a nonfinite coefficient.
4. Missing points are stored at the origin, so the bounds of a sheet with holes always include it. This is old behavior and safe for picking. It can spoil automatic framing.

## Left out

Moving triangle meshes (`threeSphereMesh`), matching seams for plain functions, and anything on the GPU.

## Only Steve can decide

**Should the first drawing of a formula also use exact normals?** I recommend yes. It is a small change, and then `sheet(X)` and `update(X)` would always agree. No call on this branch passes a surface with derivatives, so no picture here would change.
