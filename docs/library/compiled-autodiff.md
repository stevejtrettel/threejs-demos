# Compiled functions · generated JavaScript and Rose

[Function design](function-design.md) · [Local examples](../../experiments/math/autodiff/examples.ts) · [Rose definitions](../../experiments/math/autodiff/rose-kernels.mjs) · [Comparison harness](../../experiments/math/autodiff/compare-rose.mjs)

## Decision · build the native system

Use [kit/math/functions](../../kit/math/functions/README.md) for new work. Keep Rose as an optional benchmark. The kit has no Rose dependency. We want the same coordinate maps to feed the JS integrator, the surface sampler and local mesh assembly.

Rose's warm advantage in the [eight-step mesh comparison](mesh-autodiff.md#eight-optimization-steps-before-returning) was small. Grouping all eight steps inside Wasm reduced median time relative to our generated loop by 7.1%, 6.6% and 3.6% at 1,926, 7,686 and 30,726 coordinates respectively. At the largest of those sizes the timing ranges overlapped and grouping used 38.81 MiB of linear memory. When JS needed the full gradient each time, the generated loop was about 2.3 times faster at 122,886 coordinates. In the orbit comparison below the grouped fixed steps came close to parity.

There are other tradeoffs. Rose built some derivative kernels faster after module load, including the Jacobian. It supplies a compiler and reverse transformation that we now maintain ourselves. These Node results support the decision for our measured workloads. They leave browser performance and large nonlocal reductions open.

## What would we have to write?

The same pairwise acceleration computation appears in the two field definitions. Both use an ordinary loop over pairs at construction time. For a displacement (x,dy) the local builder reads

```ts
const s = x.square().add(dy.square())
const inv = s.mul(s.sqrt()).reciprocal()
const force = d.mul(inv)
```

With Rose's arithmetic the corresponding lines read

```ts
const s = add(mul(x,x),mul(dy,dy))
const inv = div(1,mul(s,sqrt(s)))
const force = mul(d,inv)
```

The field definitions take comparable effort. The differences show up when asking for a particular derivative and connecting it to a consumer.

- **State and variation.** Locally, `action(field,'push',true)` already matches the stepper's flat array layout. For Rose, `jvp(field)` takes a vector of duals. Construct the duals and flatten the results *inside* the compiled function. No JavaScript dual objects are created per stage. The [variation wrapper](../../experiments/math/autodiff/rose-kernels.mjs) could be shared across many fields.
- **Jacobian.** The local builder pushes basis vectors through the field, sharing common expressions. The Rose implementation captures a single pullback, applies it to twelve basis covectors and flattens the rows before returning. This compares two ways of delivering the requested matrix. It does not isolate compiler quality.
- **Hessian action.** Both push through a pull of the scalar objective with seed 1. This is an important success for Rose. It handles the nested transformation without our maintaining its differentiation rules.
- **Torus.** Both differentiate two coordinate partials again and scale the two pure second derivatives by ½. The local graph understands sine and cosine. With Rose 0.4.10 we supplied opaque Math.sin and Math.cos with paired derivative rules. Their implementations call back into JS, so this test includes more than the vector round trip. The test covers order two. It leaves the general multivariate Taylor engine an independent question.

## Warm results

Median of five fresh Node 26.13.1 processes on Darwin arm64. In each process we alternated execution order, discarded three rounds and took the median of nine timed rounds. Each round used 20,000 calls for the small kernels, 1,500 for 32 steps, or 30 for an orbit. Times include getting results into the same caller-owned Float64Array. The local code checks its scalar intermediates for finite values. Rose uses its normal public wrapper, including vector encoding, result decoding and a copy into the caller's buffer. The comparison covers valid inputs.

| Operation | Generated JS | Rose 0.4.10 Wasm |
| --- | ---: | ---: |
| Three-body field | 19.4 ns | 110.8 ns |
| Push one tangent | 36.4 ns | 138.7 ns |
| Pull one covector | 34.5 ns | 165.2 ns |
| State derivative and push together | 35.8 ns | 168.8 ns |
| Full 12 × 12 Jacobian | 71.8 ns | 796.0 ns |
| Pair-gravity objective Hessian action | 24.9 ns | 229.4 ns |
| Torus quadratic jet, 18 coefficients | 16.6 ns | 371.1 ns |
| DOP853, one period | 35.8 µs | 96.8 µs |
| DOP853, one period plus one variation | 63.3 µs | 145.4 µs |

Individual nanosecond differences are sensitive to JIT warmup. An earlier short run with only 3,000 calls per Jacobian round measured 722 ns for JS. With the longer warmup the five medians lay between 70 and 76 ns. The full solve is the more useful comparison for a demo. The first input coordinate varies slightly during timing to avoid a repeated constant workload. Only the unperturbed fixture is exactly periodic.

### What a call costs

| Control | Generated JS | Rose Wasm |
| --- | ---: | ---: |
| Copy 12 doubles or return them through an identity function | 9.5 ns | 115.6 ns |
| 32 kick-drift steps, separate calls | 686 ns | 3,781 ns |
| Same steps, grouped inside Rose | 680 ns | 715 ns |

The first control compares a direct buffer copy with a compiled vector round trip. The round trip alone is in the same time range as the field evaluation. These measurements cannot be subtracted to recover a pure Wasm arithmetic time.

The second control uses symplectic Euler with step 0.001. In both JS rows we call the same emitted single-step kernel 32 times. In the last Rose row we compose the same step 32 times inside the compiled function and transfer the state once. That reduced Rose's time by a factor of 5.3. This fixed-step control is separate from the adaptive orbit solve. Moving an entire adaptive integrator into a compiled backend would require addressing error control, dense output and events.

### Preparation and first call

The local modules including examples loaded in a median 3.70 ms, and importing Rose and initializing the adapter took 11.88 ms. The harness imports the local modules first. This is a rough Node setup measurement. Shared dependencies, eager example construction and import order make it unsuitable for predicting browser startup.

| Additional build, compilation and first call | Generated JS | Rose Wasm |
| --- | ---: | ---: |
| Field | 0.71 ms | 2.32 ms |
| Push | 0.91 ms | 5.27 ms |
| Pull | 1.06 ms | 1.54 ms |
| Field and push | 0.76 ms | 0.50 ms |
| Jacobian | 1.41 ms | 0.77 ms |
| Hessian action | 0.70 ms | 0.63 ms |
| Torus jet | 0.45 ms | 1.03 ms |

Derivative rows reuse a previously defined primal field. Measurements follow a fixed order within each process and can benefit from earlier compilation. JS timing includes emitting and importing a module from memory. A packaged demo could generate it at build time. Neither browser loading nor bundler behavior has been measured here.

## Checks and reproduction

For each mathematical kernel compare both engines at 16 nearby inputs. Use the kit's original field, the saved-weight linearization, or the coefficient recurrence as a reference. The [local tests](../../experiments/math/autodiff/formula.test.mjs) independently check analytic formulas, finite differences and dual pairings. For an orbit, take masses (3,4,5) at the vertices of an equilateral triangle of side 3, shifted to the center of mass. Set the velocities to the positions rotated by a quarter turn and scaled by 2/3. Since the angular speed squared is 12/3³, the period is 3π. Integrate through one period with [DOP853](../../kit/math/integrate/dop853.ts) and absolute and relative tolerances of 10⁻¹². Check closure, compare both augmented states and check the final variation against fresh centered solves using the original field. No close encounters or switching charts occur here.

From the repository root install the optional dependency in a temporary directory. The benchmark aborts on a failed numerical check.

```sh
trial=$(mktemp -d)
npm install --prefix "$trial" --ignore-scripts --no-audit --no-fund rose@0.4.10
node --test experiments/math/autodiff/*.test.mjs
for i in 1 2 3 4 5; do
  node experiments/math/autodiff/compare-rose.mjs "$trial" || break
done
```

**Follow-up.** The [mesh energy comparison](mesh-autodiff.md) measures a global reverse pass through 122,886 variables and eight optimization steps inside one compiled call.
