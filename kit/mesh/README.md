# Solve on a triangle mesh and change it

Import from `kit/mesh`. The surface is a `TriangleMesh` from `kit/mesh-fields`, the same one you cut, save and draw. It may have a boundary. Pure TypeScript, with no drawing.

Let heat spread on a torus, then flip an edge without losing any of it:

```ts
import { chart, surface } from 'kit/math'
import { triangulate } from 'kit/geometry'
import { backwardEulerHeat, connectivity, flip, meshMetric, sample } from 'kit/mesh'
import { prepare, requireComplete, solve } from 'kit/math/problems'

const turn = chart([0, 2 * Math.PI], [0, 2 * Math.PI])
const torus = surface(turn, (u, v) => {
  const r = 1 + 0.4 * Math.cos(v)
  return [r * Math.cos(u), r * Math.sin(u), 0.4 * Math.sin(v)]
})
const { mesh } = triangulate(torus, { samples: [48, 24], periodic: 'both' })

const g = meshMetric(mesh)
const heat = prepare(g, backwardEulerHeat({ dt: 0.01 }))
const initial = sample(mesh, (x, y, z) => 1 + x)
const u = requireComplete(solve({ initial, steps: 20 }, heat))
g.integral(u) - g.integral(initial) // 0, up to rounding

const edit = flip(connectivity(mesh), 0)
const v = edit.conserve(u)
meshMetric(edit.after).integral(v) - g.integral(u) // 0, up to rounding
```

A mesh never changes. An edit makes a new one and leaves the old one and its fields as they were. A field belongs to one mesh, and using it on another throws.

## Make a mesh

| From                          | Use                                                                                                                                                                                                                                     |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A function of two variables   | `triangulate(surface, { samples, periodic })` from `kit/geometry`, where `samples` counts points along u and v. `periodic` joins the ends of `'u'`, `'v'` or `'both'`. In a direction that is not joined, n points make n − 1 intervals |
| Part of another mesh          | `cut(mesh, f).mesh` from `kit/geometry`, which keeps f ≤ 0 for a function f(x, y, z). `(x, y, z) => 0.2 - z` keeps z ≥ 0.2, and `insideBall(radius, center)` is ready made. New vertices lie on the old edges                                 |
| An equation, such as a sphere | [`implicitSurface`](../math/implicit/README.md)                                                                                                                                                                                         |
| Your own arrays               | `triangleMesh({ x, faces })` from `kit/mesh-fields`. `x` is a `Float64Array` of coordinates x₀, y₀, z₀, x₁, … and `faces` a `Uint32Array` of three vertex numbers per triangle, counterclockwise from outside                           |
| A saved file                  | `readMeshFields(bytes)` from `kit/mesh-fields`                                                                                                                                                                                          |

`mesh.geometry()` returns copies of those two arrays, and `mesh.vertices` and `mesh.triangles` count them. Do not use longitude and latitude for a sphere: `triangulate` would flatten the triangles at the poles, and `meshMetric` refuses them. A sphere from its equation:

```ts
import { scalar, space } from 'kit/math/functions'
import { implicitSurface } from 'kit/math/implicit'
import { triangleMesh } from 'kit/mesh-fields'

const xyz = space('position', 3)
const equation = scalar(xyz, (x, y, z) => x.square().add(y.square()).add(z.square()).sub(1))
const { x, faces } = implicitSurface(equation)
  .grow([[0, 0, 1]], { spacing: 0.15 })
  .mesh()
const sphere = triangleMesh({ x, faces })
```

## Measure and solve

`meshMetric(mesh)` does the geometry once. Every field and solver on the mesh can share it.

|                                                     |                                                                     |
| --------------------------------------------------- | ------------------------------------------------------------------- |
| `g.area`, `g.integral(u)`                           | Area, and ∫ u                                                       |
| `g.inner(u, v)`                                     | ∫ uv, with a third of each triangle's area at each of its corners   |
| `g.dirichlet(u, v)`                                 | ∫ ∇u · ∇v, exact for functions linear on each triangle              |
| `sample(mesh, f)`                                   | The field with value f(x, y, z) at each vertex                      |
| `mesh.field(values)`, `u.at(i)`, `u.coefficients()` | Make a field from an array, read one vertex, or copy all the values |

The solvers return a run. `requireComplete(run)` gives the field, or throws and says why. `run.report` holds iteration counts and the residual.

- **`backwardEulerHeat({ dt })`** solves ∂u/∂t = Δu. Prepare it once and solve for as many initial fields as you like. No heat crosses a boundary, so ∫ u is constant.
- **`harmonicExtension(g, u)`** keeps u on the boundary and makes it harmonic inside. The values of u inside do not matter. Every piece of the surface needs a boundary. With `{ weights }`, one positive number per edge, each value inside is a weighted average of its neighbors. Equal weights see only the connectivity.
- **`distance(g, vertex)`** is the distance along the surface from a vertex, by the heat method. It is approximate, even on a flat mesh. On the unit sphere the RMS error is 0.022 with 642 vertices and 0.012 with 2,562.
- **`eigenfunctions(g, { count })`** finds the lowest positive eigenvalues of −Δ and their functions. More [below](#eigenfunctions).
- **`meanCurvatureStep(g, dt)`** gives the mesh after flowing by mean curvature for a time dt. Call `meshMetric` on it and repeat. It needs a surface without boundary, never improves the triangles, and throws when one gets too thin. A sphere of radius r is gone at time r²/4. The run fails if dt is so large that edges turn around, but a step somewhat past the end can still give a surface, so take many small steps and compare with half the dt.
- **`harmonicForm(g, z)`** finds the harmonic form with the same periods. More [below](#harmonic-forms).
- **`curvature(g)`** gives fields `gaussian` and `mean` on a surface without boundary. `mean` is the size of the mean curvature, without a sign.

```ts
import { harmonicExtension } from 'kit/mesh'
import { cut, insideBall } from 'kit/geometry'

const { mesh: piece } = cut(mesh, insideBall(0.7, [1, 0, 0])) // the torus inside a ball
const k = meshMetric(piece)
const x = requireComplete(
  harmonicExtension(
    k,
    sample(piece, x => x),
  ),
)
k.dirichlet(x, x) // the least energy with this rim
```

## Eigenfunctions

```ts
import { eigenfunctions } from 'kit/mesh'

const run = eigenfunctions(g, { count: 6 })
for (const { eigenvalue, field } of requireComplete(run)) {
  g.dirichlet(field, field) // the eigenvalue again
}
```

- The functions are orthonormal for `g.inner`, lowest first. The constants have eigenvalue 0 and are left out, one for each piece of the surface.
- **At a boundary** functions are free by default (Neumann). With `boundary: 'zero'` they vanish there (Dirichlet), like a drum.
- **Repeated eigenvalues are ordinary on symmetric surfaces.** The functions you get are some orthonormal basis of the space, picked by the mesh. Compare whole spaces, not single functions. A mesh with less symmetry than the surface splits a repeated eigenvalue slightly: on a sphere with 642 vertices the seven copies of 12 come out between 11.827 and 11.834.
- **Do not stop in the middle of one.** `run.report.next` is roughly the eigenvalue after the last. If they are as close as the copies you already have, raise `count`.
- A small residual shows that each pair is right. It cannot prove that no lower one was missed.

The error in an eigenvalue falls by four when the edges are halved, and grows with the eigenvalue. Fifteen functions take 0.3 s with 642 vertices and about 5 s with 10,242, so use a worker for a fine mesh. If the solver does not finish, `run.kind` is `'failed'`.

## Harmonic forms

A form gives each edge e a number, its integral along halfedge 2e. Halfedge 2e+1 gets the opposite number. Take a form that is closed, so that the numbers around every triangle add to zero, and `harmonicForm` finds the harmonic one with the same integral around every loop. For example, the turns of an angle around the axis of the torus. Count in turns, not radians, so that the sum around a loop is a whole number:

```ts
import { edgeWeights, harmonicForm } from 'kit/mesh'

const E = connectivity(mesh)
const xyz = mesh.geometry().x
const angle = (v: number) => Math.atan2(xyz[3 * v + 1], xyz[3 * v]) / (2 * Math.PI)
const turns = Float64Array.from({ length: E.edges }, (_, e) => {
  const d = angle(E.head(2 * e)) - angle(E.tail(2 * e))
  return d - Math.round(d)
})
const { form, potential } = requireComplete(harmonicForm(g, turns))
const energy = edgeWeights(g).reduce((sum, w, e) => sum + w * form[e] ** 2, 0)
```

`potential` is the function whose differences were added. `edgeWeights(g)` gives half the sum of the two cotangents across from each edge. The energy of a form is Σ w z², and the energy of a function u is the same with z its differences.

## Walk around

`connectivity(mesh)` pairs up the triangles. A **halfedge** is an edge with a direction, given by a number. Halfedges 2e and 2e+1 are the two directions of edge e, and the triangle of a halfedge is on its left.

|                                                   |                                                                                              |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `C.tail(h)`, `C.head(h)`, `C.twin(h)`             | Its two ends, and the same edge backwards                                                    |
| `C.next(h)`, `C.previous(h)`                      | Around the triangle, or along the boundary                                                   |
| `C.face(h)`, `C.opposite(h)`                      | The triangle on its left and the vertex across it. Both are `undefined` outside the boundary |
| `C.fan(v)`                                        | A list of the halfedges leaving a vertex                                                     |
| `C.find(a, b)`                                    | The halfedge from a to b, or `undefined`                                                     |
| `C.side(face, corner)`                            | The halfedge from corner 0, 1 or 2 of a triangle to the next                                 |
| `C.onBoundary(v)`, `C.loops()`                    | Boundary vertices, and each boundary loop as a list of vertices                              |
| `C.vertices`, `C.edges`, `C.triangles`, `C.euler` | Counts. `euler` is V − E + F                                                                 |

For example, the largest number of neighbors of any vertex:

```ts
const C = connectivity(mesh)
let most = 0
for (let v = 0; v < C.vertices; v++) most = Math.max(most, C.fan(v).length)
```

`connectivity` and `meshMetric` throw if the triangles do not form an oriented surface: three triangles on an edge, neighbors that disagree about which side is up, or two sheets that touch only at a vertex.

## Change one edge

`flip(C, h)` replaces an edge by the other diagonal of its two triangles. `split(C, h)` puts a new vertex at its midpoint. Each returns `before`, `after` and ways to carry things across.

- `edit.interpolate(u)` keeps the value at every vertex. After a split this keeps every integral too, because the surface has not moved.
- `edit.conserve(u)` keeps ∫ u, after a flip. It adds one number at the four corners, which is the smallest change that works. The two differ because flipping the edge of a fold changes the area.
- `edit.carry(p)` takes a point to the new mesh after a flip, or gives `undefined` if its triangle is gone.
- `edit.removed` and `edit.added` are the ends of the old and new edge. A split gives `edit.vertex`.

A flip throws on the boundary and where the new diagonal is already an edge. Carrying ∫ u also throws if the flip leaves no area around the four corners. Ask `C.flippable(h)` first. It checks connectivity only. **A flip can still fold a surface or flatten a triangle**, and `meshMetric` then refuses a flat one.

## Change many edges

Making a new mesh for every edit is slow. `meshEdits` takes a private copy, edits that, and makes one new mesh at the end. Name each field and say how to carry it.

```ts
import { meshEdits } from 'kit/mesh'

const height = sample(mesh, (x, y, z) => z)
const work = meshEdits(connectivity(mesh), { conserve: { heat: u }, interpolate: { height } })
for (let h = 0; h < 200; h += 2) {
  if (work.connectivity.flippable(h)) work.flip(h)
}
const { mesh: after, fields } = work.finish()
fields.heat // on the new mesh, with the same integral
fields.height
```

`work.connectivity` always shows the surface as it is now, so you can keep hold of it. `work.position(v)` gives the coordinates of a vertex. `work.split(h)` returns the new vertex, and `work.move(v, [x, y, z])` moves one.

`work.contract(h)` shrinks an edge to a point. Its tail disappears and its head stays where it is. **This renumbers things**: the last vertex moves into the empty number, and edges and triangles likewise. It returns `vertex`, the number of the head now, and `moved`, which is `{ from, to }` or `undefined` if no vertex had to move. Fields given to `meshEdits` follow by themselves. A conserved field keeps ∫ u by one number added at the head and its neighbors, and after `move` likewise. Keep a list of your own in step like this:

```ts
const mine = Array.from({ length: mesh.vertices }, (_, v) => v) // one entry per vertex
const now = work.connectivity
if (now.contractible(1)) {
  const { moved } = work.contract(1)
  if (moved) mine[moved.to] = mine[moved.from]!
  mine.pop()
}
```

`contractible(h)` says whether an edge can shrink without pinching the surface or pulling its boundary inside. The direction matters: from the boundary inward it is `false`, and the twin may still be fine. Like `flippable`, it checks connectivity only, so a contraction can still fold the surface. Compare the normals of the triangles around the tail before and after if that matters. A flipped edge keeps its number. Split edges add new numbers at the end.

Halfedge numbers belong to one connectivity. Those of `C` are also right in `work` until its first edit. After `finish`, call `connectivity(after)` and start again.

For better shaped triangles, flip every edge whose two opposite angles add to more than π, and repeat until there are none. Work out the angles from `work.position`.

At 40,962 vertices, 100 flips took 6 ms this way and about 4 s one mesh at a time.

## Draw it

[`meshDrawing`](../three/mesh-drawing.md) draws a mesh and its fields with your own material.

## Limits

- Heat, distance and harmonic functions use linear elements. Halving the edges divides the error by three to four for smooth heat and harmonic functions, and by a little under two for distance.
- Triangles thinner than about 10⁻¹³ of their length are refused. A cut that passes extremely close to a vertex can make one. Move the cut a little.
- Heat and harmonic functions are solved to a tolerance relative to the whole mesh. If one piece is a million times smaller than the rest, or its values are, its answer can be wrong with no warning. Solve such pieces separately.
- Two surfaces that cross each other are not noticed.
- Not here: lengths given without positions. [`demos/intrinsic-mesh`](../../demos/intrinsic-mesh/model.ts) has them.

Examples: [heat on a sphere](../../demos/sphere-heat/model.ts) and [one flip in it](../../demos/sphere-heat/edit.ts) · [flattening a cap](../../demos/harmonic-cap/model.ts), a surface with boundary. Checks: `node --test test/kit/mesh.test.mjs test/kit/mesh-edits.test.mjs test/kit/mesh-eigenfunctions.test.mjs`.
