# Spheres, flat space and hyperbolic space

The spaces of constant curvature in two and three dimensions, with their mirrors, their motions, the usual pictures of them, and the tilings made by reflections. Runs in Node and in the browser.

```ts
import { circle } from 'kit/math'
import { curve, region } from 'kit/figure'
import { poincare, reflectionPolygon } from 'kit/math/spaces'

const triangle = reflectionPolygon([2, 3, 7]) // angles π/2, π/3 and π/7
const { space } = triangle // the hyperbolic plane, because the angles add up to less than π
const disk = poincare(space)

const tiles = triangle.elements({ within: 4 })
const dark = tiles.filter(({ word }) => word.length % 2 === 1) // the mirror images
const outline = triangle.outline()

chart.draw('tiling', [], () => [
  region(dark.map(({ motion }) => outline.map(p => disk.to(space.act(motion, p))))),
  curve(circle([0, 0], 1)),
])
```

[Three mirrors](../../../demos/reflection-tilings/main.ts) is a whole demo of this, and [Honeycombs](../../../demos/honeycombs/main.ts) one in space.

## A space

`hyperbolic(n)`, `euclidean(n)` and `spherical(n)` have curvature -1, 0 and 1, for n = 2 or 3. `spaceForm(n, k)` has any curvature k, and nothing jumps as k passes through 0, so k can be a slider.

**A point is a list (p₀, x) with p₀² + k|x|² = 1.** The extra number comes first. That is the unit sphere, the plane p₀ = 1, or one sheet of a hyperboloid. The points of `spherical(3)` are the unit quaternions of [`SU2`](../lie/README.md). You rarely write such a list: `X.point([x, y])` is the point reached from the origin along a vector, and a [picture](#pictures) turns a place on the screen into a point.

| Write                                  | For                                                               |
| -------------------------------------- | ----------------------------------------------------------------- |
| `X.distance(p, q)`                     | The distance                                                      |
| `X.segment(p, q)`                      | The shortest way, a curve at unit speed                           |
| `X.geodesic(p, v, to)`                 | The geodesic with velocity v, for times from 0 to `to`            |
| `X.exp(p, v, t)`, `X.log(p, q)`        | Where velocity v leads, and the velocity that leads from p to q   |
| `X.direction(p, q)`                    | The unit tangent vector at p toward q                             |
| `X.inner(v, w)`, `X.frame(p)`          | The inner product of tangent vectors, and an orthonormal frame    |
| `X.circle(p, r)`                       | A circle, in dimension 2                                          |

Curves of points go through a picture before they are drawn: `curve(c.domain, t => disk.to(c.evaluate(t)))`.

## Mirrors and motions

A mirror is a line in the plane or a plane in space. It has a positive and a negative side.

| Write                                     | For                                                                           |
| ----------------------------------------- | ----------------------------------------------------------------------------- |
| `X.mirror(p, normal)`                     | The mirror through p perpendicular to a tangent vector                        |
| `X.bisector(p, q)`                        | The mirror that exchanges p and q                                             |
| `X.line(p, q)`                            | The mirror along the line through p and q, in dimension 2                     |
| `X.reflect(mirror, p)`                    | The mirror image of a point or a tangent vector                               |
| `X.distanceTo(mirror, p)`                 | The distance, negative on the negative side                                   |
| `X.crossing(mirror, p, v)` | The time at which the geodesic from p with velocity v next passes to the positive side, or `Infinity` |
| `X.reflection(mirror)`                    | The same reflection as a motion                                               |
| `X.translation(p, q)`                     | The motion that slides p to q                                                 |
| `X.rotation(p, angle)`                    | A turn about p, counterclockwise, in dimension 2                              |
| `X.act(g, p)`, `X.actOnMirror(g, mirror)` | Where a motion takes a point, a tangent vector or a mirror                    |
| `X.mul(g, h)`, `X.inverse(g)`             | Products, in which h acts first, and inverses                                 |
| `X.tidy(g)`                               | Removes the rounding errors that a long product collects, as in a long drag   |

To drag a whole pattern, let the state be a motion: `X.tidy(X.mul(X.translation(from, to), motion))`.

## Pictures

A picture has `to(p)`, `from(place)`, and `vector(p, v)` for how a tangent vector is drawn. `from` throws off the edge of the picture. **For dragging use `nearest(place)`,** which stays just inside.

`tangent(p, arrow)` goes back from an arrow in the picture to the tangent vector at p. So a reader can drag an arrow, and `scale(disk.scale(p), disk.tangent(p, [Math.cos(a), Math.sin(a)]))` is the unit vector that is drawn at the angle a.

| Picture          | Curvature < 0                              | 0             | > 0                                        |
| ---------------- | ------------------------------------------ | ------------- | ------------------------------------------ |
| `conformal(X)`   | Poincaré's disk or ball, of radius 2/√-k   | The space     | Stereographic projection                   |
| `poincare(X)`    | The same, of radius 1                      |               |                                            |
| `halfSpace(X)`   | The upper half-plane or half-space         |               |                                            |
| `projective(X)`  | Klein's disk or ball, of radius 1/√-k      | The space     | Half the sphere, seen from its center      |
| `embedded(X)`    | The hyperboloid, in space                  | The plane z=0 | The round sphere, in space                 |

Angles are true in the first three, which also have `scale(p)`: how many times its true size a small thing at p is drawn. Use it for the radius of a tube or a ball. Geodesics are straight in `projective`. `embedded` is for dimension 2.

Up in `halfSpace` is up at the center of `poincare`, in the plane and in space. The disk of [`kit/math/lie`](../lie/README.md) is this one after a quarter turn clockwise, since it puts infinity at 1. The half-plane is the same in both, so go through it to use an element of `SL2R`.

## Reflection groups

`reflectionPolygon([2, 3, 7])` is the triangle with angles π/2, π/3 and π/7. Any number of angles from three will do, in order around the polygon, and they decide the curvature: 1, 0 or -1. `Infinity` puts a corner at infinity: `[2, 3, Infinity]` is half of the modular domain. With more than three sides you get the one shape that has an inscribed circle. Its center is the origin.

| It has                           | Which is                                                                                                       |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `space`, `mirrors`, `center`     | The plane, a mirror for each side, and a point inside                                                          |
| `corners`                        | Corner k is where sides k and k + 1 meet, with angle π/`orders[k]`. `null` at infinity                          |
| `outline(step)`                  | Points around the edge, at most `step` apart                                                                   |
| `elements({ within, limit })`    | The motions `{ word, motion }` that move the center at most that far. On a sphere leave `within` out for all of them |
| `fold(p)`                        | The tile that holds p, as `{ word, motion }`, and the `point` of the first tile that lands on p                 |

`word` lists the sides to cross on a shortest way to that tile. The tiles with an odd number of letters are the mirror images, which gives the checkerboard. The number of tiles grows like e^distance in the hyperbolic plane: the triangle 2, 3, 7 has 4,000 within 4.6, which fills a disk on the screen. More than `limit`, 20,000 by default, is an error.

To repeat a pattern, draw it once in the first tile and move it by every `motion`. To color a picture point by point, `fold` each point and look up the color in the first tile.

`orbit(p, { within })` lists the mirror images of one point of the first tile, each once, as `{ point, motion }`. A corner or a point on a wall has fewer images than there are tiles, so this is the way to draw every vertex or edge once.

**For billiards**, the ball stays in the first tile and leaves it through the wall with the least `crossing`. Turn its direction with `X.reflect`. A wall just left is not met again at once, because the ball is moving away from it.

### Honeycombs

`reflectionTetrahedron([5, 3, 4])` is the same in three dimensions. The walls 0, 1, 2, 3 meet at angles π/5, π/3 and π/4 in turn, and the others at right angles. It is a piece of the honeycomb {5, 3, 4}, dodecahedra with four around each edge, and its corners are the parts of that honeycomb:

| Corner | Is                      | `orbit(corners[i], …)` gives                              |
| ------ | ----------------------- | --------------------------------------------------------- |
| 0      | A vertex                | Every vertex                                              |
| 1      | The middle of an edge   | Every edge: its motion moves the edge through corners 0 and 1 |
| 2      | The middle of a face    | Every face                                                |
| 3      | The middle of a cell    | Every cell                                                |

A corner at infinity is `null`, as for [5, 3, 6]. The angles decide the space: [5, 3, 3] on the sphere gives the 120-cell, and [4, 3, 4] gives cubes in flat space. Three more numbers set the angles of the walls 02, 13 and 03, for tetrahedra that belong to no regular honeycomb. One with a corner beyond infinity, such as [3, 3, 7], is refused.

[Honeycombs](../../../demos/honeycombs/main.ts) draws eight of them. Its [drawing](../../../demos/honeycombs/drawing.ts) keeps the four coordinates of each point on the graphics card, so one motion moves tens of thousands of edges.

### Mirrors of your own

Use `reflectionGroup(X, mirrors, center)`. Mirrors that meet must do so at an angle π/m, measured on the side of the center. It checks this, because otherwise the images overlap.

## How accurate it is

The lists are exact: each tile is reached from one neighbor that is known in advance, so no two tiles are ever compared by their rounded positions. The tests find the known orders of the finite groups, up to the 14,400 symmetries of the 120-cell, and for infinite groups the numbers of each length given by Steinberg's formula.

Hyperbolic coordinates grow like e^distance, so digits are lost far from the origin. The distance between two nearby points is good to 15 digits at the origin, 10 at distance 5, 6 at distance 10 and only one or two at distance 15. So keep what you study in the middle, and move the plane instead.
