# Authoring functions, differentials and jets

[Runnable TypeScript examples](../../experiments/math/authoring/examples.ts) · [Numerical checks](../../experiments/math/authoring/examples.test.mjs) · [Core API](../../kit/math/functions/README.md) · [Continuation API](../../kit/math/continuation/README.md)

From the repository root run `node experiments/math/authoring/run.mjs`. It asks the same questions of eleven scalar maps and then compares two paths on the sphere. The examples below are working API calls. Imports for the studies use paths relative to the [example file](../../experiments/math/authoring/examples.ts).

## Start with the question

Suppose a colleague hands you a map f and a point x. You can ask for a value, one reusable linearization, a full local Taylor polynomial or an expansion along a chosen path.

```ts
import {
  real, space, scalar, formula, compose, evaluate, linearize,
  jet, series, pushJet, makeJet, elementEnergy, partial,
} from 'kit/math/functions'

const plane = space('parameters', 2)
const f = scalar(plane, (x,y) => x.mul(y).exp())
const x = [0, 0]

evaluate(f, x)                            // [1]
const L = linearize(f, x)
L.value                                   // [1]
L.push([1, 2])                            // [0]
L.pull([1])                               // [0, 0]

const J = jet(f, x, 4)
J.partial(1, 1)                           // [1]
J.partial(2, 2)                           // [2]
J.coefficient(2, 2)                       // [0.5]
J.atOffset([0.1, 0.2])                    // [1.0202]

const S = series(f, x, [1, 2], 4)
S.partial(2)                              // [4]
S.coefficient(2)                          // [2]
S.atOffset([0.1])                         // [1.0202]
```

The full jet has 15 coefficients per output. The directional series has five. Both include the value and both use ordinary Taylor coefficients. A partial multiplies by the factorial of **each** exponent. An offset is measured from the center. Evaluation of a truncated polynomial carries no error bound.

A scalar output has one coordinate. Its differential is the covector `L.pull([1])`. A scalar measurement on a vector output can use any covector w. Check that pairing w with `L.push(v)` agrees with pairing `L.pull(w)` with v. A gradient requires a metric.

**Choose one request for each calculation.** A linearization already has the value and can answer many pushes or pulls. A jet already contains lower derivatives. Separate calls to `evaluate`, `linearize` and `jet` can each start a fresh solver run. The example runner deliberately requests multiple views to compare them.

## Compose authored formulas

```ts
const uv = space('surface coordinates', 2)
const xyz = space('ambient point', 3)
const path = formula(real, uv, t => [t, t.square()])
const saddle = formula(uv, xyz, (u,v) => [u, v, u.mul(v)])
const height = scalar(xyz, (_x,_y,z) => z)
const h = compose(height, compose(saddle, path))

const D = linearize(h, [2])
D.value                                   // [8]
D.push([1])                               // [12]
D.pull([1])                               // [12]
jet(h, [2], 3).coefficient(2)             // [6]
```

Here h(t) = t³. Share the same intermediate space object at each join. Formula composition inlines the graph. For a derivative that should itself be a formula use `partial(f, axis)`, `differential(f)`, `jacobian(f)` or `hessianAction(f)`. For values at a particular point use the calls above. Symbolic transforms require formula graphs.

## Select an implicit solution

```ts
import { implicitFamily } from 'kit/math/continuation'

const residual = scalar(space('y,p', 2), (y,p) => y.square().sub(p))
const family = implicitFamily(real, real, residual)
const positive = family.branch([1], [1])
const negative = family.branch([-1], [1])

jet(positive.lift, [1], 4).coefficient(2) // [−1/8]
jet(negative.lift, [1], 4).coefficient(2) // [+1/8]

const u = scalar(real, t => t.square().add(1))
jet(compose(positive.lift, u), [0], 4).coefficient(4) // [−1/8]
```

This last calculation needs the quadratic input term even though u′(0) vanishes. A solver rule that only sees a direction loses that term. The core propagates the **entire input jet**. For an implicit system each total degree supplies new right-hand sides for the same factored linear system. The current dense implementation reevaluates the truncated residual once per degree. At a singular projection the ordinary inverse jet can fail even on a smooth solution curve.

### Orbit from a nonlinear solve

```ts
import { orbit, threeBody } from '../autodiff/examples.ts'

const E = jet(orbit, [0.5, 0.2], 4)
E.partial(1, 1)                           // mixed derivative of planar position
const field = threeBody([1,1,1])
const y = [-1,0, 1,0, 0,1, 0,0, 0,0, 0,0]
const v = [1,0, 0,0, 0,0, 0,0, 0,0, 0,0]
series(field, y, v, 4).partial(2)          // 12 output components
```

The Kepler map solves E − e sin E = M and then applies a position formula. The specialized primal solve selects E. Its existing first derivative is cheap. Higher orders come from the residual at that root. The three-body example differentiates the vector field at an instantaneous state. The next example differentiates a trajectory-dependent event.

### Integrate until the fifth maximum

```ts
import { fifthMaximum } from '../operators/maximum.ts'

const { peak, orbit: stoppedOrbit } = fifthMaximum()
const L = linearize(peak, [1.1])
L.value                                   // [40.267229, 1.172969]
L.push([1])                               // [168.204881, 10.798334]
L.pull([1, 0])                            // sensitivity of stop time alone
const J = jet(peak, [1.1], 4)
J.coefficient(2)                          // [661.980084, 59.831968]

const arc = stoppedOrbit.linearize(1.1)
arc.value(0.4)                            // state 40% of the way to the stop
arc.push(1)(0.4)                          // includes motion of observation time
```

The model starts a bound two-body orbit at periapsis with speed s. It detects the fifth positive-to-negative crossing of q·v. The coordinate output contains stop time and peak moment of inertia. The callable arc retains the trajectory and its first variation.

For orders 2 through 6 one DOP853 integration finds T and T′. A second integrates Taylor coefficients of the state in speed, scaling the vector field by 1 + hT′/T. This follows the first-order shift of the endpoint. A local bivariate expansion in speed and remaining time shift then solves the event condition coefficient by coefficient. At s = 1.1 the sixth-order height coefficient had relative error about 1.3 × 10⁻⁸ against the closed-form control, compared with 3.2 × 10⁻⁵ in a fixed-time trial. This is a check at one orbit. The derivative assumes a stable event count and transverse crossing. A finite search horizon can leave the event unresolved.

### Differentiate the measurement again

Vary the launch speed s and plot the fifth peak height H against its arrival time T. The slope of this curve is H′(s)/T′(s) wherever T′ is nonzero. This measures variation across orbits. The time derivative of height on an individual orbit vanishes at its maximum.

```ts
const rates = partial(peak, 0)             // s ↦ [T′(s), H′(s)]
const slope = compose(scalar(rates.target, (dt, dh) => dh!.div(dt!)), rates)
const change = partial(slope, 0)           // s ↦ d/ds (H′/T′)

const J = jet(slope, [1.1], 5)
J.value                                   // [0.06419750934]
J.partial(1)                              // [0.20611168131]
evaluate(change, [1.1])                   // same derivative, separate solve
```

The [runnable study](../../experiments/math/authoring/examples.ts) takes one derivative of the vector map so both components share the event search. The fifth-order jet of the ratio uses the sixth-order event jet, two DOP853 integrations in total. The [test](../../experiments/math/authoring/examples.test.mjs) compares every order with the independent expression 4s²/(27π√(2−s²)). At s = 1.1 the fifth derivative has relative error about 6.7 × 10⁻⁷. A sixth-order request for the ratio would exceed this event rule's limit.

### A PDE that returns a field

```ts
import { experiment } from '../operators/author.ts'

const { temperature, sensor, reading, grid } = experiment(16)
const T = temperature.linearize(0.4)
const u = T.value
u(0.3, 0.7)                               // field value
grid.spatial(u, 0.3, 0.7)                 // vary the probe location
T.push(1)(0.3, 0.7)                       // vary conductivity instead
T.pull(sensor.linearize(u).pull(1))       // adjoint applied to a sensor load

const J = jet(reading, [0.4], 4)
J.value                                   // [0.05433762]
J.partial(1)                              // [−0.01234820]
J.partial(2)                              // [0.00289147]
```

The existing operator study keeps callable fields and grid loads distinct. The sensor produces a coordinate map. Its Taylor rule evaluates the authored conductivity exp(pxy) at edge midpoints with a prepared path kernel. For fixed source, A₀uⱼ = −Σᵢ₌₁ʲ Aᵢuⱼ₋ᵢ. Reuse the base solver for one right-hand side per order. A fresh fourth-order sensor jet takes five linear solves. This differentiates the discrete PDE at a fixed grid and sensor. Spatial interpolation across cell boundaries has its own regularity.

### Finite estimates of the stable norm ball

```ts
import { polygon, innerArea } from '../operators/stable.ts'

const bounds = polygon(8).areas(0, 0)
const A = innerArea(8)
const J = jet(A, [0, 0], 6)
J.partial(2, 0)                           // [0.02562611567]
J.partial(1, 1)                           // approximately zero
```

Choose the local Markoff root, hold the marked slope fan fixed, then compose the trace recurrence and length formula with the chart. The full jet agrees with an independent calculation using implicit length equations. The derivatives describe the finite inner polygon. The floating-point outer construction supplies a value estimate. Neither estimate bounds derivatives of the limiting area.

### Branch-dependent linkage motion and complex monodromy

```ts
import { platformLoop } from '../linkages/platform.ts'
import { cover } from '../monodromy/cover.ts'

const P = platformLoop()
const joint = (i: number) => compose(P.height, P.matches[i]!.branch.lift)
const v = [0,0,0,0,1,0]
series(joint(0), P.lengths, v, 4).partial(1) // [−0.836086]
series(joint(2), P.lengths, v, 4).partial(1) // [+0.782483]
jet(joint(0), P.lengths, 2).partial(1,0,0,0,1,0) // legs 1 and 5

const C = cover(3)
const root = C.route([0,1]).arrival(0)
const z = jet(root.lift, [0,0], 4)
z.partial(1, 0)                            // [1/6, 0]
z.coefficient(2, 0)                        // [−√3/72, 0]
```

The branch chooses the local function. Reversing the two generator indices in this cubic changes the sign of the quadratic coefficient while preserving the first derivative. For high orders on a holomorphic scalar branch, `root.jet(k)` exploits holomorphicity and stores just k+1 complex coefficients. The general mixed-map route also works for a real-valued measurement of that root.

### Many inputs, few directions

```ts
import { triangleArea } from '../autodiff/mesh-energy.ts'
import { sphere as meshSphere } from '../../../demos/ddg/mesh.ts'

const { x, faces } = meshSphere(4)
const X = space('vertex positions', x.length)
const area = elementEnergy(triangleArea(), 3, X, faces)
const dA = linearize(area, x).pull([1])    // 7,686 components
const alongScale = series(area, x, x, 4)
alongScale.partial(2)                     // twice the area
```

The local formula has nine inputs. A linearization assembles the global gradient once. A directional expansion gathers only the requested coefficients per triangle. For a mixed second derivative on two displacements u and v, seed the two-dimensional plane explicitly.

```ts
const u = x.map((a,i) => i % 3 === 0 ? a : 0)
const v = x.map((a,i) => i % 3 === 1 ? a : 0)
const directions = space('displacements', 2)
const zero = new Float64Array(x.length)
const patch = makeJet(directions, X, [0,0], 2, (a,b) =>
  a+b === 0 ? x : a+b === 2 ? zero : a === 1 ? u : v)
pushJet(area, patch).partial(1,1)         // D²area(x)[u,v]
```

For repeated evaluations where the whole gradient is always needed, `elementSum` and `emitElementSum` retain their direct buffer interface.

### A curved input path

```ts
import { sphere } from '../spaces/examples.ts'

const S = sphere()
const p = S.W.point(0, Math.PI/6)
const v = p.tangent(1,1)
const line = series(S.bentHeight, p.xy, v.xy, 6)
const geodesic = S.bentRound.series(6)(v).path
const intrinsic = pushJet(S.bentHeight, geodesic)

line.partial(2)                            // [+1.232051]
intrinsic.partial(2)                       // [−0.875]
```

The curves have the same velocity and different accelerations. The second derivative along a coordinate line includes the chart choice. The geodesic gives the covariant Hessian applied twice to v. The same distinction applies to an accelerating control, a change of units that is nonlinear, or an orbit sampled at a moving time.

## Implementing a new rule

A `NumericalMap` supplies `run`, optionally `linearize`, and optionally `pushJet`. The last takes the whole incoming jet. Return the same independent-variable space, center and order, with the map's output space as target. For a small solver whose ordinary expansion is known, build that local jet with `makeJet` and substitute the input with `composeJets`. For large systems propagate the incoming coefficients directly. See the [PDE sensor](../../experiments/math/operators/author.ts), [event rule](../../experiments/math/operators/maximum.ts) and [implicit coefficient solves](../../kit/math/continuation/implicit.ts).

Order zero uses `run`. Order one can use a single `linearize`. Higher orders require a Taylor rule at every numerical stage. A missing rule raises an error. There is no silent numerical differencing. A first-order derivative of a whole callable field or orbit is still supplied by the typed operator experiment. Higher-order coordinate measurements do not imply automatic jets for arbitrary JavaScript callbacks or for every function-valued output.

Run `node --test test/kit/mixed-jets.test.mjs experiments/math/authoring/examples.test.mjs` to check the authoring examples and edge cases.
