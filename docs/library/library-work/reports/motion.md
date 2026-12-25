# Motion: report

`kit/math/motion/` has all five pieces of the [handoff](../motion.md): metrics, geodesics, Hamiltonian systems, fixed-step methods and static spacetimes. About 700 lines in ten files. [README](../../../../kit/math/motion/README.md) · [Tests](../../../../test/kit/motion.test.mjs)

```ts
const bobs = formula(angles, space('positions', 4), (a, b) => { … })   // where the two bobs are
const height = scalar(angles, (a, b) => a.cos().mul(-2).sub(b.cos()))

const pendulum = mechanicalSystem(pullback(bobs), height)
const run = record(gauss4(pendulum, { step: 0.05 }), pendulum.state([2, -0.5], [0, 0]), { from: 0, to: 100 })
```

## The main choice

**A geodesic is Hamiltonian motion without a potential, with state (q, p).** The velocity comes from solving g v = p at each state, and p′ = ∂/∂q ½ g(v, v). I tried two others on paper.

- *Position and velocity, with Christoffel symbols.* This is what `src/math`, `experiments/math/spaces` and the scratch test do. It needs a second set of equations beside Hamilton's, and the fixed-step methods would not be symplectic in it.
- *One formula for H, with g⁻¹ written symbolically.* This is the prettiest, since everything stays a formula. But elimination without pivots fails in null coordinates, for example at the horizon in Eddington–Finkelstein, and cofactors grow like 2ⁿ.

The cost of my choice is that states and events hold momenta, and using a velocity there is a silent error. So `system.state(q, v)` builds a state from a velocity, geodesics take velocities, and `ray.at(s)` returns them.

**The `Stepper` interface fits fixed steps without change.** So sampling, events and recording work for all methods. A time limit shortens the last step. Sampling never does.

## How I know it works

| Check | Largest difference |
| --- | ---: |
| Great circles in S³, length 6 | below 2 × 10⁻⁹ |
| Semicircles in H³, both directions | below 10⁻⁹ |
| Kit's `inducedMetric` on a torus, length 10, tolerance 10⁻¹² | below 2 × 10⁻¹⁰ |
| Light bending at b = 1000M, against four terms of the series | below 10⁻⁹ |
| Null geodesic from r = 20M passing near the photon sphere: g(v, v) | below 10⁻⁸ |
| Free fall from r = 6M through the horizon to r = M: proper time | below 10⁻⁸ |
| Rays from the optical metric against the 4-dimensional null geodesic | below 10⁻⁷ |
| 16 rays between two extremal holes against the kit's `mpLightCone` | below 10⁻⁷ |
| World's equation for light, x″ = −3M \|x × x′\|² x/r⁵ | below 10⁻⁷ |
| Jacobi fields on S³ through `flow()`, against sin s | below 10⁻⁸ |

These are the bounds the tests assert. On a Kepler orbit the methods have orders 2, 2 and 4 to within 0.1. I broke the code in eight places in turn. Tests failed each time.

Energy of a double pendulum to time 1000: the error of `gauss4` is the same at the end as at the start, 5 × 10⁻⁵ at step 0.05. DOP853 drifts, from 2 × 10⁻⁷ to 5 × 10⁻⁶ at tolerance 10⁻⁸. The README has the full table.

## Demos

- [`black-hole-rays`](../../../../demos/black-hole-rays/model.ts) rebuilds World's `schwarzschild-geodesics`. The metric replaces its hand-derived force law.
- [`double-pendulum-methods`](../../../../demos/double-pendulum-methods/model.ts) rebuilds the double pendulum on the CPU, with 24 pendulums instead of thousands, and shows the energy error of three methods. The original stays the right design for a large ensemble.

Both were looked at in a browser, in motion, with their controls used.

**README test.** A fresh agent given only the README solved two new problems on its first scripts: a mass sliding on a paraboloid, and light between two extremal holes. It found the thin spots: options, events, the result object, and the silent velocity error. All are now covered.

## Surprises

- **Symplectic methods win later than their reputation suggests.** On the double pendulum, DOP853 at 10⁻⁸ costs a fifth of `gauss4` at step 0.05. At its measured rate of drift, its energy error would catch up only near time 10⁴. `verlet` on a separable H is where these methods pay.
- In Schwarzschild coordinates the solver does not jump the horizon. It creeps up to r = 2M and stops with a status. That could take 30,000 steps, so `geodesic` has a budget of 10,000.
- An implicit step must be iterated until rounding stops it. Stopping at a loose tolerance broke reversibility and the measured order, and the tests catch it.
- World's `BlackHole.js` ignores its mass in the force law. The factor 3/2 is right only for M = ½, which every scene there uses.

## Left out

Changing charts, curvature, parallel transport in n dimensions, forces other than a potential, spacetimes with dt dx terms (their null geodesics work through `metricOn`, but not `light` or `optical`), and Newton iteration for stiff implicit steps. Trails and marks for drawing belong to the drawing work in item 2 of the plan. I did not rebuild a linkage.

## Changes I want in existing files

- `kit/math/integrate/types.ts`: a `StepStatus` for an implicit equation that was not solved. I use `'nonFinite'`, whose comment covers an "unusable step size", but its name misleads.
- `kit/three/tsconfig.json`: add the two demo folders, so `check:kit` covers them. They pass under those settings today.
- `kit/README.md`: a row pointing to this module.
- `kit/math/functions`: export the type of a formula builder's arguments. I recover it from `scalar`.
- `kit/math/integrate/dop853.ts`: `new Dop853(system)` without tolerances fails with "Cannot read properties of undefined".

## For Steve

1. **Names.** `kit/math` already has a two-dimensional `metric()` and `geodesic()`. I used `metricOn` and `pullback` so both can be imported together. Should surfaces eventually be built on this layer, as the April plan proposed?
2. **Speed.** One evaluation costs about five times the bare metric formula, and most of the rest is the formula interpreter and small allocations. That is fine for tens of trajectories. Hundreds in real time need compiled formulas or the GPU.
