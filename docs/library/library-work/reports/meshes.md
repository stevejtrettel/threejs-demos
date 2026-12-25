# Triangle meshes: two designs

[Try both](../../../../experiments/meshes/README.md) · [Handoff](../meshes.md)

The same program in each. Imports are left out. Both run and are tested ([A](../../../../experiments/meshes/a/example.ts), [B](../../../../experiments/meshes/b/example.ts)).

<table>
<tr><th>A. One mesh that never changes</th><th>B. Arrays you edit in place</th></tr>
<tr><td>

```ts
// Let heat spread on a sphere.
const mesh = triangleMesh(sphere(3))
const g = meshMetric(mesh)
const heat = prepare(g, backwardEulerHeat({ dt: 0.025 }))
const u = requireComplete(solve({ initial: sample(mesh, x => 1 + x), steps: 16 }, heat))

// Flip an edge and carry the heat across.
const edit = flip(connectivity(mesh), 0)
const v = edit.conserve(u)

// The total has not changed.
const before = g.integral(u)
const after = meshMetric(edit.after).integral(v)

// Draw it with your own material.
const material = new MeshPhysicalNodeMaterial({ roughness: 0.4 })
material.colorNode = scale('temperature', [0, 2], heatStops)
const surface = meshDrawing(edit.after, { material, fields: { temperature: v }, edges: 'black' })
```

</td><td>

```ts
// Let heat spread on a sphere.
const { x, faces } = sphere(3)
const S = closedSurface({ x, faces })
const heat = prepare(S, backwardEulerHeat({ dt: 0.025 }))
const u = requireComplete(solve({ initial: S.sample(x => 1 + x), steps: 16 }, heat))

// Flip an edge and carry the heat across.
const H = halfedges(S.vertices, faces)
const values = u.coefficients()
conserve(flip(H, 0), x, values)

// The total has not changed.
const mesh = { x, faces: triangles(H) }
const T = closedSurface(mesh)
const before = S.integral(u)
const after = T.integral(T.field(values))

// Draw it with your own material.
const material = new MeshPhysicalNodeMaterial({ roughness: 0.4 })
material.colorNode = mix(scale('temperature', [0, 2], heatStops), color('black'), edgeInk())
const surface = meshDrawing(mesh, { material, vertex: { temperature: values } })
```

</td></tr>
</table>

**A** uses the kit's `TriangleMesh` and `MeshField` for solving, drawing and saving. An edit returns a new mesh and carries fields to it.

**B** keeps the kit's two types as they are, `ClosedSurface` for solving and `TriangleMesh` for saving. The author owns the arrays and the connectivity, and makes a new surface to solve on after an edit.

Neither adds a mesh type. Both share one [halfedge structure](../../../../experiments/meshes/common/halfedges.ts), which holds connectivity and no positions.

## Recommendation

**Take A's mesh and metric, B's edits in place, and B's drawing.** You would work with one kind of mesh. When you need many edits, take its arrays, edit them in place, and make one new mesh at the end. The pieces already fit together this way, and [a test](../../../../experiments/meshes/test/edits.test.mjs) covers it.

- **A's mesh**, because B cannot run the kit's heat solver on a surface with boundary. `closedSurface` refuses one. In A, a cut piece or a saved file can be solved on directly. Fields also know their mesh, so using one on the wrong mesh is an error.
- **B's edits**, because A rebuilds everything each time. At 40,962 vertices, 100 flips take about 6 s in A and under 1 ms in B. In the mixture they take 64 ms, nearly all of it building the connectivity and the new mesh once.
- **B's drawing**, because five of the twelve demos draw values that jump across edges. It would need to accept fields as well as arrays.

## What each makes easy and awkward

| | A | B |
| --- | --- | --- |
| Surface with boundary | Same code as a closed one | Weights and harmonic functions only. No heat or distance |
| Using an old field after an edit | Refused | Nothing notices, unless the array has the wrong length |
| Keeping the state before an edit | Automatic | Copy the arrays first |
| Thousands of edits | Too slow | Fast |
| Uniform or intrinsic weights | No place for them | Natural, since weights are an array |
| Values that jump across edges | Cut the mesh open first | Supported |
| Edge lines | Work with any material. Do not follow a displaced surface | Follow displacement. You mix them into the material |
| Reading a pick | `u.evaluate(p)` | Weigh the three corners yourself, or make a mesh |

## The twelve demos

| Demos | What they need | A | B |
| --- | --- | --- | --- |
| `sphere-heat`, `geometric-flows` | Closed surfaces | Fits | Fits |
| `harmonic-map`, `surface-charts`, `half-edge` | Boundary | Fits, except uniform weights and live edits | Fits |
| `torus-lattice`, `genus-two`, `chart-atlas` | Values that jump across edges. `chart-atlas` also solves on patches with boundary | Needs B's drawing | Fits |
| `differentials`, `surface-paths` | Walking the connectivity | Fits | Fits |
| `adaptive-mesh` | Thousands of edits, with contraction | Needs B's edits | Fits once contraction is moved over |
| `intrinsic-mesh` | Lengths without positions, two sets of edges | Keeps its own model | Keeps its own model, uses the drawing |

`harmonic-map` also colors whole triangles, which needs B's drawing. I read these demos but rebuilt none of them. The three new demos are smaller versions.

## What works and how I know

Both designs reproduce the published numbers:

| Check | Agreement |
| --- | --- |
| Stiffness and mass, against the kit's assembly and the `half-edge` study | 10⁻¹² relative |
| Heat errors at 42 to 2,562 vertices | Within 0.3% of the published table |
| Distance errors at 42 to 10,242 vertices | Within 1% |
| Harmonic chart errors at 8, 16 and 32 rings | Within 1% |
| Curvature of the unit sphere, exactly 1 | Mean within 10⁻⁵, Gaussian within 0.0015 |
| Heat lost in one flip, 1.13 × 10⁻⁴ if values are kept | Same, and below 10⁻¹⁵ when conserved |
| 300 random flips and splits on four surfaces | Same triangles as `Topology` |

The experiment has 21 tests. Reversing the sign of the conserving correction makes two of them fail. All 490 kit tests and `npm run check:kit` pass, and no existing file changed. I looked at all six demos in the browser. A and B gave the same readings at the same clicks.

Measured on a sphere with 40,962 vertices and 81,920 triangles:

| | A | B |
| --- | ---: | ---: |
| Make the mesh | 6 ms | 0.3 ms |
| Metric on a closed surface | 116 ms | 176 ms |
| Metric on any surface | 109 ms | 97 ms |
| One heat step | 158 ms | 151 ms |
| Distance from a vertex | 0.78 s | 0.76 s |
| One flip, carrying heat, with connectivity in hand | 7.8 ms | 0.04 ms |
| Make the drawing | 41 ms | 37 ms |
| New colors | 0.7 ms | 6.7 ms |
| Memory for the mesh | 2.0 MB | 2.0 MB |
| Memory for the metric | 8.7 MB | 12.1 MB, plus 4.4 MB for connectivity |
| Buffers for the drawing | 3.1 MB | 6.9 MB |

These are median CPU times, except distance in B, which is one run. Other work was using the machine heavily, so trust the comparisons more than the absolute times. I did not measure frame rates.

## Why the old code is the way it is

- **Two mesh types.** The [last checkpoint](../../review/after-seven.md) keeps `ClosedSurface` and `TriangleMesh` apart so that a saved field can be read without the solver, and so that a field can live on an open cut. A keeps both properties. The solver imports the mesh, never the reverse.
- **Paired halfedges.** Packed integer arrays with an outside loop on each boundary need no missing twins. I kept the numbering exactly.
- **The extra solve in distance.** Heat far from the source is tiny, but its direction matters. The demo changed its solver to resolve it. I repeat the kit's own solver on what remains, which gives the same answer without a second solver.
- **Color apart from light.** The heat demo has a Lighting switch that puts one color scale into a lit or a flat material. This works in both designs, so the drawing does not need to choose.

A fresh reader given only the README solved three new problems, one in A and two in B. Their questions led to several fixes in it.

## Left out

Contraction, harmonics, seams in corner data, length fitting and mean curvature flow. Harmonics needs the block eigensolver from `demos/spectrum`, which should come over first. The shared [stage](../../../../experiments/meshes/common/stage.ts) covers the renderer, camera and resizing in about 50 lines. It is enough for these demos and is not proposed as a design.

## Changes wanted in existing kit files

- `kit/math/discrete/kernels.ts`: export `iteration`. Every mesh solver here needs it, and I reach past the public entry to get it.
- `kit/math/discrete/assembly.ts`: allow boundary. A's [assembly](../../../../experiments/meshes/a/assembly.ts) already does, and was faster here.
- `kit/three/mesh.ts`: `drawing` disposes only its first geometry, so a drawing that replaces its geometry cannot use it.
- `scripts/check-kit-imports.mjs`: `kit/math` may not import `kit/mesh-fields`. A's metric needs a folder outside `kit/math`, or one new allowed import.

## For Steve to decide

1. **Should solving and drawing share one mesh?** This is the real choice. Yes means `meshMetric` eventually replaces `ClosedSurface`, and `sphere-heat` changes with it.
2. **Should the kit offer `g.dirichlet(u, v)`, or keep `S.stiffness(u).pair(v)`?** The first is shorter. The second stops you from confusing a field with a load.
