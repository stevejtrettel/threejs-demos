# Motion

Metrics, geodesics and Hamiltonian mechanics in any dimension and signature. Import from `kit/math/motion`.

A double pendulum is the motion of two points in the plane. Write down where they are and how high they are:

```ts
import { record } from 'kit/math'
import { formula, scalar, space } from 'kit/math/functions'
import { gauss4, mechanicalSystem, pullback } from 'kit/math/motion'

const angles = space('angles from vertical', 2)
const bobs = formula(angles, space('positions', 4), (a, b) => {
  const x = a.sin()
  const y = a.cos().mul(-1)
  return [x, y, x.add(b.sin()), y.sub(b.cos())]
})
const height = scalar(angles, (a, b) => a.cos().mul(-2).sub(b.cos()))

const pendulum = mechanicalSystem(pullback(bobs), height)
const release = pendulum.state([2, -0.5], [0, 0]) // two angles, and their velocities
const run = record(gauss4(pendulum, { step: 0.05 }), release, { from: 0, to: 100 })

run.kind // 'complete'
const [a, b] = run.trajectory!.evaluate(12.34) // the angles at time 12.34
pendulum.energy(run.y) - pendulum.energy(release) // below 1e-4 in size
```

The mass matrix is the Euclidean metric pulled back by `bobs`. The second argument is the potential energy. Here masses and gravity are 1. In general, scale each position by √m, and use the sum of m g × height for the energy. All derivatives are exact.

Formulas are built from the [operations on expressions](../functions/README.md#what-can-be-composed) (`x.add(y)`, `x.mul(2)`, `x.sqrt()` and so on), not from JavaScript's `+` and `*`. A helper that takes them has parameters of type `Expr`, from `kit/math/functions`.

## Metrics and geodesics

```ts
import { diagonal, metricOn } from 'kit/math/motion'

const half = space('upper half space', 3)
const hyperbolic = metricOn(half, (x, y, z) => {
  const scale = z.square().reciprocal()
  return diagonal(scale, scale, scale) // or a symmetric matrix, with numbers or expressions
})

const g = hyperbolic.at([0, 0, 2])
g.inner([1, 0, 0], [1, 0, 0]) // 0.25
g.lower([1, 0, 0]) // the covector [0.25, 0, 0]
g.raise([1, 0, 0]) // the vector [4, 0, 0]
hyperbolic.gradient(scalar(half, (x, y, z) => z.log()))([0, 0, 2]) // [0, 0, 2]

const ray = hyperbolic.geodesic([0, 0, 1], [1, 0, 0], 3)
ray.evaluate(3) // the point [tanh 3, 0, 1/cosh 3]
ray.at(3) // the point and the velocity
```

A geodesic is a curve, so it can be drawn. For a metric pulled back by a surface X, `lift(X, ray)` is the geodesic in space. Metrics on surfaces from `kit/math` have the same `at` and `geodesic`, and add [launch by angle, transport and focal points](../../guides.md#measure-a-path-transport-a-direction-and-draw-a-geodesic).

- `geodesic(point, velocity, to)` runs over the affine parameter from 0 to `to`, which may be negative. The velocity keeps its length, so a unit vector gives arc length and a null vector gives light.
- `metricOn` also takes the whole matrix, as rows: `metricOn(half, (x, y, z) => [[a, b, 0], [b, c, 0], [0, 0, d]])`.
- `pullback(X)` is the metric induced by a map X into Euclidean space. `pullback(X, h)` pulls back a metric h on the target of X. With X a change of coordinates, that is the same metric in another chart.
- Signature is free, and so are null coordinates. The metric only has to be invertible. Where it is degenerate up to rounding, `raise`, `gradient` and `geodesic` throw.

- Options are `tolerance` (default 10⁻¹⁰), `maxStep`, `maxSteps` (default 10,000) and `events`. The solver is DOP853.

**A geodesic can stop early.** `ray.kind` is `'complete'` at the requested end, and also at a terminal event, which is then `ray.endedBy`. Where the coordinates break down it is `'partial'`, and `ray.reason` is `'stepTooSmall'`, `'tooManyRejections'` or `'tooManySteps'`. `requireComplete(ray)` returns a complete one and throws for any other. In every case `ray.t` is the parameter reached, and `ray.at(s)` works up to there. The one exception is a point so close to the edge that rounding destroys the velocity. Then `at` throws, and `ray.trajectory.evaluate(s)` still gives the position and momenta. A single coordinate patch is all this module knows about. It never changes charts, so end a geodesic before the edge of its patch with an event:

```ts
const stopped = hyperbolic.geodesic([0, 0, 1], [1, 0, 0], 3, {
  // An event is a zero of g(s, state). The state lists the point, then g(v, ·).
  events: [{ name: 'floor', g: (_s, state) => state[2]! - 0.5, terminal: true }],
})
stopped.t // arcosh 2 ≈ 1.317
```

## Hamiltonian systems

Every system has one state layout: **[q¹ … qⁿ, p₁ … pₙ], positions, then momenta.** Solvers, recorded trajectories and events all see this.

**A velocity is not a momentum.** Nothing can detect one used as the other. Start from a velocity with `system.state(q, v)`, and read one back with `metric.at(q).raise(p)`.

- `mechanicalSystem(metric, V)` has H = ½ g⁻¹(p, p) + V(q). Leave V out for geodesics.
- `hamiltonianSystem(H)` takes any scalar formula H on a space of 2n coordinates.

```ts
import { hamiltonianSystem, verlet } from 'kit/math/motion'

const phase = space('x, y, and momenta', 4)
const kepler = hamiltonianSystem(
  scalar(phase, (x, y, px, py) => {
    const kinetic = px.square().add(py.square()).mul(0.5)
    return kinetic.sub(x.square().add(y.square()).sqrt().reciprocal())
  }),
)
const orbit = record(verlet(kepler, { step: 0.01 }), [1, 0, 0, 1.2], { from: 0, to: 1000 })
```

`system.energy(state)` evaluates H. `system.field` is the vector field as a differentiable map, so [`flow(system.field, …)`](../functions/README.md#differentiate-an-ode-flow) gives variations, Jacobi fields and shooting.

## Running and reading a system

`record(method, start, { from, to, events, sampleAt })` integrates and keeps the whole path. `integrate` takes the same arguments and keeps only the end and the samples. Both come from `kit/math`.

| Result            | Meaning                                                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------------------- |
| `kind`, `reason`  | `'complete'` at `to` or at a terminal event. Otherwise `'partial'` or `'failed'`, with the reason                 |
| `endedBy`         | The terminal event, if one ended the run                                                                          |
| `t`, `y`          | The last time and state                                                                                           |
| `trajectory`      | `trajectory.evaluate(t)` is the state at any time up to `t`. Only from `record`, and absent if no step was taken. |
| `times`, `values` | States at the times in `sampleAt`, one after another                                                              |
| `events`          | Every crossing found, each with its `name`, `t`, `y` and `direction`                                              |

An event `{ name, g, direction?, terminal? }` finds where g(t, state) changes sign. `direction: 1` keeps only increasing crossings, and `terminal: true` stops there. A zero at the start does not count.

```ts
const upward = {
  name: 'upward',
  g: (_t: number, state: Float64Array) => state[1]!,
  direction: 1 as const,
}
const laps = record(verlet(kepler, { step: 0.01 }), [1, 0, 0, 1.2], {
  from: 0,
  to: 50,
  events: [upward],
})
laps.events.map(event => event.t) // one time per orbit
```

## Which method?

| Method                                               | Use it for                                                                     | Order |
| ---------------------------------------------------- | ------------------------------------------------------------------------------ | ----- |
| `new Dop853(system, { rtol, atol })` from `kit/math` | Accurate positions. The usual choice. Its energy error grows slowly with time. | 8     |
| `verlet(system, { step })`                           | Long runs with H = T(p) + V(q). Three evaluations per step.                    | 2     |
| `midpoint(system, { step })`                         | Long runs with any H, at low cost                                              | 2     |
| `gauss4(system, { step })`                           | Long runs with any H                                                           | 4     |

The last three are symplectic and reversible. Their energy error stays bounded instead of growing. That does not make them more accurate. For the double pendulum above, the largest energy error in the first and last fifth of a run to time 1000 was

| Method                    | First fifth | Last fifth | Evaluations per unit time |
| ------------------------- | ----------: | ---------: | ------------------------: |
| `gauss4`, step 0.05       |    5 × 10⁻⁵ |   5 × 10⁻⁵ |                       434 |
| `gauss4`, step 0.025      |    3 × 10⁻⁶ |   3 × 10⁻⁶ |                       748 |
| `midpoint`, step 0.02     |    3 × 10⁻³ |   3 × 10⁻³ |                       522 |
| `Dop853`, tolerance 10⁻⁶  |    2 × 10⁻⁴ |   6 × 10⁻⁴ |                        53 |
| `Dop853`, tolerance 10⁻⁸  |    2 × 10⁻⁷ |   5 × 10⁻⁶ |                        88 |
| `Dop853`, tolerance 10⁻¹⁰ |    7 × 10⁻⁹ |   2 × 10⁻⁸ |                       153 |

So for a complicated H, a symplectic method pays off only over very long times. `verlet` is cheap enough to pay off sooner.

A fixed step stays fixed, except that the last one is shortened to end exactly at `to`. To choose it, halve it and compare. Between steps, values come from a cubic with error of order step⁴, which can hide how well a method keeps its invariants. Measure those at multiples of the step. An implicit step that cannot be solved ends the run with status `'nonFinite'`. Use a smaller step.

## Black holes

`staticSpacetime(N², h)` is ds² = −N² dt² + h, for a Riemannian metric h on space and a scalar formula N² (not N). Units have G = c = 1.

```ts
import { staticSpacetime } from 'kit/math/motion'

const mass = 1
const equator = space('r, phi', 2)
const lapseSquared = scalar(equator, (r, phi) =>
  r
    .reciprocal()
    .mul(-2 * mass)
    .add(1),
)
const hole = staticSpacetime(
  lapseSquared,
  metricOn(equator, (r, phi) => diagonal(r.div(r.sub(2 * mass)), r.square())),
)

const start = [20, 0] // r and phi
const [dt, dr, dphi] = hole.light(start, [-1, 0.02]) // null, to the future, over (dr, dphi) = (−1, 0.02)

// Where is the light at time t = 40? Divide by dt to move at one unit of time per unit of length.
const path = hole.optical.geodesic(start, [dr! / dt!, dphi! / dt!], 40)
path.at(40).point // [r, phi]

// The same ray in spacetime, by affine parameter.
const photon = hole.metric.geodesic([0, ...start], [dt!, dr!, dphi!], 40)
photon.at(40).point // [t, r, phi]
```

- `hole.metric` is the spacetime metric, in coordinates (t, x¹ … xⁿ). Its signature is (−, +, …, +).
- `hole.optical` is h/N² on space. Its geodesics are the paths of light, and arc length along them is the time t. It is defined only outside a horizon.
- These coordinates end at a horizon, which light needs infinite t to reach. End such rays with an event just outside. To cross a horizon, write the metric in coordinates that do, such as Eddington–Finkelstein, with `metricOn`.

## Examples and tests

The [tests](../../../test/kit/motion.test.mjs) compare with great circles, hyperbolic semicircles, the series for light bending, and free fall through a horizon. Demos: [light near a black hole](../../../demos/black-hole-rays/model.ts) and [double pendulums by three methods](../../../demos/double-pendulum-methods/model.ts).
