# kit

A library for turning mathematics into interactive pictures. You write the mathematics and say what depends on what. The library calculates, draws, and keeps the page in agreement.

## Make a graphic

Put a file `main.ts` in a new folder in `demos/`. This one is [a whole demo](../demos/knots-on-a-torus/main.ts):

```ts
import { curve, surface, type Triple } from 'kit/math'
import { page, sheet, tube } from 'kit/page'

const p = page({ title: 'Knots on a torus', about: 'Wind a curve around the torus both ways.' })
const long = p.slider('The long way', { min: 1, max: 9, step: 1, value: 2 })
const short = p.slider('The short way', { min: 0, max: 9, step: 1, value: 3 })

const turn = [0, 2 * Math.PI] as const
const torus = (u: number, v: number): Triple => {
  const r = 2 + Math.cos(v)
  return [r * Math.cos(u), r * Math.sin(u), Math.sin(v)]
}
const space = await p.space({ radius: 3.2, floor: -1.6 })
space.draw('torus', [], () => sheet(surface(turn, turn, torus), { color: 'ivory' }))
space.draw('knot', [long, short], (long, short) =>
  tube(
    curve(turn, t => torus(long * t, short * t)),
    { radius: 0.07, color: 'crimson', closed: true, segments: 600 },
  ),
)
```

```sh
npm install                   # once
npm run dev                   # a gallery of every demo
npm run dev knots-on-a-torus  # or one of them
```

**The pattern is always the same.** Make values: a `slider`, a `choice`, a `formula` the reader can type, a `state` that can be dragged or move by itself, or a `step` worked out from others. Then draw from them. In every rule, list the values you use, and receive them in that order. Undo, resizing, phones and error messages come for free. [The page guide](page/README.md) has all of it on one page, and is the thing to read next.

## What you can draw

| In space: `space.draw(…)`, from `kit/page`                    | In the plane: `chart.draw(…)`, from [`kit/figure`](figure/README.md)    |
| ------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `tube(curve)`, `rods(paths)`                                  | `curve(curve)` or `curve(points)`, `graph(f)`, `line(point, direction)` |
| `sheet(surface)`, `mesh(triangles)`                           | `area(f)`, `region(loop)`, `contours(f, values)`, `field(color)`        |
| `balls(points)`, `ball(point)`, `boxes(pairs)`, `disks(list)` | `points(list)`, `label(text, at)`, `axes({ x: 'x', y: 'y' })`           |
| `arrows(list)`, `moved(mark, by)`                             | `arrows(list)`                                                          |

The data comes first and the options second: `tube(c, { radius: 0.05, color: 'teal' })`. For your own shaders or a scene without a page, use the Three.js objects in [`kit/three`](three/README.md), which have the same names and arguments.

## What you can calculate

**A point is a list of numbers**, in any dimension. **A curve is anything with a `domain` and `evaluate(t)`**, so a curve, a geodesic and a recorded solution can all be drawn or lifted to a surface.

| Mathematics                                                                  | Start with                                                                    | From                                                                             |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Curves and surfaces                                                          | `curve(I, t => …)`, `surface(U, V, (u, v) => …)`, `lift(surface, path)`       | [`kit/math`](guides.md#draw-the-same-path-in-two-spaces)                         |
| Circles, a smooth curve through points, even steps, surfaces of revolution | `circle(center, r)`, `through(points)`, `atUnitSpeed(c)`, `revolve(profile)` | [`kit/math`](guides.md#make-a-curve-or-a-surface-of-revolution) |
| Vectors                                                                      | `add(p, q)`, `sub`, `scale(2, p)`, `dot`, `cross`, `norm`, `normalize`                    | `kit/math`                                                                       |
| Formulas with exact derivatives                                              | `formula(uv, xyz, (u, v) => [u.cos(), …])`, `differential`, `partial`         | [`kit/math/functions`](math/functions/README.md)                                 |
| Surfaces with exact normals and curvature                                    | `surfaceFromFormula(chart, formula)`                                          | [`kit/math/functions`](math/functions/README.md)                                 |
| Geodesics, curvature and transport on a surface                              | `inducedMetric(X)`, then `g.geodesic(p, v, to)`, `g.launch(p, angle, length)` | [`kit/math`](guides.md#measure-a-path-transport-a-direction-and-draw-a-geodesic) |
| Metrics in any dimension, light rays, pendulums                              | `metricOn(space, …)`, `pullback(X)`, `mechanicalSystem(g, V)`                 | [`kit/math/motion`](math/motion/README.md)                                       |
| Differential equations and their events                                      | `record(new Dop853(system, …), start, { from, to })`                          | [`kit/math`](guides.md#solve-an-ode-and-find-crossings)                          |
| Spheres, flat and hyperbolic space: distances, mirrors, models, tilings, honeycombs | `hyperbolic(2)`, `poincare(X)`, `reflectionPolygon([2, 3, 7])`, `reflectionTetrahedron([5, 3, 4])` | [`kit/math/spaces`](math/spaces/README.md) |
| Rotations, S³ and the Hopf map, rigid motions, Möbius maps | `SO3`, `SU2`, `SE3`, `SL2C`, `hopfFiber`, `halfPlane`                 | [`kit/math/lie`](math/lie/README.md)                                             |
| Complex numbers and coloring by phase                                        | `complex(x, y)`, `exp`, `rational`, `phaseColor`                              | [`kit/math/complex`](math/complex/README.md)                                     |
| Lattices, ℘, theta functions, elliptic curves                                | `lattice(w1, w2)`, `weierstrass(L)`                                           | [`kit/math/lattices`](math/lattices/README.md)                                   |
| Bessel functions, spherical harmonics, hydrogen                              | `besselJ`, `realSphericalHarmonic`                                            | [`kit/math/special`](math/special/README.md)                                     |
| Surfaces given by an equation F = 0                                          | `implicitSurface(F, { inside })`                                              | [`kit/math/implicit`](math/implicit/README.md)                                   |
| Triangle meshes: heat, distance, eigenfunctions, flow, editing               | `meshMetric(mesh)`, `eigenfunctions(g, { count })`                            | [`kit/mesh`](mesh/README.md)                                                     |
| Cutting a surface and tracing level curves on it                             | `triangulate(X)`, `cut`, `sections`                                           | [`kit/geometry`](guides.md#cut-a-surface-and-trace-contours)                     |
| Sampling a family more closely where it changes fast | `refine(range, make, { score, … })` | [`kit/math`](guides.md#refine-a-generated-family) |
| Solving equations, fitting, linear algebra                                   | `root(f, [a, b])`, `newton`, `nonlinearLeastSquares`, `matrix`                                   | [`kit/math`](math/linear/README.md)                                              |
| Following a solution as a parameter moves, monodromy                         | `implicitFamily`                                                              | [`kit/math/continuation`](math/continuation/README.md)                           |
| Linkages of bars and joints                                                  | `mechanism`, `dynamics`, `drag`                                               | [`kit/math/mechanisms`](math/mechanisms/README.md)                               |
| Light among mirrors, glass and clouds                                        | `trace(ray, scene)`                                                           | [`kit/math/rays`](math/rays/README.md)                                           |
| Work on one question                                                         | [Stable norms](subjects/stable-norm/README.md), three bodies, light cones     | `kit/subjects/…`                                                                 |

A calculation that can stop early says so: its `kind` is `'complete'`, `'partial'` or `'failed'`, with a `reason`. `requireComplete(run)` returns a complete answer and throws for any other. Bad input always throws.

[Guides](guides.md) has worked examples for these, by task.

## Before you trust a picture

- **Check the mathematics by another route:** a known value, a theorem, a conserved quantity, or a finer calculation. Keep it in a `model.ts` with no drawing, so that a test can run in Node. See [`test/kit`](../test/kit).
- **Look at it**, at full size and as narrow as a phone. Drag everything, and move each slider to both ends.
- **Read the caption and the corners of charts.** They say where a function has no value.

## Working on the library

```sh
npm run format      # one style for all of it
npm run check:kit   # layout, types, what may import what, links
npm run test:kit    # the mathematics and the drawings, about four minutes
npm run test:page   # the page, a few seconds
```

Each layer uses only those above it: the mathematics (`math`, `mesh`, `geometry`, `paths`), then the subjects, which nothing else may use, then drawing (`figure`, `three`), then the `page`. [How the design came about](../docs/library/library-work/one-system.md).
