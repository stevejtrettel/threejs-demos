# Two designs for triangle meshes

An experiment, not part of the kit. [The report](../../docs/library/library-work/reports/meshes.md) compares the designs and recommends one.

```ts
import { triangleMesh } from 'kit/mesh-fields'
import { requireComplete } from 'kit/math/problems'
import { sphere } from './common/shapes.ts'
import { distance, meshMetric } from './a/index.ts'

const mesh = triangleMesh(sphere(4))            // 2,562 vertices
const g = meshMetric(mesh)
const d = requireComplete(distance(g, 0))       // from vertex 0
g.integral(d) / g.area                          // the average distance, near π/2
```

A mesh starts as `{ x, faces }`. `x` holds the coordinates of vertex i at 3i, 3i+1 and 3i+2, in a `Float64Array`. `faces` holds three vertex numbers per triangle, counterclockwise from outside, in a `Uint32Array`. [Shapes](common/shapes.ts) has `sphere(level)`, `torus(n)` and `hemisphere(rings)`.

A solver returns `{ kind: 'complete', solution, report }` or `{ kind: 'failed', reason, report }`. `requireComplete` returns the solution or throws.

## Design A: one mesh that never changes

`TriangleMesh` and `MeshField` from the kit are used for solving, drawing and saving. An edit returns a new mesh, `after`, and the means to carry fields to it. Make a new `meshMetric(after)` to integrate or solve there.

Import these from `a/index.ts`, except `triangleMesh`, which is in `kit/mesh-fields`.

| Call | Result |
| --- | --- |
| `triangleMesh({ x, faces })` | A mesh. `mesh.field(values)` makes a field from one number per vertex |
| `sample(mesh, (x, y, z) => …)` | A field |
| `meshMetric(mesh)` | `g`, with `g.area`, `g.integral(u)`, `g.inner(u, v)` for ∫uv and `g.dirichlet(u, v)` for ∫∇u·∇v |
| `distance(g, vertex)` | A run whose solution is a field |
| `harmonicExtension(g, u)` | The harmonic function equal to u on the boundary. Values of u inside are ignored |
| `prepare(g, backwardEulerHeat({ dt }))` | A method for `solve({ initial, steps }, method)`, both from `kit/math/problems` |
| `curvature(g)` | `{ gaussian, mean }`, on closed surfaces |
| `connectivity(mesh)` | [Halfedges](common/halfedges.ts) of the mesh, for walking around it |
| `flip(H, h)` | `{ after, interpolate(u), conserve(u), carry(point) }` |
| `split(H, h)` | `{ after, vertex, interpolate(u) }` |

Read a field with `u.at(vertex)`, `u.evaluate(point)` or `u.coefficients()`. A field works only with its own mesh.

## Design B: arrays you edit in place

You keep the arrays and the connectivity. To solve on them, make a surface with `closedSurface({ x, faces })` from `kit/math/discrete`. It must have no boundary. `S.field(u)` turns an array into a field, and `S.integral(S.field(u))` integrates it.

Import these from `b/index.ts`.

| Call | Result |
| --- | --- |
| `halfedges(x.length / 3, faces)` | `H`, which `flip` and `split` change in place |
| `flip(H, h)`, `split(H, h)` | A change record, good until the next edit |
| `conserve(change, x, u)` | Adjusts the array u after a flip, so its integral is unchanged |
| `appendMidpoint(change, values, stride)` | A longer array after a split. Use stride 3 for positions |
| `triangles(H)` | The current `faces` |
| `cotangentWeights(H, edgeLengths(H, x))` | `{ weights, mass }`, for any surface |
| `laplacian(H, weights)` | `K`, with `K.stiffness(u, out)` |
| `extendHarmonically(K, v => onBoundary(H, v), values)` | A run whose solution is an array. The function says which vertices are fixed. `values` has one entry per vertex, and only the fixed ones are used |

## Walking around a mesh

Halfedges 2e and 2e+1 are the two directions of edge e. `H.first[f]` is a halfedge of triangle f, `H.next[h]` the next side, `H.tail[h]` and `head(H, h)` the ends, and `twin(h)` the other direction. `fan(H, v)` lists the halfedges leaving v. `find(H, a, b)` returns the one from a to b, or undefined. Each entry of `H.loops` is a halfedge on a different boundary loop, and `for (const h of cycle(H, start))` follows it. Import these functions from `common/halfedges.ts` in either design.

`flip` throws on a boundary edge, and when the new diagonal is already an edge. It does not check whether the surface folds over. `split` accepts any edge.

## Drawing

Both designs have `meshDrawing(mesh, options)` in `drawing.ts`. It returns a Three.js mesh to add to your scene. The material is yours. Read a value in it with `attribute('temperature', 'float')` from TSL. After a raycast, `readHit(hit)` gives the triangle and the weights of its corners. Call `dispose()` when done.

| | A | B |
| --- | --- | --- |
| Values | `fields: { temperature: u }` | `vertex: { … }` or `corner: { … }`, which may jump across edges |
| Edges | `edges: 'black'` | Mix `edgeInk(width)` into your color |
| New values | `show(mesh, fields)` | `recolor(values)` |
| New surface | `show(mesh, fields)` | `show(mesh, values)` |

## Run it

From the repository root, `npx vite --port 5212`, then open `/experiments/meshes/`. Tests are `node --test experiments/meshes/test/*.test.mjs`. Types are `npx tsc -p experiments/meshes`. Measurements are `node --expose-gc experiments/meshes/bench/run.mjs`.
