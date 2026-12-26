# Functions and automatic differentiation

Import from `kit/math/functions`. This first implementation uses real coordinates, Float64 buffers and pure TypeScript. No external AD runtime is required. The [public tests](../../../test/kit/functions.test.mjs) exercise the examples and the [design notes](../../../docs/library/function-design.md) explain the tradeoffs.

[Local solutions and monodromy](../continuation/README.md) adds branch-dependent numerical maps and holomorphic inverse jets.

**[Authoring across eleven examples](../../../docs/library/authoring-functions.md)** · Run `node experiments/math/authoring/run.mjs` for formulas, Kepler motion, a fifth maximum, an elliptic sensor, a stable-norm polygon, linkage branches, complex roots and a mesh.

## Define a piece once

```ts
import { chart, grid, sample, surfaceGeometry } from 'kit/math'
import {
  real,
  space,
  formula,
  scalar,
  compose,
  evaluate,
  linearize,
  jet,
  differential,
  surfaceFromFormula,
} from 'kit/math/functions'

const uv = space('saddle coordinates', 2)
const xyz = space('position', 3)
const X = formula(uv, xyz, (u, v) => [u, v, u.mul(v)])
const c = formula(real, uv, t => [t, t.square()])
const Y = compose(X, c)
const height = scalar(xyz, (_x, _y, z) => z)

evaluate(Y, [2]) // [2,4,8]
evaluate(differential(compose(height, X)), [2, 4]) // [4,2]

const L = linearize(X, [2, 4])
L.push([1, 4]) // [1,4,12]
L.pull([0, 0, 1]) // [4,2]

const j = jet(Y, [2], 3)
j.value // [2,4,8]
j.coefficient(2) // [0,1,6]
j.partial(2) // [0,2,12]
j.atOffset([1]) // [3,9,27]

const D = chart([-2, 2], [-4, 4])
const patch = surfaceFromFormula(D, X)
const data = sample(patch, grid(D, { samples: [81, 81] }))
const K = surfaceGeometry(patch.partials(0, 0)).K // -1
```

The formula lives in a coordinate space. The surface adapter restricts sampling and partials to the chart D. It computes second derivatives only when requested. A value can exist where derivatives fail, for example the square root at zero.

Use the same space object at a join. Two named planes of dimension two may mean different things. Insert the coordinate change explicitly. The package checks space identity when composing or stacking maps and dimensions at buffer boundaries. The caller is responsible for the basis of a raw seed.

## Points, tangents and covectors

For a question at one point, keep the point with its vectors and covectors. On the saddle $X(u,v)=(u,v,uv)$, what is the instantaneous rate of change of height in direction $(3,-1)$ at $(1,2)$?

```ts
import { inducedMetric } from 'kit/math'
import {
  chartOn,
  covector,
  formula,
  linearizeAt,
  metricAt,
  pair,
  space,
  surfaceFromFormula,
  tangent,
  velocityAt,
} from 'kit/math/functions'

const uv = space('saddle coordinates', 2)
const xyz = space('ambient', 3)
const D = chartOn(uv, [-2, 2], [-2, 2])
const X = formula(uv, xyz, (u, v) => [u, v, u.mul(v)])
const p = D.point([1, 2])
const v = tangent(p, [3, -1])
const L = linearizeAt(X, p)
const dz = covector(L.value, [0, 0, 1])
const dh = L.pull(dz)

pair(dh, v) // 5
pair(dz, L.push(v)) // 5
```

Both readings use the same local calculation. The first pulls back the height covector. The second measures the height component of the ambient velocity. Neither needs a metric. To find the gradient, specify the geometry.

```ts
const g = inducedMetric(surfaceFromFormula(D, X))
const M = metricAt(g, p)
const gradient = M.raise(dh)
dh.components // [2, 1]
gradient.components // approximately [1/3, 1/6]
pair(M.lower(gradient), v) // approximately 5

const ray = g.geodesic([0, 0], Math.PI / 4, 0.5)
const w = velocityAt(ray.curve, 0.2)
const ambient = linearizeAt(X, w.at).push(w)
```

**Share point handles.** Use `p` as the base of every input vector and `L.value` as the base of every output covector. A fresh call to `D.point([1,2])` creates a distinct handle. Two sheets can have the same image. A fresh evaluation can also belong to a different branch. Use a transition map and its differential to move between coordinate systems. The [tests](../../../test/kit/based.test.mjs) check the transformation law $g_A=J^T g_B J$ in a skew chart.

**Where checks happen.** `point(space, coordinates)` checks dimension and finiteness. `D.point` also checks the rectangle. Several rectangles may use the same `uv`. A bare formula has no rectangular restriction. `evaluateAt(f,p)` checks the source convention and returns a point even for a value-only map. `linearizeAt(f,p)` requires a differential. Roles are checked by TypeScript and at runtime. Identity checks run when the points meet, including in `pair`, `push`, `pull`, `lower` and `raise`.

Points and components are immutable snapshots. These wrappers allocate. Use the buffer operations below for repeated numerical work. A checked call still performs the calculation requested by its underlying map. Reuse the returned linearization for several directions.

## What can be composed?

- `formula(source,target,build)` runs the builder once on symbolic inputs. Return an array. `scalar(source,build)` takes one scalar result. Use `add`, `sub`, `mul`, `div`, `square`, `sqrt`, `reciprocal`, `sin`, `cos`, `exp`, `log`, `y.atan2(x)`, `atan` and `x.constant(c)`. Numbers captured by a builder are fixed at construction. Pass changing parameters as coordinates. Loops over static indices work. JavaScript conditionals on symbolic values cannot express runtime branches.
- For an angle use `y.atan2(x)`, the angle of the point (x, y) in the argument order of `Math.atan2`. It works in all four quadrants and on the vertical axis, where `y.div(x).atan()` divides by zero. `y.atan()` is `y.atan2(1)`, for when the ratio is what you have. The value lies in [−π, π], with the branch cut along the negative x axis: it is π on the cut and just above it, and close to −π just below. (A height of negative zero counts as below and gives −π.) The derivative is (x dy − y dx)/(x² + y²), which has no jump there, so a derivative across the cut is right even though a difference of values is off by 2π. To follow an angle around the origin, add up its derivative or unwrap the values. The origin has no angle. Evaluating there throws an `EvaluationError`, as `log` does at zero.
- `compose(g,f)` evaluates f first. Two formulas yield a formula. A `NumericalMap` can provide ordinary arithmetic in `run(x,out)` and optionally supply its own `linearize(x)` returning a value, push and pull. Mixed composition uses these rules. See the [implicit Kepler solve](../../../experiments/math/autodiff/examples.ts). A missing rule makes linearization unavailable. Numerical maps can supply a Taylor rule through `pushJet`. Symbolic transforms require formulas.
- `stack(f,g,...)` concatenates formula outputs at a common input. `partial(f,i)` differentiates along zero-based coordinate i. `jacobian(f)` returns a formula with row-major output. `differential(f)` for a scalar field gives covector components. A metric is required to turn these into a gradient vector. `valueAndGradient(f)` packs the scalar followed by the same components.
- `action(f,'push')`, `action(f,'pull')` and `hessianAction(f)` are formulas accepting the point followed by the seed. The last computes the coordinate Hessian applied to a direction for a scalar f. Pass true as the third argument to action to return the value followed by the action, useful for variational equations. Action outputs have a separate coordinate space for their components. To perform arithmetic on those components, define the next formula on the action's own `target`. Direct composition with a map expecting the original point space now fails.
- `composeJets(outer,inner)` substitutes increments at exactly matching centers and keeps the lower order. Prefer `jet(compose(g,f),x,k)` when both definitions are available. For a multi-index α, coefficients are partials divided by the product of the component factorials. A partial beyond the computed order throws. No convergence radius is implied.

## Differentiate a map and keep composing

`partial(f, i)` returns a map on the original source with the original target. Formulas keep their symbolic graph. For a numerical map the value uses a push along coordinate i or a first-order series. A first-order rule alone gives a value-only derivative map. Further differentiation requires a Taylor rule on f. A k-jet of the derivative consumes order k+1.

For a one-dimensional source, shift the coefficients by one and multiply by the original degree before substituting the incoming jet. For several coordinates, extract the coefficient of t in f(X(u) + t eᵢ). This works even when X′(0) vanishes. The extra variable counts toward the jet budget.

The numerical partial's reusable linearization takes one full second jet and retains its required columns. Above the full-jet limit of 128 inputs, use `series(partial(f,i), x, v, k)` for directional work. The derived map then omits `linearize`. See the [moving maximum example](../../../docs/library/authoring-functions.md#differentiate-the-measurement-again).

## Taylor operations on formulas and numerical maps

- `jet(f,x,k)` returns the full expansion at x. The coordinate count per output is binomial(n+k,k) in n variables.
- `series(f,x,v,k)` expands f(x+tv) at t = 0. Each output has k+1 coefficients.
- `pushJet(f,input)` propagates a general input jet, including curvature and mixed terms. Its target must be f's source. The number of independent variables follows the input even across large intermediate spaces.
- `makeJet(source,target,point,k,coefficient)` constructs a snapshot. The callback returns an array of ordinary Taylor coefficients for one multi-index, including the value at the all-zero index. See [two displacements of a mesh](../../../docs/library/authoring-functions.md#many-inputs-few-directions).

A numerical rule `pushJet(input)` must preserve the input source, center and order and return the declared target. Value-only maps supply order zero. A linearization supplies first order. Higher requests fail if a required Taylor rule is missing. Solver-specific rules can impose stricter order limits. See the [mixed composition tests](../../../test/kit/mixed-jets.test.mjs).

## Differentiate an ODE flow

Give `flow` a differentiable vector field. The default input is the initial state. For a family of initial conditions pass a map from shooting coordinates into the state space.

```ts
import { flow, formula, linearize, real, scalar, space } from 'kit/math/functions'

const phase = space('position and velocity', 2)
const oscillator = formula(phase, phase, (x, v) => [v, x.mul(-1)])
const initial = formula(real, phase, speed => [0, speed])
const orbit = flow(oscillator, { initial, hmax: 0.2 })

const quarter = orbit.atTime(Math.PI / 2)
const L = linearize(quarter, [2])
L.value // approximately [2, 0]
L.push([1]) // approximately [1, 0]
L.pull([1, 0]) // approximately [1]

const axis = scalar(phase, x => x)
const next = orbit.atEvent(axis, { to: 8, direction: 1 })
const shot = next.shoot([2], { record: true })
shot.t // approximately 2π
shot.jacobian.get(1, 0) // derivative of the return speed, approximately 1
shot.timeGradient[0] // approximately 0 for a harmonic oscillator
const path = shot.trajectory
const hit = shot.crossing // detection bracket, direction, occurrence and start value
```

The endpoint is a numerical map into the state space. Compose with a readout to get a return map in section coordinates. For Newton shooting solve P(z) − z = 0 using DP − I. Follow the [periodic orbit walkthrough](../../../docs/library/shooting.md) or compare the [torus and van der Pol examples](../../../experiments/math/flows/examples.ts).

| Request                                       | Work and result                                                                                                                                                                                  |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `evaluate(next, x)`                           | Integrate the state and return the endpoint.                                                                                                                                                     |
| `next.record(x)`                              | Integrate the state with dense output for playback. A zero duration has no trajectory.                                                                                                           |
| `next.shoot(x)`                               | Integrate the state and all input variations together. Return the endpoint `value`, `jacobian`, time `t`, `timeGradient`, section `slope` and DOP853 `stats`.                                    |
| `next.shoot(x, { record: true })`             | Also retain the physical trajectory of this shot. Dense storage includes the variations, so budget for n(1+k) coordinates per step. A zero duration has no trajectory.                           |
| `next.shootDirection(x, v)`                   | Integrate the state and one variation along the input direction v. Return `fixedVariation`, `timeVariation` and `endpointVariation` alongside the value, time, crossing evidence and statistics. |
| `next.shootDirection(x, v, { record: true })` | Also expose the physical path and the fixed-time variation over the same accepted steps, using 2n integrated coordinates.                                                                        |
| `linearize(next, x)`                          | One shot. Apply its stored matrix and transpose for subsequent pushes and pulls.                                                                                                                 |

The initial time `from` defaults to zero. Earlier final times integrate backward. An autonomous field uses the same space for its source and target. For explicit time dependence set `timeDependent: true` and use input coordinates [t, ...state]. The section can then use the same timed source or the state space. To differentiate a parameter in the field, include it as a state coordinate with zero derivative and set it in the initial map. Initial and final clock times are fixed for `atTime`.

### Record one direction

Choose a seed in the shooting coordinates, before the initial map. For the oscillator above, a unit increase in launch speed gives the following observations.

```ts
const one = next.shootDirection([2], [1], { record: true })
const y = one.trajectory?.evaluate(Math.PI / 2) // [2, 0]
const w = one.variationTrajectory?.evaluate(Math.PI / 2) // [1, 0]
one.fixedVariation // w(T), holding the final clock time fixed
one.timeVariation // dT along this seed
one.endpointVariation // w(T) + f(T,y(T)) dT
```

Even at the final time, `variationTrajectory.evaluate(one.t)` gives the fixed-time variation. At a fixed-time endpoint `timeVariation` is zero. Both trajectories are absent for zero duration. Their `byteLength` properties describe the same retained numeric storage, including the shared interpolation scratch. Count it once. Mutating the returned endpoint arrays leaves playback intact.

The direction is supplied before integration. The solver pushes it through the initial map once, then pushes one state variation per right-hand side evaluation. Its magnitude affects adaptive error control. Changing the seed can change the accepted steps and the detected event. Use a full shot when many directions or transpose actions must share a single linearization. For a one-dimensional source both approaches already carry just one variation. See the [measured Kepler comparison](../../../docs/library/shooting.md#one-direction-at-the-fifth-apocenter).

### What is differentiated?

For initial state y₀(z), integrate Y′ = Dᵧf(t,y) Y with Y(t₀) = Dy₀ at the initial time. This is [continuous forward sensitivity analysis](https://sundials.readthedocs.io/en/latest/cvodes/Mathematics_link.html). The adaptive step controller lies outside the differentiated equations. With n state coordinates and k input coordinates the augmented system has n(1+k) entries. A lower-dimensional initial map can substantially reduce work. Pulls use the dense forward result. Only first-order flow derivatives are available.

At a transverse crossing g(T,y(T,z)) = 0, the [return-map derivative](https://web.mat.upc.edu/antoni.guillamon/papers/PuigEtAl-IJBC2017.pdf#page=12) includes the change in observation time. With all quantities evaluated at the hit,

$$
D_z T = -\frac{D_y g\,Y}{\partial_t g + D_y g\, f},
\qquad
D_z y(T(z),z) = Y + f\,D_z T .
$$

The denominator is `shot.slope`, in increasing physical time. At fixed time `slope` is undefined and `timeGradient` is zero. At a section, derivatives throw if |slope| ≤ `minSlope` (zero by default). Choose a larger threshold in units of g per unit time near grazing. A small nonzero denominator can amplify trajectory errors.

### Which crossing?

The starting zero is skipped. `direction` is measured along travel. `occurrence` selects the kth detected match, default 1. Use an initial map on the section for return problems. The search horizon `to` is required. If the solver detects too few matches it throws. A step can also hide earlier roots and leave a later match looking valid.

For a section, `shot.crossing` reports the original search segment `bracket` in travel order, the observed `direction`, the filtered `occurrence`, and the signed `startValue`. The bracket need not isolate a unique zero. For fixed time, `crossing` is absent. The tag `derivative: 'local'` means the derivative follows the selected transverse zero. This convention also applies when you compose or linearize the map.

To interpret the result as the derivative of the kth mathematical crossing, establish that no earlier matches were missed and the selection stays stable under the perturbations of interest. In the [launch example](../../../test/kit/selection.test.mjs), the section along the flow is $(t-p)(t-1)(t-2)$. At $p=0$ the selected rising root is 2 and its local time derivative is zero. For small positive $p$ the first rising root is $p$. The first-return function jumps even with perfect detection.

For a figure about a derivative, share one recorded shot. Separate state-only and augmented integrations adapt differently. In the [three-zero example](../../../docs/library/review/probes.md#P1), one detects 0.5 and the other 0.3. Set `subdivisions: 16` in `atEvent` to inspect sixteen subintervals of each accepted step on the same interpolant. Both then detect 0.3. Independently reduce `hmax` and tighten tolerances to check the underlying trajectory. Agreement under refinement alone cannot prove detection completeness.

DOP853 controls all integrated components with scalar `rtol` and `atol` (both default 10⁻¹¹). A state-only replay and a shot can use different steps. Check the result by reducing `hmax` and tightening tolerances, especially around closely spaced events. See the [event detector limits](../../../docs/library/ode.md#which-events-can-we-find).

Run `node experiments/math/flows/run.mjs` for four examples and `node --test test/kit/flow.test.mjs experiments/math/flows/*.test.mjs` for the comparisons.

## Reuse work

| Workload                       | Prepare once                                          | Per evaluation                                                             |
| ------------------------------ | ----------------------------------------------------- | -------------------------------------------------------------------------- |
| Many positions                 | `const run = prepare(X)`                              | `run(x,out)`                                                               |
| Several directions per point   | `const at = prepareLinearization(X)`                  | `const L = at(x)`, then `L.push(v,out)` or `L.pull(w,out)`                 |
| Many expansions                | `const plan = taylor(X,k)`                            | `plan.at(x)` or `plan.run(x,out)`                                          |
| Indexed scalar energy as a map | `const f = elementEnergy(local,width,source,indices)` | `linearize(f,x).pull([1])` or `series(f,x,v,k)`                            |
| One input curve                | `const plan = taylor(X,k,'path')`                     | Give each input its own block of k+1 ordinary series coefficients.         |
| Indexed energies               | `const bind = elementSum(energy,width)`               | `const run = bind(x.length,indices)`, then `const total = run(x,gradient)` |

For `L = linearize(f, point)`, omit the output to obtain an owned result or pass a disjoint output view to `L.push(seed, out)` or `L.pull(seed, out)`. These checked actions reject overlapping byte ranges before writing. Adjacent views of the same buffer are fine. Raw kernels and custom rules rely on the caller to supply separate storage.

Use Float64Array for the prepared paths. A Taylor output contains one block per component. Read `plan.size` and `plan.slot(...alpha)` for the stride and offset. Each snapshot owns its results. Prepared scratch is local to one evaluator, so give simultaneous evaluations separate instances. For an indexed sum, width is the number of coordinates per vertex. Supply fixed Uint32Array connectivity and separate input and gradient buffers.

The default evaluator interprets a prepared graph. The fast timings in the [compiled study](../../../docs/library/compiled-autodiff.md) and [mesh study](../../../docs/library/mesh-autodiff.md) use generated modules. At build time write `emit(f)` or `emitElementSum(energy,width)` to an ES module and import the default export in place of `prepare(f)` or `elementSum(energy,width)`. Generate only from trusted formulas. Runtime compilation and Vite integration are outside this first release.

Both backends report nonfinite formula nodes as `EvaluationError` with the operation and input coordinates. For an indexed sum these are the coordinates of the offending element. This lets a solver reject an invalid trial during backtracking. Wrong buffer sizes and other programming errors still propagate. Regenerate previously emitted modules to get this behavior.

The current implementation has finite budgets for graph size, coefficient storage and composition. For large objectives exploit local structure. For one direction use an action or a path series. Domain checks catch nonfinite arithmetic but do not certify smoothness or conditioning.
