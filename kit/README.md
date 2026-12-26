# The mathematics and visualization kit

This is the working part of the [library design](../docs/library/README.md). The mathematics runs in Node, in a Vite page and in a module worker. Use the repository's existing install, or run `npm ci` from the root on a fresh checkout. The math examples were tested on Node 22.18.0 and 26.13.1.

## Find a working example

Start with a mathematical task. Each guide uses public imports. The examples run from the repository root.

| I want to…                                                                            | Guide                                                                                                                       | Example                                                                                                                                                            |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Save and replay a trajectory                                                          | [Sampled paths](#sample-a-path-once-for-two-drawings)                                                                       | [Kepler](../demos/kepler-replay/main.ts) · [Saddle](../demos/saddle-geodesic/main.ts)                                                                              |
| Cut a surface and measure its contours                                                | [Cuts and sections](#cut-a-surface-and-trace-contours)                                                                      | [Cutting a saddle](../demos/saddle-cut/model.ts)                                                                                                                   |
| Lift a curve and draw a surface                                                       | [Curves and charts](#draw-the-same-path-in-two-spaces) · [Sheets and tubes](#draw-a-sheet-and-a-tube)                       | [Saddle](../test/kit/saddle.ts)                                                                                                                                    |
| Measure a path or transport a direction                                               | [Metrics and geodesics](#measure-a-path-transport-a-direction-and-draw-a-geodesic)                                          | [Spherical latitude](../test/kit/types/latitude.ts)                                                                                                                |
| Launch a geodesic by chart velocity and compare clocks                                | [Affine geodesics](../docs/library/saddle-geodesic.md)                                                                      | [Two clocks on a saddle](../demos/saddle-geodesic/model.ts)                                                                                                        |
| Share a geodesic across changing immersions                                           | [Bending a geodesic](../docs/library/associate-geodesic.md)                                                                 | [Model and explicit edits](../demos/associate-geodesic/model.ts)                                                                                                   |
| Freeze one view of a running WebGPU calculation                                       | [Capturing one torus step](../docs/library/presentation.md#capturing-one-torus-step)                                        | [Torus](../demos/torus-pde/main.ts) · `npm run torus`                                                                                                              |
| Draw a graph, a plane figure or a point to drag                                       | [Flat figures](figure/README.md)                                                                                            | [Linear absorption](../demos/linear-absorption-figure/main.ts) · [Riemann sums](../demos/riemann-sum-figure/main.ts)                                               |
| Combine slider edits and discard late replies                                         | [Interactive updates](#interactive-updates)                                                                                 | [Bending](../demos/associate-geodesic/main.ts) · [Field sensor](../demos/field-sensor/main.ts) · [Worker previews](../demos/falling-triangles/orbit-client.ts)     |
| Push a tangent, pull back a covector or compute a gradient                            | [Points and local actions](math/functions/README.md#points-tangents-and-covectors)                                          | [Height on a saddle](../test/kit/types/based.ts)                                                                                                                   |
| Differentiate a formula or a composition                                              | [Maps, pushforwards, pullbacks and jets](math/functions/README.md)                                                          | [Eleven worked examples](../docs/library/authoring-functions.md)                                                                                                   |
| Solve linear systems or fit measurements                                              | [LU and pivoted QR](math/linear/README.md)                                                                                  | [Six distances](../experiments/math/least-squares/examples.ts)                                                                                                     |
| Find weak directions or null spaces                                                   | [SVD and rank thresholds](math/linear/README.md#inspect-weak-directions-with-svd)                                           | [Flexes and self-stresses](../experiments/math/svd/examples.ts)                                                                                                    |
| Find a root, fit noisy data or return to a level set                                  | [Choosing a nonlinear solver](math/linear/README.md#choose-a-nonlinear-solve)                                               | [Three Jacobian shapes](../experiments/math/nonlinear/examples.ts)                                                                                                 |
| Integrate an ODE, locate an event or replay a trajectory                              | [Integration](#solve-an-ode-and-find-crossings) · [Recording](#replay-a-solution)                                           | [Oscillator](../test/kit/types/oscillator.ts)                                                                                                                      |
| Solve on a triangle mesh, walk around it or edit it                                   | [Meshes](mesh/README.md) · [Heat on a sphere](../docs/library/sphere-heat.md)                                               | [Heat flow](../demos/sphere-heat/model.ts) · [One flip](../demos/sphere-heat/edit.ts) · [Flattening a cap](../demos/harmonic-cap/model.ts)                         |
| Find eigenfunctions, harmonic functions or harmonic forms on a surface                | [Meshes](mesh/README.md#eigenfunctions)                                                                                     | [Conformal tori](../demos/torus-lattice/periods.ts) · [Periods of a double torus](../demos/genus-two/model.ts)                                                     |
| Remesh a surface as it changes                                                        | [Many edits](mesh/README.md#change-many-edges)                                                                              | [Adaptive meshes](../demos/adaptive-mesh/model.ts)                                                                                                                 |
| Draw a computed mesh with your own material                                           | [Mesh drawings](three/mesh-drawing.md)                                                                                      | [Flattening a cap](../demos/harmonic-cap/main.ts)                                                                                                                  |
| Save vertex fields and draw them without the solver                                   | [Mesh files](#save-and-read-vertex-fields)                                                                                  | [Save](../demos/sphere-heat/save.mjs) · [Replay](../demos/sphere-heat-replay/main.ts)                                                                              |
| Differentiate a finite stable norm area                                               | [Marked slopes and support estimates](../docs/library/stable-area.md)                                                       | [Fixed-fan comparison](../demos/stable-area/study.ts)                                                                                                              |
| Solve a Poisson equation and move a sensor                                            | [Prepared solves and reconstruction](../docs/library/field-sensor.md)                                                       | [Field and sensor](../demos/field-sensor/model.ts)                                                                                                                 |
| Differentiate a return map or shoot a periodic orbit                                  | [Flow API](math/functions/README.md#differentiate-an-ode-flow) · [Newton shooting walkthrough](../docs/library/shooting.md) | [Four flows](../experiments/math/flows/examples.ts)                                                                                                                |
| Continue a solution along a path                                                      | [Local branches and monodromy](math/continuation/README.md)                                                                 | [Six-leg platform](../docs/library/monodromy.md)                                                                                                                   |
| Mesh a surface given by an equation                                                   | [Implicit surfaces](math/implicit/README.md)                                                                                | [Clebsch cubic](../demos/implicit-clebsch/model.ts) · [Barth sextic](../demos/barth-sextic/model.ts)                                                               |
| Follow geodesics or a mechanical system in any dimension                              | [Motion](math/motion/README.md)                                                                                             | [Rays past a black hole](../demos/black-hole-rays/model.ts) · [Double pendulum](../demos/double-pendulum-methods/model.ts)                                         |
| Rotate, move rigidly or act on the hyperbolic plane                                   | [Lie groups](math/lie/README.md)                                                                                            | [Tumbling body](../demos/tumbling-body/model.ts) · [Möbius maps](../demos/mobius-plane/model.ts)                                                                   |
| Compute with complex numbers, put one in a formula, or color a complex function       | [Complex numbers](math/complex/README.md)                                                                                   | [Modulus plot](../demos/modulus-plot/main.ts)                                                                                                                      |
| Use Bessel functions, spherical harmonics or hydrogen orbitals                        | [Special functions](math/special/README.md)                                                                                 | [Drum](../demos/disk-modes/main.ts) · [Harmonics](../demos/sphere-harmonics/main.ts)                                                                               |
| Reduce a lattice, evaluate ℘ or theta functions, or find the periods of a cubic curve | [Lattices](math/lattices/README.md)                                                                                         | [Torus of a cubic](../demos/torus-of-a-cubic/model.ts) · [Space of tori](../demos/moduli-of-tori/model.ts)                                                         |
| Move a linkage of bars and joints, drag it, or measure the curvature of its poses     | [Mechanisms](math/mechanisms/README.md)                                                                                     | [Geodesics of four rods](../demos/four-rod-geodesics/model.ts) · [Bricard's octahedron](../demos/bricard-octahedron/model.ts)                                      |
| Follow light among mirrors, glass and clouds, or find where a ray meets a surface     | [Light paths](math/rays/README.md) · [Rods](three/rods.md)                                                                  | [Two rays among mirrors](../demos/ray-chaos/model.ts) · [Rough glass](../demos/rough-glass/model.ts) · [A cloudy ball](../demos/cloudy-ball/model.ts)              |
| Draw bars, slabs or slices, with their number on a slider                             | [Boxes and disks](three/boxes.md)                                                                                           | [One volume, three ways](../demos/fubini-boxes/main.ts) · [Slicing a solid](../demos/disk-slices/main.ts) · [A hundred sums](../demos/riemann-convergence/main.ts) |
| Draw a field of arrows, in space or in the plane                                      | [Arrows](three/arrows.md)                                                                                                   | [Steepest descent](../demos/steepest-descent/main.ts) · [Predators and prey](../demos/lotka-volterra/main.ts)                                                      |
| Bracket the stable norm ball of a punctured torus                                     | [Stable norms](math/stable-norm/README.md)                                                                                  | [Two polygons](../demos/norm-ball-bracket/main.ts) · [Area over moduli space](../demos/stable-norm-landscape/model.ts)                                             |

The public entry points are [`kit/math`](math/index.ts), [`kit/math/functions`](math/functions/index.ts), [`kit/math/continuation`](math/continuation/index.ts), [`kit/math/problems`](math/problems/index.ts), [`kit/math/discrete`](math/discrete/index.ts), [`kit/geometry`](geometry/index.ts), [`kit/interactive`](interactive/index.ts), [`kit/paths`](paths/index.ts), [`kit/three/path`](three/path.ts), [`kit/mesh-fields`](mesh-fields/index.ts), [`kit/mesh`](mesh/index.ts), [`kit/three`](three/index.ts) [`kit/three/field`](three/field.ts) and [`kit/three/mesh-drawing`](three/mesh-drawing.ts). Keep the equations, solvers and measurements in the math entries. A drawing can consume their output without pulling Three.js into the computation.

For a numerical comparison run `node experiments/math/flows/run.mjs`. The `least-squares`, `svd` and `nonlinear` folders have the same `run.mjs` entry point. For interactive comparisons run `npm run dev` and choose **moving-apocenter** or **ellipse-projection**.

## Draw the same path in two spaces

```ts
import { surface, curve, lift, grid, sample } from 'kit/math'

const saddle = surface([-2, 2], [-1, 1], (u, v) => [u, v, u * v])
const plane = surface(saddle.domain, (u, v) => [u, v, 0])
const diagonal = curve([-1, 1], t => [t, t])

const a = lift(plane, diagonal)
const b = lift(saddle, diagonal)

a.evaluate(0.5) // (0.5, 0.5, 0)
b.evaluate(0.5) // (0.5, 0.5, 0.25)

const plan = grid(saddle.domain, { samples: [3, 2] })
const { values, valid, issues } = sample(saddle, plan)
```

The diagonal is an ordinary curve in coordinates. A lift evaluates its point on the chosen surface at the same parameter. Use `chartCurve(range, saddle.domain, rule)` when the coordinates belong to a specific chart. A different chart with identical bounds will then be rejected. Share the domain object between related surfaces.

The [saddle fixture](../test/kit/saddle.ts) runs against the actual public export. From the repository root, inspect its point and the six samples with

```sh
node --input-type=module -e "import {point,data} from './test/kit/saddle.ts'; console.log(point, data.values)"
```

## Measure a path, transport a direction and draw a geodesic

On the unit sphere, go east around the latitude at height 1/4. Parallel transport turns an initially eastward unit vector south. Launch a unit speed geodesic in that direction and lift the recorded coordinates into space.

```ts
import { chart, chartPath, inducedMetric, lift } from 'kit/math'
import { formula, space, surfaceFromFormula } from 'kit/math/functions'

const tau = 2 * Math.PI
const D = chart([-1, tau + 1], [-1, 1])
const uv = space('longitude and latitude', 2)
const xyz = space('ambient', 3)
const X = surfaceFromFormula(
  D,
  formula(uv, xyz, (u, v) => [v.cos().mul(u.cos()), v.cos().mul(u.sin()), v.sin()]),
)
const c = chartPath([0, tau], D, t => ({
  point: [t, Math.asin(1 / 4)],
  velocity: [1, 0],
}))
const g = inducedMetric(X)
const { length, turn } = g.transport(c) // π√15/2 and −π/2
const ray = g.geodesic(c.at(tau).point, turn, 0.5)
const trace = lift(X, ray.curve) // pass to tube(trace) in kit/three
```

Use `g.arcLength(c)` for length alone and `g.transportAlong(c)` for parallel turn in the original parameter. Both permit stationary intervals. Use `g.transport(c)` for a regular guide when you also need an inverse arc-length map. All three accept `{ tolerance, maxStep }` as a second argument. The angle is measured from the first unit frame vector along increasing u. A nonzero initial angle is added to `turn`. The [typed example](../test/kit/types/latitude.ts) gets velocity from a formula instead.

### Supply a metric independently of the drawing

The same chart can carry other metrics. With the preceding imports and variables, compare the round sphere to a flat cylinder using coefficients in the order E, F, G for E du² + 2F du dv + G dv².

```ts
import { metricFromFormula } from 'kit/math/functions'

const forms = space('metric coefficients', 3)
const round = metricFromFormula(
  D,
  formula(uv, forms, (_u, v) => [v.cos().square(), 0, 1]),
)
const flat = metricFromFormula(
  D,
  formula(uv, forms, () => [1, 0, 1]),
)
round.frame(0, 0).K // 1
flat.arcLength(c) // 2π
```

The formula must be smooth and positive definite on the region used. The library differentiates it to compute the orthonormal frame, connection and Gaussian curvature. For a hand-derived frame use `metric(D, field)` with the same field as `parallelGuide` below. The [torus experiment](../experiments/math/surface-curves/study.ts) measures 31 closed geodesics in 31 metrics. Each recorded path supplies its **coordinate velocity** in the common chart, so changing the measuring metric preserves the path.

**Share the chart and coordinate convention.** Define `D` and `uv` once. Use that same `uv` as the target of a formula path and the source of its surface and metric formulas. Lifting, measuring and transporting check the identities when both sides supply them. Two calls to `space` create different identities even with identical names. Compose with an explicit coordinate change to switch conventions. For plain callbacks the author supplies coordinates in the order the chart expects.

The rectangle is a single coordinate window. It does not identify edges or switch charts. Internal integration stages must stay in the chart. Use a smaller `bounds` rectangle in the geodesic options for clipping. The full numerical solution is available as `ray.trajectory`. Both a trajectory and a drawable curve implement `Path<P>`, with a parameter interval and an `evaluate(t)` method.

**Keep captured inputs stable.** Compute a ray once and pass its curve to each view. Drawing a recorded position uses only the trajectory. Calling `ray.curve.at(s)` also reconstructs the velocity from the original frame. If the frame reads a mutable slider, an old position can acquire a new velocity. Capture the parameter value at construction and create a new metric for an edit.

```ts
import { metric } from 'kit/math'

function stretched(A: number) {
  return metric(D, () => ({ A, B: 0, C: 1, omegaU: 0, omegaV: 0, K: 0 }), uv)
}
const before = stretched(1).geodesic([0, 0], 0, 1)
const after = stretched(2).geodesic([0, 0], 0, 1)
before.curve.at(0.5).velocity // [1, 0]
after.curve.at(0.5).velocity // [0.5, 0]
```

## Launch geodesics from a guide

On the graph $z=uv$ use the analytic first and second partials to supply the metric, connection and curvature. Seed a stripe at one third of the arc length of the left edge and carry a direction there from the beginning of the edge.

```ts
import { chart, graphFrame, parallelGuide, geodesic } from 'kit/math'

const bounds = chart([-2, 2], [-1, 1])
const field = (u: number, v: number) => graphFrame(v, u, 0, 1, 0)
const guide = parallelGuide(field, bounds.v, t => ({
  point: [-2, t],
  velocity: [0, 1],
}))
const seed = guide.atDistance(guide.length / 3)
const angle = seed.turn
const ray = geodesic(field, seed.point, angle, 10, {
  bounds,
  jacobi: [Math.sin(seed.tangent - angle), 0],
})
const [u, v, theta, j, dj] = ray.trajectory.evaluate(ray.length / 2)
```

The field must extend past the visible rectangle so that internal Runge–Kutta stages can bracket an edge crossing. Directions use an oriented orthonormal frame starting along $X_u$. For an arbitrary immersion, return `surfaceGeometry({ u, v, uu, uv, vv })` with the five derivative triples. For a fan use one launch point, vary the angle, and omit `jacobi`. Distances and focusing events belong to the recorded solution. See the [interactive board](../demos/geodesic-boards/model.ts), [conventions](../docs/library/boards-and-tori.md) and [checks](../test/kit/geodesics.test.mjs).

## Solve an ODE and find crossings

For $x''=-x$, start at rest at $x=1$. Request the state at integer times and find every crossing of $x=0$ along the way.

```ts
import { Dop853, solve } from 'kit/math'

const oscillator = new Dop853(
  {
    dimension: 2,
    rhs(_t, y, out) {
      out[0] = y[1]!
      out[1] = -y[0]!
    },
  },
  { rtol: 1e-12, atol: 1e-12 },
)

const run = solve(oscillator, [1, 0], {
  from: 0,
  to: 2 * Math.PI,
  sampleAt: [0, 1, 2, 3, 4, 5, 6],
  events: [
    {
      name: 'axis',
      g: (_t, y) => y[0]!,
      slope: (_t, y) => y[1]!,
    },
  ],
})

if (run.status !== 'ok') throw new Error(run.status)
const crossings = run.events.map(e => [e.t, e.direction]) // [π/2, −1], [3π/2, +1]
```

The [executable example](../test/kit/types/oscillator.ts) uses the same two state coordinates throughout. At `run.times[i]` the position and velocity are `run.values[2*i]` and `run.values[2*i+1]`. The final state `run.y` is at `run.t`, here $2\pi$. Each event has its own time and state. Omitting `sampleAt` keeps just the final state and any events.

Use `direction: 1` or `-1` on an event to select rising or falling crossings along the direction of travel. Set `terminal: true` to end the result at that event. See [the solver notes](../docs/library/ode.md) for partial results, accuracy, licensing and the comparison with `choreographies`.

## Differentiate a solution

The [flow map](math/functions/README.md#differentiate-an-ode-flow) evolves initial conditions and their first variations with DOP853. Both fixed times and section crossings work with `linearize`, `compose` and `prepareSystem`. Use [shootDirection](math/functions/README.md#record-one-direction) for one seed and retain its fixed-time variation alongside the state. The [shooting examples](../experiments/math/flows/examples.ts) include a closed geodesic and a van der Pol cycle. Run `npm run dev` and open `/demos/moving-apocenter/` to compare a fixed-time observation with the fifth apocenter of a Kepler orbit.

## Replay a solution

Use `record` with the same oscillator to ask for new times after the run.

```ts
import { record } from 'kit/math'

const saved = record(oscillator, [1, 0], { from: 0, to: 2 * Math.PI })
if (saved.status !== 'ok' || !saved.trajectory) throw new Error('Incomplete period')
const path = saved.trajectory
const state = new Float64Array(path.dimension)
path.evaluateInto(state, 4.7)
const earlier = path.evaluate(0.2)
```

`evaluate` returns a fresh state. `evaluateInto` writes into your buffer. Both work after you reuse the solver. Check the status even if a trajectory exists. A failed integration can retain a valid prefix, and a run that never advances has no trajectory. See [the recording contract](../docs/library/trajectory/README.md) and [the figure eight](../docs/library/figure-eight.md) for storage costs and playback.

## Follow a close pair

```ts
import { planarThreeBody, RegularizedStepper, record } from 'kit/math'

const gravity = planarThreeBody([3, 4, 5])
const solver = new RegularizedStepper(gravity, { rtol: 1e-13, atol: 1e-13 })
const release = [1, 3, -2, -1, 1, -1, 0, 0, 0, 0, 0, 0]
const run = record(solver, release, { from: 0, to: 20 })
if (run.status !== 'ok' || !run.trajectory) throw new Error('Incomplete fall')
const atTen = run.trajectory.evaluate(10)
```

The public state always uses three planar positions followed by three planar velocities. The solver changes coordinates for isolated close pairs. It leaves triple collisions unresolved. See [Free fall](../docs/library/pythagorean.md) for the clocks, limits and numerical checks.

## Release a triangle

```ts
import { shapeDisk, freeFallStart, equalMassGravity } from 'kit/math'

const [u, v] = shapeDisk(0.25, 0.35)
const initial = freeFallStart(u, v)
const energy = equalMassGravity.energy(initial) // −1
```

The base endpoints are at $(-1/2,0)$ and $(1/2,0)$ before centering and rescaling. The third vertex is $(.25,.35)$. Use `thirdVertex(u,v)` to recover it. The [atlas](../docs/library/falling-triangles.md) shows how relabeling changes the map colors.

## Refine a generated family

Use `refine` when generating one member of a family is expensive, or when the amount of detail varies sharply. For example, take six turns of a spiral. Keep the chords short on the outside and guard against skipping a whole turn on the inside.

```ts
import { curve, refine } from 'kit/math'

const spiral = curve([0, 1], t => [t * Math.cos(12 * Math.PI * t), t * Math.sin(12 * Math.PI * t)])
const result = refine([0, 1], t => spiral.evaluate(t), {
  intervals: 8,
  maxSamples: 1024,
  score(p, q, a, b) {
    const chord = Math.hypot(p.x - q.x, p.y - q.y)
    return Math.max(chord / 0.05, (b - a) * 48)
  },
})
const points = result.samples.map(s => s.value)
if (!result.converged) console.table(result.unresolved)
```

Each score compares two generated values at parameters `a` and `b`. A score of 1 or less accepts the gap. Divide each measurement by its tolerance and take the maximum to enforce several criteria. Return `Infinity` to prioritize a change of branch. For a family of trajectories, return the entire trajectory from the generator and compare positions along both paths. See [the light cone](../docs/library/light-cone.md) for a worked example.

- The largest failing gap gets the next midpoint. Every generated value survives in parameter order, so the generation budget includes exactly the returned samples. Keep values independent and derive any random variation from a fixed seed and the parameter if you want reproducible output across budgets.
- `intervals` seeds that many equal gaps. An open interval uses both endpoints. With `periodic: true` use at least three intervals. The last gap reuses the first value at the upper bound, so the width is correct and the output has no duplicate seam.
- `minWidth` limits further bisections. Inspect `unresolved` for the remaining ranges, priorities and reasons (`width` or `budget`). A branch change may require a break in the drawing. The sampler leaves that decision to you.
- A passing score says only what was checked. Two nearby endpoints can hide a whole loop. Use enough seeds or an independent width constraint like the eight samples per turn above. Test convergence again with different seeds and tighter tolerances for a final figure.

## Draw a sheet and a tube

Run `npm run dev` and choose **saddle**. Start at 45°, then choose 90° and 135°. Why does the section straighten and bend the other way? The [model](../demos/saddle/model.ts) contains the entire construction. The [scene](../demos/saddle/scene.ts) handles the camera, lighting and materials.

In an existing lit `three-study/webgpu` scene, use the `saddle` and lifted curve `b` from above.

```ts
import { sheet, tube } from 'kit/three'

const patch = sheet(saddle, { samples: [161, 81], grid: [16, 8] })
const trace = tube(b, { radius: 0.035, color: '#ff5116' })
scene.add(patch, trace)

// Change the section without rebuilding the sheet or reallocating the tube buffers.
trace.update(
  lift(
    saddle,
    curve([-1, 1], t => [t, -t]),
  ),
)
```

Both drawings are Three.js meshes. Remove them from the scene and call `patch.dispose()` and `trace.dispose()` when finished. Each owns its geometry and default material. Pass `{ material }` to borrow a material that you manage.

- `sheet` samples the surface when it is made. `patch.update(surface)` samples a new one into the same drawing. See [sheets that move](three/README.md). `samples` counts vertices along each axis and `grid` counts visible cells. The default finish uses normalized chart UVs. For custom node materials, `gridInk(cells, width)` gives a TSL mask with width in screen pixels. The demo uses the original $(x,y)$ so the lines stay straight on a disk parameterized by a square. Cells touching invalid samples are omitted. Inspect `patch.issues` and `patch.plan` to locate them.
- `tube` samples uniformly in the curve parameter. `segments` counts steps along the path and `sides` counts edges around the circular cross section. Ends are open. Use `closed: true` for a loop with coincident endpoints. Parallel transport keeps the frame defined through straight sections. Duplicate adjacent samples and undefined tangents raise an error before the buffers change.
- Updates are explicit. The [proposed parameter graph](../docs/library/parameters.md) and shared studio remain future work.

## Save a sampled surface and interpret a pick

Keep the sampling plan with the model. Assign the saved observation a source name and a revision that changes when its data or interpretation changes. The [observation tests](../test/kit/observations.test.mjs) exercise transfer, holes, two independent views and a translated mesh.

```ts
import { grid, sample, snapshotSurface, openSurfaceSnapshot, surface } from 'kit/math'

const X = surface([0, 1], [0, 1], (u, v) => [u, v, Number(u === 0.5 && v === 0.5)])
const nodes = sample(X, grid(X.domain, { samples: [5, 5] }))
const saved = snapshotSurface(nodes, {
  source: 'nodal hat',
  revision: 1,
  reconstruction: 'bilinear',
})
const field = openSurfaceSnapshot(saved)
const p = field.bilinear?.(1, 1, 0.4, 0.4) // cell indices, then fractions within it
```

The height of `p` is 0.16. This is a reconstruction from the four supporting nodes. The sampling callback above only sets the nodal data. The default reconstruction is `'none'`. Invalid nodes exclude every incident cell from drawing and reconstruction.

The packet contains ranges, counts, values, validity, diagnostics and provenance. It works with structured cloning and worker transfers. Each reader takes its own copy. Transferring the packet's buffers detaches them from the sender. No chart callback, renderer or solver is required to read a packet.

```ts
import { sheetFromSnapshot } from 'kit/three'
import { Raycaster, Vector3 } from 'three-study/webgpu'

const drawing = sheetFromSnapshot(saved)
const ray = new Raycaster(new Vector3(0.35, 0.35, 4), new Vector3(0, 0, -1))
const hit = ray.intersectObject(drawing)[0]
if (hit) {
  const pick = drawing.readHit(hit)
  pick.worldPoint[2] // 0 on the displayed triangle
  pick.reconstructed?.[2] // 0.16 in the source field
}
drawing.dispose()
```

Each reading identifies its source, revision, face, vertices, barycentric weights, grid cell and chart coordinates. The triangle hit is in world space. The optional reconstruction is in source space. Use the original model separately for an analytic evaluation. Treat snapshot geometry as fixed. Create a new drawing for revised data and take hits from that drawing.

## Cut a surface and trace contours

**Near a vertex.** Use `sections(field, [0])` when you need just the contour. It retains source weights even if distinct positions round together. A strict crossing whose smaller weight underflows raises a `RangeError`. The saved sphere gives one closed zero-temperature loop. Cutting at zero also requires thin triangles whose orientation is lost in Float64, so `cut` raises a `RangeError` naming the source face. At level 0.01 both operations succeed. See the [precision checks](../docs/library/review/after-seven.md#increment-8-contour-fix).

Run `npm run cut` to compare the [3D surface and planar chart](../demos/saddle-cut/main.ts). The [calculation](../demos/saddle-cut/model.ts) also works in Node.

```ts
import { surface } from 'kit/math'
import { triangulate, cut, ball, sections } from 'kit/geometry'

const saddle = surface([-1.25, 1.25], [-1.25, 1.25], (u, v) => [u, v, u * v])
const patch = triangulate(saddle, { samples: [65, 65] })
const K = patch.sampleField((u, v) => -1 / (1 + u * u + v * v) ** 2)
const piece = cut(patch.mesh, ball(1))
const curvature = piece.restrict(K)
const contours = sections(curvature, [-0.75, -0.5, -0.3])

for (const rim of piece.rim) console.log(rim.length, rim.path.closed)
for (const { level, lines } of contours) {
  for (const line of lines) {
    const chart = line.inChart(p => patch.coordinates(piece.source(p)))
    console.log(level, line.length, chart.points.length)
  }
}
```

- Reuse the patch and field when changing the radius. `restrict` interpolates the existing values at new vertices. The rim already refers to the original faces, so use `rim.inChart(patch.coordinates)`. Contours of the restricted field refer to the cut mesh. Use `piece.source` to recover their original face and barycentric weights. Pass `line.path` to `pathTubes` and the chart path to `svgPath`.
- `cut(mesh, f, level = 0)` keeps the area where the linear interpolation of vertex values is at most the level. Supply a mesh field or a function of x, y, z. `ball(R, center)` samples squared distance from the center minus R². Features entirely between samples can disappear. At R = 1 the smooth outer contour fits just inside the ball. The 17 × 17 grid splits it into four arcs. At 65 × 65 it closes and the maximum radial error at rim vertices falls from 0.01079 to 0.000695.
- `piece.rim` contains boundary edges on the level. `boundary(piece.mesh)` includes inherited boundaries and holes. Sections follow the same sublevel boundary convention. Flat faces appear in `plateaus` by face index. Shared interior edges cancel, isolated contacts contribute no line and junctions split paths. Use consistently oriented manifold triangles.
- Samples run fastest in u. Cells touching failed evaluations are omitted and `patch.issues` uses the original grid indices. For `periodic: 'u'`, `'v'` or `'both'`, count distinct samples. The seam shares vertices while each face keeps its own chart coordinates. Chart paths break at jumps across the seam.
- For existing buffers use `triangleMesh({ x, faces })` from `kit/geometry` and `mesh.field(values)`. The [mesh file](#save-and-read-vertex-fields) preserves triangles and fields only. Keep chart and source mappings separately. See the [geometry tests](../test/kit/geometry.test.mjs).

## Interactive updates

Use [`kit/interactive`](interactive/index.ts) when several controls change one calculation. In the associate geodesic study, the model decides whether the metric changed. Share its answer across the two views.

```ts
import { frameEdits } from 'kit/interactive'

const frames = frameEdits<Inputs>(window, changes => {
  const previous = run.current
  const answer = run.update(changes)
  if (answer.shot !== previous.shot) chart(answer)
  art.show(answer, resolution)
  art.mark(answer.probe(time))
  renderer.render(scene, view)
})

frames.edit({ angle: Math.PI / 2 })
frames.edit({ dv: 0 })
```

The two edits above produce one call on the next frame. Each property keeps its latest value. The copy is shallow, so keep nested inputs stable. Pass `{}` to request a refresh with no changed properties. The callback runs synchronously. Validate the combined inputs in the model before replacing its answer. An exception escapes and consumes that batch. A new edit can retry.

- Read `frames.pending` without doing any work. Call `frames.flush()` before a command that needs the new answer immediately. The field sensor does this before computing sensitivities. Use `cancel()` to drop queued edits or `dispose()` to stop permanently.
- Advance simulations and continuation in order. Batch only the pictures when the intermediate steps matter. The [square-root test](../test/kit/interactive.test.mjs) takes four steps around zero, draws once and arrives at the opposite root.
- For asynchronous work, create one `const requests = latestRequest()` per independent stream. Capture `const finish = requests.start()` before starting work. On success or failure, publish only if `finish()` returns true. It succeeds once for the current request. If a new edit precedes the next launch, call `requests.cancel()` immediately. Dispose the stream on teardown. The producer still owns interruption and cleanup. See [loading mesh files](../demos/sphere-heat-replay/replay.ts).

Run `npm run dev` and open [the browser checks](../test/kit/browser/updates.html) at `/test/kit/browser/updates.html`. The checks send edits together before a frame and compare actual solves, geometry uploads and field images.

## Sample a path once for two drawings

Run `npm run kepler`. Choose the first and fifth apocenter. The planet reaches the same position at different times. Click a turn of the rising curve to inspect that part of the recording. [One shot](../demos/kepler-replay/save.mjs) supplies both views. Regenerate the saved example with `node demos/kepler-replay/save.mjs`.

```ts
import { samplePath, mapPath, svgPath, interpolate, readPath } from 'kit/paths'
import { pathTubes } from 'kit/three/path'

const orbit = samplePath([0, 10], t => [Math.cos(t), Math.sin(t)], {
  segments: 128,
  pins: [Math.PI],
})
const d = svgPath(orbit, ([x, y]) => [150 + 120 * x, 150 - 120 * y])
const space = mapPath(orbit, ([x, y], t) => [x, t / 4, -y])
const drawing = pathTubes(space, { radius: 0.025 })
const restored = readPath(JSON.parse(JSON.stringify(orbit)), 2)
const reading = interpolate(restored, Math.PI)
```

Use `d` as an SVG path's d attribute. Add the returned Three.js group to a scene and remove it before calling `drawing.dispose()`. A ray intersection on a child mesh gives `drawing.readHit(hit).parameter` by interpolation between the two rings. This identifies the corresponding segment even at a self-intersection. It is an approximate parameter on the drawn tube.

- Supply a finite increasing interval. For a partial trajectory use the actual coverage and retain its stopping reason separately. Supply tuples of one fixed dimension. A pin adds a sample at the exact parameter. Save event definitions and occurrence numbers alongside the path when needed.
- Return `null` to omit a point. Use `connect: (a,b) => ...` to reject edges between sampled parameters. A projection can add cuts with the third argument of `mapPath`, for example `(p,q) => p[2]*q[2] > 0` for an affine denominator in the third component. Equal signs cannot exclude hidden zeros along a nonlinear curve. Exceptions propagate.
- `closed: true` repeats the first point at the final time without evaluating the endpoint. Use this only for a known continuous loop. An isolated point can be inspected but supplies no tube. Tubes need distinct adjacent points and defined tangents in each run.
- Replay interpolates coordinates linearly within each run and returns `undefined` in gaps or outside the saved interval. Keep the original recording for dense evaluation. The [path tests](../test/kit/paths.test.mjs) check missing points, a projection pole, uneven spacing, picking and the Kepler period.

## Save and read vertex fields

In **sphere-heat**, click **Save fields** after choosing the resolution, time steps and edge flip. In **sphere-heat-replay**, open the downloaded file. Rotate the temperature sphere and point at either view to read both fields on the same triangle. The example uses 162 vertices and 16 backward Euler steps to time 0.4.

Use **Save discrepancy PNG** to save the fixed field image with the current triangle overlay setting. See [replay lifetime and PNG export](../docs/library/presentation.md#replay-lifetime-and-png-export) for cleanup and cancellation checks.

Run `npm run replay` and choose **Temperature ≤ 0.01**. Both views use the same cut mesh. The example keeps 222 triangles on 135 vertices with rim length 6.230250. Point near the edge to see how a new triangle maps to the source. The legends and RMS still refer to the whole sphere. The [transfer check](../docs/library/review/after-seven.md#checking-a-second-field-after-a-cut) explains the comparison.

For a Node round trip run `node demos/sphere-heat/save.mjs sphere.ktmf`. The writer uses `encodeMeshFields({temperature:field, difference})` from `kit/mesh-fields`. Both fields must belong to the same mesh. Read the file in a separate program from the repository root.

```js
import { readFile } from 'node:fs/promises'
import { readMeshFields } from 'kit/mesh-fields'

const data = readMeshFields(await readFile('sphere.ktmf'))
const u = data.field('temperature')
const p = data.mesh.point(17, [0.2, 0.3, 0.5])
console.log(u.evaluate(p)) // approximately -0.06018750740865583
```

Face indices start at zero. The weights follow the stored face order. Each read creates a distinct mesh. Share one reader across linked drawings. The reader owns its arrays and returns copies from `mesh.geometry()` and `u.coefficients()`.

In a Three.js WebGPU scene, import `fieldSheet` from `kit/three/field`. This entry point has no solver dependencies. To light a field or use your own material, see [mesh drawings](three/mesh-drawing.md).

```ts
const globe = fieldSheet(u, {
  range: [-0.6, 0.6],
  palette: [
    [26, 61, 108],
    [247, 244, 224],
    [160, 46, 44],
  ],
})
scene.add(globe)
const hit = ray.intersectObject(globe)[0]
if (hit) console.log(u.evaluate(globe.readHit(hit)))
```

The drawing interpolates the Float32 scalar before mapping it to evenly spaced sRGB stops. Values outside the range use the endpoint colors. The numerical reading uses the saved doubles at the picked weights. The drawing centers positions before Float32 conversion and restores the translation on the mesh. Call `globe.recolor({range, palette})` to change the scale, then remove and dispose the drawing when finished.

The experimental KTMF v1 file stores one triangle mesh and named piecewise linear scalar fields. Keep calculation settings and the meaning of each field separately. The replay demo expects the sphere study's geometry and field names. See the [binary layout](mesh-fields/index.ts) and [round-trip checks](../test/kit/mesh-fields.test.mjs).

## Draw a Hopf fiber

```ts
import { hopfCircle, Vec3 } from 'kit/math'
import { tube } from 'kit/three'

const fiber = hopfCircle(new Vec3(1, 0, 0))
const strand = tube(fiber, {
  closed: true,
  radius: u => 0.03 * fiber.magnification(u),
})
scene.add(strand)
```

`hopfCircle` takes a unit point on the base sphere. The result is a space curve with `center`, `axis` and `radius`. Its parameter is the central angle in the projected circle, from 0 to $2\pi$. The north fiber projects to a line, so requesting it raises an `EvaluationError` of kind `outside`. See [the derivation](../docs/library/hopf-links.md) for the phase convention.

Any `tube` can take a scalar radius or a function of the curve parameter. The function is sampled on construction and on each `update`. Sampled radii must be positive and finite and agree at a closed seam. The normals account for the slope of the radius.

## Change the shading

Pass a [cartoon material](three/cartoon.ts) to a tube, sheet or other smooth mesh. Set `material.side` to `DoubleSide` for a sheet viewed from both sides. The material uses the mesh normals in view space. It needs no lights or environment.

```ts
import { cartoon } from 'kit/three'

const ink = cartoon('#2599aa')
const original = strand.material
strand.material = ink
// To restore the original finish and release the illustration material
strand.material = original
ink.dispose()
```

Try **C** in **hopf-links**. The demo keeps both materials available and switches off the studio and floor for Cartoon.

## Draw a grid on a tube

The tube supplies normalized UVs. The first coordinate follows the curve parameter. The second measures turns around its cross-section. Use whole numbers of cells to match both seams on a closed tube.

```ts
import { gridInk } from 'kit/three'
import { uniform, uv, vec2 } from 'three-study/tsl'

const strength = uniform(0.32)
const lines = gridInk(uv().mul(vec2(60, 8)), 1.25)
const finish = cartoon('#2599aa')
finish.colorNode = finish.colorNode.mul(lines.mul(strength).oneMinus())
```

The width is in framebuffer pixels. Change `strength.value` and redraw to adjust the ink. The [Hopf illustration](../demos/hopf-links/sculpture.ts) uses the same mask on the physical material's base color so specular highlights pass over the lines.

## Work with buffers

```ts
import { patchInto, R3, sampleInto, Vec3 } from 'kit/math'

const X = patchInto(saddle.domain, R3, (out, u, v) => {
  out.x = u
  out.y = v
  out.z = u * v
})

const storage = new Float64Array(8)
X.evaluateInto(Vec3.view(storage, 2), 1, 0.5) // writes indices 2 through 4
const positions = new Float32Array(6 * 3)
const mask = new Uint8Array(6)
const result = sampleInto(X, plan, positions, mask)
```

- `evaluate` returns an independent point. `Vec2.view` and `Vec3.view` borrow a range of a double array. Arithmetic returns a new point. Assigning a coordinate writes through the view.
- `patchInto` writers must fill all components and release the borrowed view after each call. The sampler reuses one point per pass. `sampleInto` reuses both output buffers. Earlier results referring to those buffers see the new values.
- Counts are samples, including both ends. A grid of `[nu,nv]` has `nu*nv` points. The point at `plan.coordinate(i,j)` has index `i + nu*j`. Positions are packed point by point, with `u` varying fastest. `sample` uses doubles.
- `valid[k] === 0` means omit that point and incident cells. The stored coordinates are finite zeros. Inspect `issues.get(k)` for the failure. A float32 conversion can overflow even if the mathematical value is finite. Unrelated exceptions propagate.
- These tuple curves have two or three coordinates. A rectangular chart has no automatic seam identification or chart transitions. For derivatives, define a [formula](math/functions/README.md#define-a-piece-once) or supply a differentiable numerical map.

## Check a change

The [presentation checks](../docs/library/presentation.md#verification) include commands to regenerate both saved examples, browser tests for batched edits and a separate WebGPU comparison. The Node suite does not run those browser pages.

Run `npm run check:kit` for TypeScript and import boundaries, then `npm run test:kit` for the calculations and an in-memory Vite build. To exercise the browser and worker, run `npm run dev` and open `/test/kit/browser/` on that server. The test compares both results against known coordinates. No gallery entry is created.

For [rendering and layout checks](../docs/library/presentation.md#rendering-performance-and-responsive-layouts), open `/test/kit/browser/performance.html` in a foreground WebGPU tab for about 34 seconds. Then open `/test/kit/browser/layout.html` to check six studies at three sizes and inspect individual previews. Open `/test/kit/browser/visual.html` to [compare sphere PNGs against the saved fields](../docs/library/presentation.md#sphere-image-comparison).

Open `/test/kit/browser/three-visual.html` in a WebGPU browser to [check six fixed Three.js views](../docs/library/presentation.md#threejs-fixed-views) of sphere fields, the catenoid and saddle contours.

### Portable imports

Run `node scripts/check-kit-imports.mjs` from the repository root to check source dependencies alone. It runs as part of `npm run check:kit`. The [checker](../scripts/check-kit-imports.mjs) reads TypeScript syntax, including re-exports, type-only dependencies and dynamic imports. Use literal paths. Node file access, browser controls and drawing code belong in the application or a rendering adapter.

| Source                                            | Allowed dependencies                                                                                                                                                                                                    |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `kit/math`                                        | Relative TypeScript files under math. The four sampling files below depend only on one another.                                                                                                                         |
| `kit/mesh-fields`, `kit/paths`, `kit/interactive` | Relative TypeScript files within the same module. Each can be used alone.                                                                                                                                               |
| `kit/mesh`                                        | Its own relative TypeScript files, and the public `kit/mesh-fields`, `kit/math`, `kit/math/problems` and `kit/math/discrete` entries. Nothing it depends on may import it back, so a saved mesh opens without a solver. |
| `kit/geometry`                                    | Its own relative TypeScript files, the public `kit/paths` and `kit/mesh-fields` entries, and relative imports of `math/domain.ts`, `maps.ts`, `sampling.ts` and `values.ts` under `kit/math`.                           |

Run `node --test test/kit/imports.test.mjs` to exercise the rules in temporary directories. The [replay build tests](../test/kit/build.test.mjs) separately inspect emitted modules. For example, the saved sphere uses mesh clipping while its bundle excludes the math library. When adding a portable module, update the checker, [TypeScript include list](tsconfig.json), public exports and tests together.

### Document a new operation

- Add a task or update its row in the [example index](#find-a-working-example). Link the module guide and a small runnable example using public imports.
- In the module guide, state the mathematical problem, coordinate and shape conventions, assumptions, defaults and what a successful result establishes. Include one case where the method can mislead or fail.
- Put a reproducible check beside the example. Give the run command, an expected result and an independent check such as an exact solution, conservation law or refinement comparison. Run the example tests separately from `npm run test:kit`.
- Link the study and its tests in the [study inventory](../docs/library/studies.md). Keep open questions visible there. For a new sketch, include the gallery name and a control to try.

The storage, interval and map patterns adapt `math-lib@f865b37`, especially `spaces/real.ts`, `domains/interval.ts` and `maps/{curve,surface,vector-field}.ts`. Tests adapt the corresponding domain, space and map cases. [The associate-family comparison](../test/kit/associate.test.mjs) uses the original illustration's equation and checks its lifted waist independently. No sibling checkout is required.
