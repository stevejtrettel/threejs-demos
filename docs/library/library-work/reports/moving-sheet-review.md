# The moving sheet: review

**Merge.** The update, the fast path and the hole handling held up under every attack. The errors were in normals at exceptional points, and they are fixed on this branch.

[The report under review](moving-sheet.md) · [sheet.ts](../../../../kit/three/sheet.ts) · [sheet-normals.ts](../../../../kit/three/sheet-normals.ts) · [Guide](../../../../kit/three/README.md)

## Attacks that worked

| Attack | What happened | Now |
| --- | --- | --- |
| A sphere sampled in three rows, or `partials` that fail everywhere | Drawn points kept a zero normal, 18 of them on the sphere | They take the average of their triangles |
| A crease, z = \|x\| | The normal came from one side only. The picture was about twice as far from a fine mesh as with triangle normals | Halfway between the two sides, as good as triangle normals. A cusp still takes one side |
| "No call on this branch passes a surface with derivatives" | False. `experiments/studio/web/fan.ts` does | It is the picture compared below |
| Breaking the code in ten small ways | Four breaks passed the tests: the chart scaling in both places, a failure in an operation on u alone, and exact normals left over after a plain update. The last guards a line I had rewritten | Each has a test |

## Attacks that failed

- **Old calls.** Five plain surfaces at three sizes, including holes and an empty sheet, give the same bytes as the code before this work: positions, normals, triangles, bounds and issues.
- **Fast path.** 1,500 random formulas mixing u and v, with 17,795 missing points, match `sampleInto` bit for bit. Their normals match the Taylor `partials` within 5 × 10⁻⁸.
- **Normals by a theorem.** The associate family from catenoid to helicoid must keep its Gauss map. Over 40 updates it did, to rounding.
- **Failed updates.** Errors in the surface or in its `partials`, wrong return values and an object that is not a surface all throw and leave the drawing alone.
- **Memory.** Heap and buffers were flat over 1,200 updates with moving holes. GPU counts and bytes were identical before and after 300.
- **Holes, moves and picking.** A sheet that starts with no triangles, then moves 1,000 units, picks correctly and misses its hole and its old place. On the GPU, a sheet that starts with no triangles matches a fresh one exactly once it has some.
- **Sample counts** cannot change through `update`. A new domain is sampled with the same counts.

## The first drawing is now exact

`sheet(X)` and `update(X)` agree. I compared both kinds of normals with a much finer mesh on WebGPU. Entries are root mean square differences in color, out of 255.

| Surface | Triangle normals | Exact normals |
| --- | ---: | ---: |
| Studio's geodesic fan, the one existing picture affected | 0.293 | 0.291 |
| Torus, 33 × 17 | 5.74 | 5.57 |
| Sphere, 33 × 17 | 4.38 | 4.33 |
| Fine ripple | 1.60 | 1.12 |
| Crease | 0.968 | 0.969 |
| Cusp | 0.67 | 0.59 |
| √u, up to its edge | 0.96 | 1.07 |
| Square root around a hole | 9.28 | 9.28 |

The coarse outline causes most of the difference on the torus, the sphere and the hole, and normals cannot change that.

The fan's worst normal error falls from 1.4° to rounding. Only √u is worse, because its slope is infinite at the edge and the limit is only estimated. No existing drawing has such an edge.

## Also changed

- The guide says when a hit goes stale. After an update its triangle number and `uv` may mean something else.
- `kit/README.md` says a sheet can move and links to the guide. The type check covers the three new demos, and they pass.

I ran the three demos in headless Chrome with WebGPU, moved their sliders, and saw correct pictures and no errors from the page.

## What remains weak

- A sheet with holes keeps its missing points at the origin, so its bounds always reach there. Picking and culling stay safe. Automatic framing of a sheet far from the origin will be wrong. This is older than `update`.
- A hand-made surface that borrows `partials` from a formula surface throws where a derivative fails, because `taylor.ts` raises an ordinary `RangeError`. It should raise an `EvaluationError`. I did not edit it.
- An object copied from a formula surface with a replaced `evaluateInto` is still drawn from its formula. Nothing in the repository does this.
- I did not repeat the timings. The machine was too busy.

## Checks

All 541 kit tests pass: the 537 on the branch and 4 new ones. One existing test now also checks the first drawing. `npm run check:kit` passes. The GPU page `test/kit/browser/moving-sheet.html` passes.
