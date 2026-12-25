# Implicit surfaces: report

[README](../../../../kit/math/implicit/README.md) · [Tests](../../../../test/kit/implicit.test.mjs) · Demos: [Clebsch cubic](../../../../demos/implicit-clebsch/model.ts), [Barth sextic](../../../../demos/barth-sextic/model.ts)

```ts
const xyz = space('position', 3)
const wave = scalar(xyz, (x, y, z) => z.sub(x.mul(3).sin().mul(y.mul(3).cos()).div(3)))
const ball = scalar(xyz, (x, y, z) => x.square().add(y.square()).add(z.square()).sub(1))

const surface = implicitSurface(wave, { inside: ball })
const { x, faces, report } = surface.grow([[0, 0, 0]], { spacing: 0.1 }).mesh()
report.clean                              // true, or look at report.holes
const mesh = triangleMesh({ x, faces })
```

## The comparison that decided the design

`demos/atlas` covers a whole surface with thousands of cheap points. `continuation` studies one point carefully: its chart is a map you can differentiate, expand in series and compose. That is why one is fast and the other thorough.

| Job | `demos/atlas` | `kit/math/continuation` | Used here |
| --- | --- | --- | --- |
| Derivatives | Written by hand for each surface | Exact, from the formula | Kit formulas |
| Curvature | By hand, for two surfaces | `inspect().second`, one direction at a time | Exact second derivatives, any number of equations |
| Correct a point | Shortest Newton steps, 54 µs | Same equations, pivoted QR, damping, derivative of the result, 334 µs | Atlas method |
| Set up a chart | Two tangent vectors, 33 µs | Builds formulas and checks rank, 520 µs | Atlas method |
| Orientation | Copied from chart to chart, so seeds can disagree | None | A fixed rule from ∇F, the same everywhere |
| Dependent equations | Gives up | Full rank and second-order analysis | Stops and reports |
| Growing, spacing, meshing | Yes | No | Atlas method, extended |
| Edge of a region | Separate Clebsch code, one loop, seed found by hand | No | Found and traced automatically, any number of loops |

Times were taken on a busy machine, so only the ratios matter. A mesh needs about a million corrections, which rules out `levelSet.chart`. The module imports `dot` and the `Vector` type from `continuation/rows.ts`. The two should stay separate: continuation for one branch, this for a whole surface.

**Second design.** Free functions, `growCharts(F, seeds, options)` then `joinCharts(charts)`. I chose one object because the formula, the region and their prepared derivatives are needed by every step, and each function would have asked for them again.

## What works

| Check | Result |
| --- | --- |
| Sphere and torus area | Second-order convergence, 0.2% low at spacing 0.1. Correct Euler characteristic |
| Quartic and sextic, genus 5 and 28 | Correct at spacings 0.4 and 0.3. The atlas study recorded a failure on the sextic at 0.23 |
| Clebsch cubic | One rim, Euler characteristic −5, area 10.54, at every spacing tried from 0.04 to 0.2. The atlas failed at 0.10 |
| Genus two | The study's period matrix, to 0.0005 and 0.0008 |
| Gyroid garden, genus 36 | Correct at spacings 0.06 and 0.1 (a run, not in the tests) |
| Curvature | 10⁻¹² on the torus. Gauss–Bonnet converges |
| Clifford torus in four dimensions | Area and zero curvature |
| Cone, Cayley cubic, Barth sextic | Every finite double point found: 1, 4 and 50 |
| x² = y²z | Never clean. Reported as `turned` |

At spacing 0.055 on Clebsch the module gives 7,249 triangles with RMS distance 7.6 × 10⁻⁴ in 2.7 s of processor time. The study's hand-tuned adaptive version gives 6,931, 6.1 × 10⁻⁴ and 2.4 s, and its uniform version 7,073, 1.05 × 10⁻³ and 1.0 s. None has a poor triangle by the study's measure.

Four deliberate breakages (orientation, tie-breaking, grading of spacings, Gaussian curvature) each fail a test. Two passed at first, and the tests were strengthened.

A fresh subagent given only the README solved two new problems. Its area for x⁴ + y⁴ + z⁴ = x² + y² + z² extrapolated to 27.007, against 27.0055 by its own quadrature. It also found that a scan could return a singular point which `grow` then refused with an error. Such seeds are now listed in `stops`.

## What surprised me

- Curvature at a point does not warn of a sharp bend just ahead. The first version followed curvature and still missed whole tunnels of the quartic, with a correct report of the holes. Charts now become smaller when their own steps fail.
- Points on a symmetric grid put four charts on one empty ball and both diagonals were accepted. Tiny weights break the tie. Weights linear in the index cancelled exactly on a grid.
- Near a narrow cone the hole is far from the double point. The test for "inside the hole" is therefore whether the path to the point crosses the surface.

## Left out, and limits

- Curves on the surface or cut from it (item 4). `report.rims` gives the edge of the region only.
- Regions with corners, such as a box. The edge must be one smooth curve per loop.
- Joining the two sides of a double point into one mesh, and locating double lines.
- Near double points a few extra small holes and pinched vertices remain: 105 holes instead of 100 around the 50 points of the Barth sextic. They are reported.
- No test for separate parts of a mesh crossing each other. No proof of coverage.
- `atlas`, `clebsch`, `genus-two`, `torus-lattice`, `surface-paths` and `singular-surfaces` still use the old code. The first four could move over. `torus-lattice` needs `atan2`, which kit formulas lack, unless its twist is rewritten as a polynomial in x/r and y/r.

## Wanted in existing kit files

- `kit/three` cannot draw a computed mesh with an author's material, so `demos/_shared/implicit/view.ts` does it by hand. This is item 1 of the extraction list.
- `topology.ts` here counts components, boundary loops and defects. The meshes chat may have a better home for it.
- An integer power on formulas. The complex builder has `pow`, the real one does not.
- `kit/three/tsconfig.json` lists demo folders by name. The two new ones pass its settings but are not on the list, since that would edit an existing file.

## For Steve

Should the old demos move to this module now, or after the meshes work settles the drawing?
