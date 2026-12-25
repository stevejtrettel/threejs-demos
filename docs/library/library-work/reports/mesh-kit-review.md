**Merge.** The mathematics held up on every surface I tried within ordinary sizes, and no old check was weakened. The errors were at the edges: extreme sizes, flat triangles, editing while walking, and one GPU leak. They are fixed on `review-mesh`.

[The report under review](mesh-kit.md) · [Mesh guide](../../../../kit/mesh/README.md) · [Drawing guide](../../../../kit/three/mesh-drawing.md)

## Attacks that worked

Each has its own commit, with a test that failed before.

| Attack | What happened | Now |
| --- | --- | --- |
| Flip edges while going through `work.connectivity.fan(v)` | The loop never ended | `fan` returns a list |
| Flip where all four corners are left with no area | The conserved field became NaN, and only `finish` noticed | Refused before anything changes. If there was no area to begin with, values stay |
| Distance on a sphere of radius 10⁶ | The solver gave up | Works from 10⁻⁶⁰ to 10⁷⁵ |
| A sphere of radius 10⁸⁰ or 10⁻⁸⁰ | Distance and curvature were wrong, with no error | `meshMetric` refuses it |
| Draw a value with 3 numbers per vertex, then 1 | The old buffer stayed on the GPU, 20 of them after 20 changes | Freed. Checked on WebGPU, where my first fix failed though its test passed |
| Call `show(mesh)` on a `fieldSheet` | It lost its values and drew one color | Its `show` takes a field |

**Memory of `fieldSheet`.** 6.9 MB was acceptable but wasteful. Without the unused normals it is 3.9 MB, against 1.6 before this work, and takes the same time to make as before. The rest is the price of separate corners.

**Deliberate errors.** I made 24 small breaks and ran the three new test files. Nine passed at first. New tests catch five. Of the others, three do not affect any answer I could find, and the last is `edgeInk`, which only a GPU can check.

## Attacks that failed

- **Exact solutions with boundary.** Harmonic functions on an annulus and a cylinder, and heat on a cylinder and a square, all converge at second order. On a flat square, distance has RMS error 0.023, 0.013 and 0.007 at 16, 32 and 64 cells a side.
- **Long runs of edits.** 1,500 random flips and splits on each of eight surfaces: closed, with boundary, in four pieces, a single triangle, and 10⁶ from the origin. I compared them with a separate list-of-triangles model. Triangles, positions, loops and fans agree. The integral drifts by about 10⁻¹⁵, or 10⁻¹¹ far away. Refused flips change nothing.
- **Ownership.** Calling `finish` twice, editing afterwards, and changing the caller's or returned arrays do no harm. Fields from another mesh are refused.
- **Bad input.** The existing tests cover three triangles on an edge, opposite orientations and surfaces meeting at a point. I also built a Möbius band, and it is refused for opposite orientations.
- **Thin triangles.** Harmonic functions stay right to 10⁻¹¹. Heat and distance often stop and say so.
- **Drawing.** Values that jump, picks after a new mesh, 20 changes of vertex count, disposal, and `edgeInk` at 10⁷ from the origin and on WebGL are all correct.

## Old behavior

I read the five changed test files line by line against `library-next`. No expected number or tolerance changed. Two checks went with their subject: open surfaces are now accepted, and loads no longer exist. The import test gained cases. Nothing in the repository still imports what was deleted. Mentions remain only in dated notes and reports.

## Using it from the guides alone

- **Conductance between two rims of a cut sphere.** 6.2638 against the exact 6.2665. Setting a value on one loop means filling an array by hand.
- **Refine part of a torus, flip to better triangles, keep the heat, color by quality.** 1,094 splits and 225 flips took under a second and lost 4 × 10⁻¹⁴ of the heat. Every length and angle had to be written from `position`, once for `work` and again for the finished mesh. That is the main awkwardness. My first version split edges in a poor order and did not stop, which was my mistake.

## What is weak

- Solver tolerances are relative to the whole mesh. A piece 10⁶ times smaller got heat wrong by 7 × 10⁻⁴, and at 10⁹ the answer was useless, with no warning. The guide now says so. Solving each piece separately would fix it.
- A halfedge number from an older connectivity, or a hit from before `show`, is usually accepted and means something else. The guides warn about both.
- `show` with a new mesh resets a position you set yourself. The guide now suggests a `Group`.
- Calling `show` after `dispose` makes buffers that are never freed.

## Checks

- All 872 kit tests pass in three shards run at once, alongside `npm run check:kit`, which also passes.
- The five demos ran in headless Chrome with WebGPU at 1280 × 800 and 390 × 844, with their controls used. There were no page errors. `sphere-heat` matches `library-next` in every pixel except the digits of the heat drift, which is rounding. `ddg` was identical at desktop size, including four console warnings it already had.
- The browser pages `visual`, `three-visual` and `layout` pass. `lifetime` passes its 20 cycles, then fails on "pending animation frames after renderer disposal". It fails the same way on `library-next`.
- I did not try Safari, Firefox or a real phone.
