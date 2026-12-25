# Motion: review

**Merge.** The design is right, and its main results held up when I recomputed them by other methods. I found eight errors at the edges of the module, five of which gave plausible wrong answers. All are fixed on this branch. No part had to be removed.

The review covers `kit/math/motion/` from `ea080a5`. See the [handoff](../motion.md) and the [author's report](motion.md).

## Attacks that worked

I wrote the attacks before reading the module's tests.

| Attack | What happened | Now |
| --- | --- | --- |
| Pull back a metric by a map to a line, so it has rank one everywhere | At 104 of 200 random points `raise` returned vectors of size 10¹⁵ | Throws |
| Implicit steps on a state of size 10⁻¹², with q and p on different scales | The iteration stopped early. Energy was wrong by 1.6% with status `'ok'` | Below 10⁻¹² |
| An implicit step that diverges, on a state of size 10⁻¹³ | Accepted at first. Energy grew 37,000 times before the run stopped | `'nonFinite'` at the first step |
| A ray of the optical metric started inside the horizon | An answer, with status `'ok'` | Throws |
| Eddington–Finkelstein at r = 10⁶ with one `dv dr` entry forgotten | Not noticed | Throws |
| Rays into a horizon with `hole.optical` | `geodesic` threw in 21 of 32 runs and the path was lost, though the README promises a status | Runs to the edge, with a status |
| A velocity p/r² too large for a number | A linear algebra error escaped from the run | A status |
| A step too small to change t | `solve` threw | `'stepTooSmall'` |

Each has a test that failed before its fix.

Two choices need explaining.

- **Degenerate metrics.** The test is how much cancels in 1 = Σⱼ gⁱʲ gⱼᵢ, because rescaling a coordinate does not change that. Over 7,200 random degenerate metrics the loss was never below 5.8 × 10¹³. Schwarzschild at 10⁻¹² from its horizon loses 10¹². The limit is 10¹³. It is checked in `raise` and when a state is built from a velocity, not at every step.
- **Steps that cannot be interpolated.** Recording a DOP853 step evaluates the metric at three more places. If one fails, the step is taken again at half its length. My first version simply stopped there, which at a loose tolerance ended a ray at r = 4.6 instead of 2.

## Attacks that failed

- **Order.** On the non-separable H = (q² + 1)(p² + 1)/2, `midpoint` measured 2.00 and `gauss4` 4.00, forward and backward in time.
- **Energy.** On the same H, over 200,000 steps, the largest and the mean error were the same in each fifth of the run.
- **Null geodesics.** g(v, v) stayed below 3 × 10⁻¹⁰. Rescaling the affine parameter by up to 10¹⁴ changed the path by less than 10⁻⁸.
- **Coordinate poles.** Lines passing 10⁻⁸ to 10⁻¹² from the origin of polar coordinates were right to 4 × 10⁻¹⁰.
- **Horizons.** In Schwarzschild coordinates, no adaptive run stepped over one in 32 tries, with tolerances from 10⁻³ to 10⁻¹⁰.
- **Derivatives.** For an indefinite metric with a potential, the linearized field agreed with differences to 5 × 10⁻¹⁰, and its transpose to rounding.
- **Rewinding, sampling and running backward** were all correct.
- **A problem it was not written for.** From the README alone I set up the figure-eight orbit of three bodies. After one period it closed to 4 × 10⁻⁸ with DOP853, 3 × 10⁻⁶ with `gauss4` and 3 × 10⁻⁵ with `verlet`.

**Weak tests.** I broke the code in ten places. Tests failed for eight. One survivor, rewinding a shortened step, now has a test. The other cannot matter: if ∂H/∂p depends only on p, then ∂H/∂q cannot depend on p.

**Repetition.** `metric.ts` and `problems/` use an oriented frame or Christoffel symbols in two dimensions. They share no code with this module that should be merged now. `flow.ts` is used, not repeated.

## What remains weak

- **A fixed step can jump over a singularity.** The adaptive solver creeps up to one, but `gauss4` with a large step may cross a horizon or a collision and return an answer. Use an event, and halve the step to compare.
- **Only `geodesic` retries a step that cannot be interpolated.** `record(new Dop853(system), …)` can still throw and lose its path. That belongs in `kit/math/integrate`, for every system.
- **Implicit steps assume constants of size about 1.** Below 10⁻¹⁴, a diverging iteration and rounding noise look the same.
- **Very close to a horizon** in Cartesian coordinates, `ray.at(s)` throws because the velocity has no correct digits left. `ray.trajectory.evaluate(s)` still works. The README says so.
- `staticSpacetime` does not check that h is Riemannian.

I agree with the changes to existing files that the author asks for. I would add the retry above to `record`.

## Checks

The full kit suite passes, 534 tests with 44 for this module. `npm run check:kit` passes. The models of both demos still run. I did not look at the demos in a browser again.
