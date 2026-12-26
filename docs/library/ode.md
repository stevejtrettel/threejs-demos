# Solving ODEs

[Working example](../../kit/guides.md#solve-an-ode-and-find-crossings) · [Design](numerics.md) · [Three-body studies](generative.md)

Use [`solve`](../../kit/math/integrate/integrate.ts) to request states at physical times and locate events during the same pass. It accepts a [stepper](../../kit/math/integrate/types.ts) with dense output. [DOP853](../../kit/math/integrate/dop853.ts) is the first method in the kit. It advances an eighth-order solution and uses a seventh-order interpolant within each accepted step.

## What a run promises

For scrubbing after a run, use [`record`](trajectory/README.md) with the same arguments. It adds an owned trajectory for any nonzero interval covered. DOP853 evaluates three extra stages per accepted step when dense output was not already needed. Playback uses no further evaluations of the equations.

- Supply a finite initial state, an interval and optional sample times in traversal order. For a backward run use `from > to` and decreasing times. Repeated times are allowed. Each call resets the stepper. One stepper can serve successive runs. Concurrent runs need separate steppers.
- The right-hand side fills every component of `out` and treats `y` as read-only. Both buffers are borrowed. Functions must be deterministic. Additional output times can trigger extra evaluations to construct the interpolant. They leave the accepted steps unchanged.
- `rtol` and `atol` govern local error control. Choose a positive absolute tolerance for coordinates that can approach zero. `atol` also accepts a Float64Array of component scales. Check accuracy by tightening tolerances and comparing the measurements of interest.
- `solve` caps steps at the final time. A fixed-step run needs `initialStep` and may have a shortened final step. The default budget is 100,000 accepted steps. Inspect `stats` for accepted steps, rejections, evaluations and the last scaled error estimate.
- `status` is `ok` for completion or `event` for a requested stop. A failure reports `tooManySteps`, `stepTooSmall`, `tooManyRejections` or `nonFinite`. Inspect `t` and `y` for the last reported point. The returned arrays contain only reached requests. Invalid arguments and nonfinite event functions throw.
- The result owns its samples, event states and final state. Dense coefficients live only for the current step. To query other times later, rerun with new requests or implement a separate retention strategy. A terminal event can fall inside an accepted step. Restart at the result's `t` and `y`, since the working stepper may have advanced farther.

## Which events can we find?

The [detector](../../kit/math/integrate/events.ts) watches a continuous scalar `g(t,y)` across each accepted step. It excludes a zero at the start and includes a zero at the exit when approached from a nonzero value. A strict sign change brackets a root on the interpolant. The sign of the change is measured along travel. A supplied `slope` is always the total derivative with respect to increasing physical time.

A single excursion can hide two crossings between equal-sign endpoints. When the slopes indicate a turn toward zero and back, the detector brackets a zero of the derivative and checks the function there. This differs from the extremum search on function values in `choreographies`. Both directions are tested. Multiple extrema, tangencies and discontinuities need special care. Decrease `hmax` and check that the sequence stabilizes. Adding output samples alone cannot improve event detection.

Set `subdivisions` on an event to a positive integer to search that many equal intervals per accepted step. The default is one. This samples the dense interpolant without asking the stepper for smaller steps. It adds event evaluations and can trigger dense output work. Shared boundaries belong to the incoming interval. If both boundary values vanish, the detector can use an interior sign to classify the exit. A bracket reports the segment used for localization in travel order. More subdivisions can reveal missed roots, but they cannot certify completeness or resolve integration error.

Multiple events are returned in traversal order. The earliest terminal event trims the output. Exactly simultaneous events keep their declaration order. Set `occurrence: k` to report only the kth detected crossing of one event after direction filtering. Counting starts at one for each integration. Earlier matches of that event will neither appear nor stop the integration. Small residuals at detected roots tell us about the interpolant. The true trajectory has its own integration error.

For derivatives of the endpoint and crossing time, see [differentiable ODE flows](../../kit/math/functions/README.md#differentiate-an-ode-flow).

## Why this DOP853 implementation?

The earlier kit version came from `charged-blackholes@e933523`. The version in `three-body-brake-orbits@91f12b6` matches `choreographies@c93885a` byte for byte in `dop853.ts`. The methods use the same coefficient values. Two changes in `choreographies` matter here.

1. **Continuing after a short stop.** When a requested landing cuts a step very short, the next proposal can fall below machine resolution. Preserve the controller's proposal for a shortened accepted step as in `26143bf`. The previous kit failed two of the 40 stepper and coefficient tests from `choreographies`. The updated solver passed all 40 with runtime string compilation disabled.
2. **Arithmetic in the inner loop.** `cb101e4` stores the stages contiguously and builds functions specialized to the state size with `new Function`. Here [a generator](../../scripts/generate-dop853.mjs) emits [ordinary TypeScript](../../kit/math/integrate/dop853-sums.ts) with the same ordered nonzero terms and variable state size. The file is checked in. Users need no generation step. A test reruns the generator and compares the result.

### Reproduce the comparison

With both sibling checkouts present, run `node scripts/compare-dop853.mjs`. The [comparison script](../../scripts/compare-dop853.mjs) is optional. The kit, demos and regular tests work in isolation. Each solver runs the same right-hand side, lands at the same final time and evaluates the midpoint of every accepted step. The script checks exact equality of accepted times, endpoint states and midpoint states on these three cases before timing them.

One local Node 26.13.1 run gave these median microseconds per solve over 13 timed batches after three warmups, rotating solver order. Setup and function generation are outside the timings. Browser performance and total rendering costs remain separate measurements.

| Problem | Accepted steps | charged-blackholes | choreographies | kit |
| --- | ---: | ---: | ---: | ---: |
| Oscillator through 20 | 102 | 55.79 | 35.28 | 36.25 |
| Kepler, eccentricity 0.9, one period | 117 | 123.24 | 54.76 | 62.43 |
| Burrau through 20, Cartesian | 1,754 | 4,534.61 | 1,436.58 | 1,691.84 |

Separately, the script passes the original switching regularized stepper to `solve`. It compares signed-area crossings against the original detector. Burrau had 18 chart changes and 19 crossings. Simó's figure eight had six crossings in 1.01 periods. The largest observed difference in the two detectors' times was below $2\times10^{-15}$. Both detectors used the same trajectory. This tests compatibility and event location. [The kit version](../../kit/subjects/three-body/switching.ts) now supports both `solve` and `record`. See [Free fall](pythagorean.md) for the tests of physical replay.

[Kit tests](../../test/kit/ode.test.mjs) independently check oscillator convergence, time sampling, event order, partial results and closure of the three-body figure eight. When distributing a demo using DOP853, include [the original license](../../kit/math/integrate/dop853-license.txt) in the delivered materials. The light cone, [figure eight](figure-eight.md) and [Free fall](pythagorean.md) include it in their mathematics panels.
