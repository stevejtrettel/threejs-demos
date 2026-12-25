# Triangle meshes in the kit

[Guide](../../../../kit/mesh/README.md) · [Drawing guide](../../../../kit/three/mesh-drawing.md) · [The two designs it came from](meshes.md) · [Review](mesh-kit-review.md)

One `TriangleMesh` now serves for solving, editing, saving and drawing. `ClosedSurface` is gone.

```ts
const g = meshMetric(mesh)                              // with or without boundary
const heat = prepare(g, backwardEulerHeat({ dt: 0.025 }))
const u = requireComplete(solve({ initial: sample(mesh, x => 1 + x), steps: 16 }, heat))

const work = meshEdits(connectivity(mesh), { conserve: { temperature: u } })
for (const h of chosen) work.flip(h)
const { mesh: after, fields } = work.finish()           // one new mesh, the same total heat

const drawing = meshDrawing(after, { material, vertex: { temperature: fields.temperature } })
```

## What works and how I know

**No published number changed.** The expected values and numerical tolerances in the tests for `sphere-heat`, its saved file and its replay are untouched, and the errors in `sphere-heat/check.mjs` agree with the old ones to about 12 digits.

| Check | Agreement |
| --- | --- |
| Mass, stiffness and curvature against the older assembly | 10⁻¹² |
| The same on two surfaces with boundary, against `half-edge` | 10⁻¹² |
| Distance errors on the sphere, and harmonic chart errors, as published | Within 1% |
| Every step around four surfaces, against `Topology` | Equal |
| 300 random flips and splits on each | Same triangles, same refusals |
| `meshEdits` against single edits in a row, with splits | 10⁻¹⁴ |
| A cap cut from a sphere, against stereographic projection | Converges, gap 4 × 10⁻⁴ with 3,494 triangles |
| `fieldSheet` against the reference pictures | No pixel outside the page's tolerance |

Eight deliberate breaks each made at least one test fail. The full kit suite passes, 872 tests after the review, and so does `npm run check:kit`. On the first full run two build tests failed, because my edit to that test file had changed one path too many. I corrected it and ran everything again.

In the browser I looked at `sphere-heat`, `sphere-heat-replay`, `saddle-cut`, `ddg`, and [`harmonic-cap`](../../../../demos/harmonic-cap/model.ts), a new demo on a mesh with boundary. The replay looked the same with the old drawing code swapped back in. The review ran the browser pages for lifetime and layout.

**100 flips at 40,962 vertices**, median CPU time while other programs were running. [Run it](../../../../experiments/math/mesh-edits/run.mjs).

| | |
| --- | ---: |
| A new mesh each time (100 × one) | 4,179 ms |
| `meshEdits` | 5.8 ms |
| `meshEdits`, including the first `connectivity(mesh)` | 41 ms |
| Loose arrays | 5.1 ms |
| One flip, carrying heat | 4.7 ms |

## What I chose

- **`kit/mesh`**, as asked. The import check stops `kit/mesh-fields`, `kit/math` and `kit/geometry` from importing it.
- **An object for many edits, not loose arrays.** I wrote the program both ways and the values are identical. With arrays, forgetting to update one field after one flip gives a wrong number and no error. The object carries every field you hand it, for 0.7 ms.
- **One implementation of each edit.** `flip`, `split` and `meshEdits` all copy the connectivity and call the same two functions.
- **Connectivity through methods, not arrays.** Arrays could be overwritten by accident, and an invalid number would read as `undefined`.
- **`g.dirichlet(u, v)` in place of loads.** The separate load type existed to stop you from confusing Ku with u. Now Ku never leaves the metric.
- **Refusing questions without one answer.** Harmonic extension needs a boundary on every piece, and distance needs one connected surface.
- **`fieldSheet` stays, built on `meshDrawing`.** It was unlit on purpose, so that a color means one value. `meshDrawing` takes your material, and `fieldColor` gives it the same scale. `sheet` stays for smooth surfaces, which have exact normals and can move.

I rejected storing the connectivity on the mesh behind the scenes, because the kit leaves sharing to the author.

## What I deleted or moved

- `kit/math/discrete/surface.ts`: `ClosedSurface`, `VertexField`, `VertexLoad`, `FacePoint`, `piecewiseLinear`.
- `kit/math/discrete/assembly.ts` moved to `demos/ddg/assembly.ts`. Only the demos that borrow `ddg` still use it.
- `liveFields` in the replay, which converted between the two kinds of field.
- `experiments/meshes`, both designs. They are at commit `0cb32b6`.

**Tests whose meaning changed**, for the reviewer:

- Error messages now come from `kit/mesh-fields`: "field values" for "vertex", and "another mesh" for "surface".
- The check that an open surface is refused is gone, because it is now accepted.
- The check that a load is not a field is gone with the load type.
- The conserved drift shown in `sphere-heat` is still rounding, but reads −5.6 × 10⁻¹⁷ where it was −1.4 × 10⁻¹⁷. I changed that sentence in the note.

## What is weak

- **`fieldSheet` takes more memory.** At 40,962 vertices it has 3.9 MB of buffers instead of 1.6, because each triangle has its own corners. It takes about as long to make as before.
- **A drawing of a moving mesh is rebuilt every frame.** Fine for a few thousand triangles.
- **Flips check connectivity, not shape.** One can fold the surface or flatten a triangle. The metric then refuses a flat triangle, but not a fold.
- **`meshMetric` and `connectivity` each pair up the triangles**, 36 ms at this size.
- **Distance is the weakest solver.** It converges at a little under first order. I measured no published case with a boundary.
- **`encodeMeshFields` still accepts the old kind of field.** I left `kit/mesh-fields` alone as asked. Only one test uses that path now.
- **Not here:** contraction, eigenfunctions, moving vertices, lengths without positions. The 12 demos still borrow the old code.

A fresh reader solved two problems from the guides alone: 716 flips toward better shaped triangles, and a steady temperature on a cap, with error falling from 0.0032 to 0.00095. The guides did not say how to read a vertex, make a sphere, or lay out the arrays. They do now.
