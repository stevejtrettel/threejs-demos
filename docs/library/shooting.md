# Find a periodic orbit without guessing its period

[Kit guide](../../kit/README.md) · [Flow API](../../kit/math/functions/README.md#differentiate-an-ode-flow) · [Newton options](../../kit/math/linear/README.md#find-a-nearby-zero) · [Worked examples](../../experiments/math/flows/examples.ts)

For the van der Pol equation with $\mu=1$,

$$
\dot x=v, \qquad \dot v=(1-x^2)v-x,
$$

find a closed orbit, its period and its transverse multiplier. We can reduce this to a scalar Newton problem.

## Choose a section

Start at $(0,s)$ with $s>0$. Let $T(s)$ be the time of the next crossing of $x=0$ with positive velocity. Call the velocity there $P(s)$. A root of $P(s)-s$ closes the orbit. Its period is the elapsed time to that crossing.

The section fixes the freedom to shift the starting time around a periodic solution. Direction matters. If we accepted the first crossing in either direction, we could land on the other half of the orbit with negative velocity.

## Shoot and replay

Run this JavaScript as an ES module from the repository root. The [full experiment](../../experiments/math/flows/examples.ts) adds an independent check of the multiplier.

```js
import { matrix, newton } from 'kit/math'
import { flow, formula, real, scalar, space } from 'kit/math/functions'

const phase = space('position and velocity', 2)
const field = formula(phase, phase, (x, v) => [
  v, v.mul(x.square().mul(-1).add(1)).sub(x),
])
const launch = formula(real, phase, s => [0, s])
const section = scalar(phase, x => x)

const orbit = flow(field, {
  initial: launch, rtol: 1e-12, atol: 1e-12, hmax: 0.15,
})
const next = orbit.atEvent(section, {
  to: 10, direction: 1, minSlope: 1e-6,
})

const root = newton(([s]) => {
  const shot = next.shootDirection([s], [1], { record: true })
  const multiplier = shot.endpointVariation[1]
  return {
    residual: [shot.value[1] - s],
    jacobian: matrix([[multiplier - 1]]),
    shot, multiplier,
  }
}, [1.5], { tolerance: 1e-11 })

if (root.status !== 'converged') throw new Error(root.status)
const { shot, multiplier } = root.evaluation
const speed = root.x.get(0)
const halfway = shot.trajectory.evaluate(shot.t / 2)
console.log({ speed, period: shot.t, multiplier, closure: root.error, halfway })
```

The search ends at time 10 if no return is detected. The initial zero is skipped. The seed [1] varies the launch speed. Component 1 of the endpoint variation gives the velocity derivative $P'(s)$. Newton needs $P'(s)-1$. Keeping the shot in the callback result gives us the period at the accepted iterate without another solve.

Each trial records its own trajectory. The accepted shot supplies the trace, period and derivative from the same integration. This costs extra storage and dense interpolation work at each trial. For a large search, omit `record` and request a separate recording only for an independent comparison. A fresh state-only integration can take different steps and detect a different crossing.

## Check the result

| Quantity | Approximate value | Check |
| --- | ---: | --- |
| Launch speed | 2.17271369 | The return has the same positive velocity. |
| Period | 6.66328686 | Shorten the maximum step and compare the detected return time. |
| Transverse multiplier | 0.0008596951 | Compare with the exponential of the integrated divergence. |

The multiplier measures how a small speed perturbation changes after one return. Its magnitude is less than one, so the fixed point attracts nearby section points. The planar flow has a unit multiplier in the direction of travel. The product of both multipliers is the determinant of the time-$T$ linearization. By the determinant evolution equation, the remaining multiplier is

$$
P'(s_*) = \exp\!\left(\int_0^{T(s_*)} (1-x(t)^2)\,dt\right).
$$

The [regression tests](../../experiments/math/flows/examples.test.mjs) integrate this scalar alongside the orbit, reduce the maximum step and recompute both the return time and velocity at perturbed launch speeds. From the repository root run

```sh
node experiments/math/flows/run.mjs
node --test test/kit/flow.test.mjs experiments/math/flows/*.test.mjs
```

The worked example with divergence advances three state coordinates and three variations. Starting at speed 1.5 took four integrations, with zero rejected Newton trials. The accepted recording used 49,776 bytes. Its multiplier was 0.000859695063289. A separate state-only integration at the accepted launch with maximum step 0.04 and both tolerances set to $10^{-13}$ gave 0.000859695063604 from divergence. The return speed differed from the launch by less than $6\times10^{-14}$.

## One direction at the fifth apocenter

The [Kepler example](../../experiments/math/flows/examples.ts) has two ways to describe a launch. The scalar speed map carries one variation even when we request its entire Jacobian. For a meaningful storage comparison, take the four initial phase coordinates as independent and ask for a change in vertical speed.

```js
import { kepler } from './experiments/math/flows/examples.ts'

const { phasePeak } = kepler()
const x = [1, 0, 0, 1.1]
const hit = phasePeak.shootDirection(x, [0, 0, 0, 1], { record: true })
const first = hit.variationTrajectory.evaluate(hit.t / 9)
const fixed = hit.fixedVariation[1]
const motion = hit.value[3] * hit.timeVariation
const moving = hit.endpointVariation[1]
console.log({ first, fixed, motion, moving, crossing: hit.crossing })
```

For $1<s<\sqrt 2$, launch is periapsis and each apocenter is a descending zero of $g=q\cdot v$. With $a=(2-s^2)^{-1}$, the fifth occurs at $T=9\pi a^{3/2}$ and $T'=27\pi s a^{5/2}$. At $s=1.1$, the reference calculation gives $T=40.26722906043$ and $T'=168.2048808863$. The absolute errors are about $1.8\times10^{-11}$ and $9.8\times10^{-10}$. The fixed-time vertical derivative 120.801687182 cancels the time correction to within $9\times10^{-11}$. This checks a large, physically significant difference between the two observations.

The [script](../../experiments/math/flows/run.mjs) used Float64 DOP853, maximum step 0.12 and both tolerances set to $2\times10^{-12}$ on Node 26.13.1. The two views of one recording share their numeric storage. The counts exclude endpoint result arrays, temporary solver memory and JavaScript object overhead.

| Requested derivative | Integrated coordinates | Accepted steps | RHS evaluations | Recording bytes |
| --- | ---: | ---: | ---: | ---: |
| Vertical speed alone | 8 | 338 | 5,072 | 194,816 |
| All four columns | 20 | 340 | 5,102 | 489,920 |

The [checks](../../experiments/math/flows/examples.test.mjs) vary event subdivisions from one to four and then tighten tolerances tenfold. They check the differentiated section equation, reject a search ending 0.01 before the fifth apocenter and compare fresh solves at $s\pm2\times10^{-6}$. The derivative error stayed below $10^{-8}$ against the analytic answer. Tightening tolerance alone did not reduce it monotonically. Centered differences lose precision from subtraction and use a looser $2\times10^{-7}$ time derivative threshold.

The analytic period supplies evidence for the ordinal here. In general, [refining the detector](ode.md#which-events-can-we-find) can change the selected zero even on a fixed interpolant. A transverse slope controls the local time correction. The [selection tests](../../test/kit/selection.test.mjs) include a discontinuous first return with a perfectly regular selected zero.

## Change the experiment

- **Measure at a fixed time.** Compare `shot.fixedVariation` and `shot.endpointVariation`. The moving endpoint derivative includes the extra term $f\,dT/ds$. In the gallery, open **moving-apocenter** and vary launch speed to see that term cancel the fixed-time vertical displacement to first order.
- **Check a difficult crossing.** Inspect `shot.slope`, which equals the return velocity for this section. As its magnitude approaches zero, the hitting time becomes sensitive. A missed crossing can also change which return gets counted. Reduce `hmax` and verify the same crossing is selected. See [event detection limits](ode.md#which-events-can-we-find).
- **Change the number of unknowns.** The [torus example](../../experiments/math/flows/examples.ts) closes latitude and angle together using $DP-I$. The Hénon–Heiles example also varies energy. Its third Jacobian column measures sensitivity to energy and lies outside the two-dimensional fixed-energy return matrix.
