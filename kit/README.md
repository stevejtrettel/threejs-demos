# A surface, a curve and their samples

This is the working part of the [library design](../docs/library/README.md). The mathematics runs in Node, in a Vite page and in a module worker. Use the repository's existing install, or run `npm ci` from the root on a fresh checkout. The math examples were tested on Node 22.18.0 and 26.13.1.

See [Functions and automatic differentiation](math/functions/README.md) for the native map API, jets, pullbacks and generated mesh energies.

See [Local solutions and monodromy](math/continuation/README.md) for implicit families, complex branches, path lifting and permutation actions.

## Draw the same path in two spaces

```ts
import { surface, curve, lift, grid, sample } from 'kit/math'

const saddle = surface([-2, 2], [-1, 1], (u, v) => [u, v, u*v])
const plane = surface(saddle.domain, (u, v) => [u, v, 0])
const diagonal = curve([-1, 1], t => [t, t])

const a = lift(plane, diagonal)
const b = lift(saddle, diagonal)

a.evaluate(0.5)  // (0.5, 0.5, 0)
b.evaluate(0.5)  // (0.5, 0.5, 0.25)

const plan = grid(saddle.domain, { samples: [3, 2] })
const { values, valid, issues } = sample(saddle, plan)
```

The diagonal is an ordinary curve in coordinates. A lift evaluates its point on the chosen surface at the same parameter. Use `chartCurve(range, saddle.domain, rule)` when the coordinates belong to a specific chart. A different chart with identical bounds will then be rejected. Share the domain object between related surfaces.

The [saddle fixture](../test/kit/saddle.ts) runs against the actual public export. From the repository root, inspect its point and the six samples with

```sh
node --input-type=module -e "import {point,data} from './test/kit/saddle.ts'; console.log(point, data.values)"
```

## Launch geodesics from a guide

On the graph $z=uv$ use the analytic first and second partials to supply the metric, connection and curvature. Seed a stripe at one third of the arc length of the left edge and carry a direction there from the beginning of the edge.

```ts
import { chart, graphFrame, parallelGuide, geodesic } from 'kit/math'

const bounds = chart([-2, 2], [-1, 1])
const field = (u: number, v: number) => graphFrame(v, u, 0, 1, 0)
const guide = parallelGuide(field, bounds.v, t => ({
  point: [-2, t], velocity: [0, 1],
}))
const seed = guide.atDistance(guide.length / 3)
const angle = seed.turn
const ray = geodesic(field, seed.point, angle, 10, {
  bounds, jacobi: [Math.sin(seed.tangent - angle), 0],
})
const [u, v, theta, j, dj] = ray.trajectory.evaluate(ray.length / 2)
```

The field must extend past the visible rectangle so that internal Runge–Kutta stages can bracket an edge crossing. Directions use an oriented orthonormal frame starting along $X_u$. For an arbitrary immersion, return `surfaceGeometry({ u, v, uu, uv, vv })` with the five derivative triples. For a fan use one launch point, vary the angle, and omit `jacobi`. Distances and focusing events belong to the recorded solution. See the [interactive board](../demos/geodesic-boards/model.ts), [conventions](../docs/library/boards-and-tori.md) and [checks](../test/kit/geodesics.test.mjs).

## Solve an ODE and find crossings

For $x''=-x$, start at rest at $x=1$. Request the state at integer times and find every crossing of $x=0$ along the way.

```ts
import { Dop853, solve } from 'kit/math'

const oscillator = new Dop853({
  dimension: 2,
  rhs(_t, y, out) {
    out[0] = y[1]!
    out[1] = -y[0]!
  },
}, { rtol: 1e-12, atol: 1e-12 })

const run = solve(oscillator, [1, 0], {
  from: 0,
  to: 2 * Math.PI,
  sampleAt: [0, 1, 2, 3, 4, 5, 6],
  events: [{
    name: 'axis',
    g: (_t, y) => y[0]!,
    slope: (_t, y) => y[1]!,
  }],
})

if (run.status !== 'ok') throw new Error(run.status)
const crossings = run.events.map(e => [e.t, e.direction]) // [π/2, −1], [3π/2, +1]
```

The [executable example](../test/kit/types/oscillator.ts) uses the same two state coordinates throughout. At `run.times[i]` the position and velocity are `run.values[2*i]` and `run.values[2*i+1]`. The final state `run.y` is at `run.t`, here $2\pi$. Each event has its own time and state. Omitting `sampleAt` keeps just the final state and any events.

Use `direction: 1` or `-1` on an event to select rising or falling crossings along the direction of travel. Set `terminal: true` to end the result at that event. See [the solver notes](../docs/library/ode.md) for partial results, accuracy, licensing and the comparison with `choreographies`.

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

const [u, v] = shapeDisk(.25, .35)
const initial = freeFallStart(u, v)
const energy = equalMassGravity.energy(initial) // −1
```

The base endpoints are at $(-1/2,0)$ and $(1/2,0)$ before centering and rescaling. The third vertex is $(.25,.35)$. Use `thirdVertex(u,v)` to recover it. The [atlas](../docs/library/falling-triangles.md) shows how relabeling changes the map colors.

## Refine a generated family

Use `refine` when generating one member of a family is expensive, or when the amount of detail varies sharply. For example, take six turns of a spiral. Keep the chords short on the outside and guard against skipping a whole turn on the inside.

```ts
import { curve, refine } from 'kit/math'

const spiral = curve([0, 1], t => [t*Math.cos(12*Math.PI*t), t*Math.sin(12*Math.PI*t)])
const result = refine([0, 1], t => spiral.evaluate(t), {
  intervals: 8,
  maxSamples: 1024,
  score(p, q, a, b) {
    const chord = Math.hypot(p.x-q.x, p.y-q.y)
    return Math.max(chord / 0.05, (b-a) * 48)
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
trace.update(lift(saddle, curve([-1, 1], t => [t, -t])))
```

Both drawings are Three.js meshes. Remove them from the scene and call `patch.dispose()` and `trace.dispose()` when finished. Each owns its geometry and default material. Pass `{ material }` to borrow a material that you manage.

- `sheet` samples once. `samples` counts vertices along each axis and `grid` counts visible cells. The default finish uses normalized chart UVs. For custom node materials, `gridInk(cells, width)` gives a TSL mask with width in screen pixels. The demo uses the original $(x,y)$ so the lines stay straight on a disk parameterized by a square. Cells touching invalid samples are omitted. Inspect `patch.issues` and `patch.plan` to locate them.
- `tube` samples uniformly in the curve parameter. `segments` counts steps along the path and `sides` counts edges around the circular cross section. Ends are open. Use `closed: true` for a loop with coincident endpoints. Parallel transport keeps the frame defined through straight sections. Duplicate adjacent samples and undefined tangents raise an error before the buffers change.
- Updates are explicit. The [proposed parameter graph](../docs/library/parameters.md) and shared studio remain future work.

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
  out.z = u*v
})

const storage = new Float64Array(8)
X.evaluateInto(Vec3.view(storage, 2), 1, 0.5) // writes indices 2 through 4
const positions = new Float32Array(6*3)
const mask = new Uint8Array(6)
const result = sampleInto(X, plan, positions, mask)
```

- `evaluate` returns an independent point. `Vec2.view` and `Vec3.view` borrow a range of a double array. Arithmetic returns a new point. Assigning a coordinate writes through the view.
- `patchInto` writers must fill all components and release the borrowed view after each call. The sampler reuses one point per pass. `sampleInto` reuses both output buffers. Earlier results referring to those buffers see the new values.
- Counts are samples, including both ends. A grid of `[nu,nv]` has `nu*nv` points. The point at `plan.coordinate(i,j)` has index `i + nu*j`. Positions are packed point by point, with `u` varying fastest. `sample` uses doubles.
- `valid[k] === 0` means omit that point and incident cells. The stored coordinates are finite zeros. Inspect `issues.get(k)` for the failure. A float32 conversion can overflow even if the mathematical value is finite. Unrelated exceptions propagate.
- This slice supports bounded, unjoined rectangles and two- or three-coordinate tuple curves. Periodic charts, derivatives and live parameters remain in the [design](../docs/library/core/README.md).

## Check a change

Run `npm run check:kit` for TypeScript and import boundaries, then `npm run test:kit` for the calculations and an in-memory Vite build. To exercise the browser and worker, run `npm run dev` and open `/test/kit/browser/` on that server. The test compares both results against known coordinates. No gallery entry is created.

The storage, interval and map patterns adapt `math-lib@f865b37`, especially `spaces/real.ts`, `domains/interval.ts` and `maps/{curve,surface,vector-field}.ts`. Tests adapt the corresponding domain, space and map cases. [The associate-family comparison](../test/kit/associate.test.mjs) uses the original illustration's equation and checks its lifted waist independently. No sibling checkout is required.
