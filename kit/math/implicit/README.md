# Surfaces given by equations

Import from `kit/math/implicit`. Write the equation as a kit [formula](../functions/README.md), name a point to start from, and get triangles together with a report of what went wrong. Pure TypeScript, with exact first and second derivatives.

```ts
import { triangleMesh } from 'kit/geometry'
import { scalar, space } from 'kit/math/functions'
import { implicitSurface } from 'kit/math/implicit'

const xyz = space('position', 3)
const wave = scalar(xyz, (x, y, z) => z.sub(x.mul(3).sin().mul(y.mul(3).cos()).div(3)))
const ball = scalar(xyz, (x, y, z) => x.square().add(y.square()).add(z.square()).sub(1))

const surface = implicitSurface(wave, { inside: ball }) // wave = 0 where ball < 0
const { x, faces, report } = surface.grow([[0, 0, 0]], { spacing: 0.1 }).mesh()

report.clean // true
report.euler // 1, a disk
report.rims.length // 1, its edge on the sphere
const mesh = triangleMesh({ x, faces })
```

`triangleMesh` keeps the triangles for drawing, fields and cuts. `x` lists vertex coordinates in order and `faces` lists vertex indices, three per triangle. Triangles wind counterclockwise seen from the side where the formula is positive. Vertices satisfy the equation to rounding error.

## Read the report

A triangle mesh can look finished and still have a gap. Look at `report` before using it. A complete closed surface has `clean` true, no `rims`, and nothing [missed](#find-every-piece) by a scan.

| Field                                       | Meaning                                                                                                                                                                                                        |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `clean`                                     | Growth finished with no unresolved stop, and the triangles form a surface whose only boundary is the edge of the region.                                                                                       |
| `components`, `euler`                       | Counted from the triangles. For one component with b boundary loops the genus is (2 − b − euler)/2. With several components `euler` is their total. Pieces that touch only at a double point count separately. |
| `rims`                                      | Boundary loops on the edge of the region, as lists of vertices with the surface on the left.                                                                                                                   |
| `holes`                                     | Every other boundary loop. `loop` lists its vertices, `reasons` says why growth stopped there and `singular` gives the double point inside it, if one was found.                                               |
| `badEdges`, `pinched`, `reversed`, `unused` | Edges with too many triangles, vertices where two fans meet, faces whose corners disagree about which side is up, and vertices in no triangle.                                                                 |
| `error`                                     | Largest estimated distance from a flat triangle to the surface, sampled at edge midpoints and centres.                                                                                                         |
| `limited`                                   | Growth reached `limit` charts, as it always does on an unbounded surface without a region.                                                                                                                     |

**A clean report is evidence, not proof.** It describes only what the seeds could reach, does not check whether separate parts of the mesh cross, and samples the error at a few points. A handle, bump or opening in the region much smaller than the spacing can be passed over. Repeat with a smaller spacing and compare.

## Find every piece

Growth follows the surface and cannot jump to another piece. `scan` looks for the surface without following it, by finding sign changes along the lines of a grid. Use the result as seeds, or to check a mesh grown some other way.

```ts
const points = surface.scan(
  [
    [-1, 1],
    [-1, 1],
    [-1, 1],
  ],
  20,
) // 20 cells on each side
surface.grow(points, { spacing: 0.1 })
surface.grow([[0, 0, 0]], { spacing: 0.1 }).missed(points) // [] when all are covered
```

`missed` returns the points farther than 1.2 local spacings from every chart, or on a different sheet. A singular point always counts as missed.

A scan can miss a piece that fits between grid lines. Where the formula touches zero without changing sign, it finds only points that happen to be on the grid. It can also return a singular point. `grow` lists a seed it cannot use in `atlas.stops`, so `clean` is then false, and throws only if no seed works. An isolated solution, such as the origin in x⁴ + y⁴ + z⁴ = x² + y² + z², always ends up there.

## Choose the spacing

| Option    | Meaning                                                                                                                                                                     |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `spacing` | Largest distance between neighbouring vertices, roughly.                                                                                                                    |
| `turn`    | How far the normal may turn between neighbours, in radians. Default 0.5, at most 0.8. Vertices crowd together where the surface bends, so `turn` alone sets the size there. |
| `finest`  | Smallest spacing allowed. Default `spacing / 10`.                                                                                                                           |
| `limit`   | Most charts to place. Default 100 000.                                                                                                                                      |

Halving `spacing` and `turn` together divides `error` by about four.

## Singular points

At a double point the surface has no tangent plane and its curvature is infinite. Growth stops when `turn` would need a spacing below `finest`, so the mesh ends in a small hole on each side.

```ts
const cone = scalar(xyz, (x, y, z) => x.square().add(y.square()).sub(z.square()))
const { report } = implicitSurface(cone, { inside: ball })
  .grow(
    [
      [0.5, 0, 0.5],
      [0.5, 0, -0.5],
    ],
    { spacing: 0.1 },
  ) // one seed on each side
  .mesh()
report.clean // false
report.holes.length // 2
report.holes[0].singular // [0, 0, 0] to about ten digits
```

A smaller `finest` makes the holes smaller. Around a very flat cone the finest triangles can close over the apex. `clean` is still false, and `atlas.stops` gives the place. The point is located by solving ∇F = 0 inside the hole, which works for isolated nondegenerate double points of a single equation. For anything worse, such as the double line of x² = y²z, `singular` is undefined, the mesh is ragged along the line, and `reasons` includes `turned`.

| Reason    | Growth stopped because                                                          |
| --------- | ------------------------------------------------------------------------------- |
| `sharp`   | the surface bends too fast for `finest`, as near a double point                 |
| `turned`  | the tangent plane jumped, as on crossing to another sheet                       |
| `crowded` | another sheet is closer than the spacing. Use a smaller one                     |
| `lost`    | Newton's method found nothing nearby, or the formula has no value there         |
| `rim`     | the edge of the region could not be followed, usually because it crosses itself |

A hole with no reasons means charts were placed all around but did not join. Use a smaller `turn`. A strip of the region narrower than the spacing gives many `unused` charts and no reason. Use a smaller `spacing`.

## Other operations

- `surface.project(p)` moves a nearby point onto the surface by shortest Newton steps. This is not the closest point. The last step is below 10⁻¹⁰, so rescale a surface that is itself tiny.
- `surface.curvature(p)` returns `gauss`, `mean` (the length of the mean curvature vector) and `largest` (the largest normal curvature in absolute value), after projecting p.
- `atlas.charts[i]` is the vertex i with its `point`, `spacing` and tangent `frame`. The unit normal is e × f.
- `atlas.stops` lists every place growth gave up, each with a `reason` and a `point`.

**More unknowns.** A formula with n inputs and n − 2 outputs also defines a surface. `x` then holds n numbers per vertex and all distances are measured in n dimensions. Map the vertices to space before calling `triangleMesh`. Scanning needs a single equation.

## How it works

1. Each chart is a surface point with a tangent frame. Step in twelve directions along the tangent plane and correct by Newton's method, holding the two tangent coordinates fixed. Keep the point if no chart is too close.
2. Curvature from exact second derivatives sets the spacing. It cannot foresee a sharp bend just ahead, so a chart whose step fails, or lands where a much smaller spacing is needed, becomes smaller itself and tries again.
3. When growth crosses the edge of the region, trace the edge once around, place charts evenly along it, and grow again starting from the edge.
4. Three charts span a triangle when a ball centred on the surface touches them and contains no other chart. This is the restricted Delaunay rule.

The region function needs a nonzero gradient along its edge, and the edge must be smooth. A box is not a valid region. Keep the surface near the origin: a unit sphere a million units away leaves too few digits, and growth stops everywhere as `lost`. The [tests](../../../test/kit/implicit.test.mjs) compare with exact areas, genus from Morse theory and Gauss–Bonnet. See the [Clebsch cubic](../../../demos/implicit-clebsch/model.ts) and the [Barth sextic](../../../demos/barth-sextic/model.ts).
