# Same lengths, four poses

[Three.js study](../../demos/linkage-branches/main.ts) · [Pure TypeScript model](../../experiments/math/linkages/platform.ts) · [Tests](../../experiments/math/linkages/continuation.test.mjs) · [Earlier local linkage study](linkages.md)

Start the gallery with `npm run dev` and open `/demos/linkage-branches/`. Select **A**, then **Extend leg 5 by 0.01**. Repeat with **B**. The same change lowers the red joint by about 0.00978 in A and raises it by about 0.02720 in B. Select **Play loop** to follow the motion or **Next fold** to visit a reversal. The plot shows the length of leg 5 against progress around the loop. Gold rings mark extrema. The dashed line is the reference length. The right edge returns to A.

**A branch is part of the definition of an implicit function.** In this example a single input vector admits at least four distinct local inverses above the anchor plane. Even the sign of the derivative depends on the chosen inverse. A cache keyed only by the six lengths could return a plausible value and a derivative in the wrong direction.

## The experiment

Use the [spatial platform](../../experiments/math/linkages/examples.ts) from the previous study. Its six moving joints form an octahedral frame with twelve fixed bars. The other six points are anchors in the plane z = 0. Each anchor connects to the corresponding moving joint. All lengths are calibrated at the reference pose. The marked observation is the height of moving joint 2, using zero-based joint indices. The display numbers the legs from 1 through 6.

On the loop obtained by freeing leg 5, the same six lengths occur at the following four poses. Numerical values are rounded. Each derivative holds the other five lengths fixed.

| Pose | Height | ∂height / ∂length₅ | Signs for legs 1 through 6 |
| --- | ---: | ---: | --- |
| A | 2.600000 | −0.836086 | + − + + − + |
| B | 2.289803 | +2.592950 | − + + − + + |
| C | 2.005481 | +0.782483 | − − + − + + |
| D | 1.691745 | −0.764170 | + − + − − + |

The finite extension in the demo is another corrected solution. The derivative predicts its first-order term, so multiplying the table by 0.01 gives a slightly different change. The [integer certificate](#what-the-integer-check-proves) proves the four local roots and all 24 signs for the reference lengths. The loop and finite extensions are numerical evidence.

## Authoring with branches

Run the following from `experiments/math/linkages` in a TypeScript module.

```ts
import { compose, evaluate, linearize } from 'kit/math/functions'
import { platformLoop } from './platform.ts'

const P = platformLoop(4)                    // zero-based leg index
const { lengths, matches, height, curve } = P
const a = compose(height, matches[0]!.branch.lift)
const b = compose(height, matches[1]!.branch.lift)
linearize(a, lengths).pull([1])[4]            // −0.836086…
linearize(b, lengths).pull([1])[4]            // +2.592950…

const changed = lengths.slice()
changed[4] = changed[4]! + 0.01
evaluate(a, changed)                         // about 2.5902
evaluate(b, changed)                         // about 2.3170

const h = compose(height, curve.path)
const s = (curve.samples[0]!.s + curve.samples[1]!.s) / 2
linearize(h, [s]).push([1])                 // slope in the plotted coordinate
curve.crossings(lengths[4]!)                // visits on this traced arc
```

The same height formula composes with a path from ℝ and several local maps from the six-dimensional length space. In particular, **adding constraints preserves the underlying pose space**. We stack equations on that space. Rebuilding an identical array layout with a fresh space identity broke this composition in an early test.

The more general [follow function](../../experiments/math/linkages/continuation.ts) takes a regular system F of n−1 equations in n coordinates, a smooth scalar observable g, and a seed on the curve where g can serve as a local coordinate. It returns the traced arc, samples, corrected interpolation, a numerical map for AD, extrema, a level-crossing query and a stop reason. An incomplete trace still has useful samples. Treat the stop reason and the seam convention as part of the result.

## Following the curve through folds

Write q for the 18 moving coordinates. Fixing five legs alongside the frame gives 17 equations F(q) = 0. Keep λ = g(q), the remaining length, as another unknown. Trace (F(q), g(q) − λ) = 0 in 19 dimensions. Compute the rows by reverse AD. At each step predict along an oriented unit tangent, then correct in a plane normal to that tangent. This is [pseudo-arclength continuation](https://epubs.siam.org/doi/10.1137/060654384). The [shared tracker](../../demos/_shared/equations/branch.ts) now accepts optional correction tolerance and fold refinement budgets. Its defaults for the other studies are unchanged.

A fold of λ can occur while DF still has full row rank. Here all six leg-5 extrema passed three numerical checks. The derivative of the reading along the tangent vanished, its second derivative was nonzero, and using all six lengths as local coordinates failed. The tangent chart remained regular. In order along the loop the extrema occurred at lengths approximately 2.428105, 1.538129, 2.901458, 2.466094, 2.688181 and 2.093968. Their second derivatives alternate in sign. At a stationary reading the unit-speed tangent projection coordinate and arclength give the same second derivative there.

The tracer checks for an oriented return to the initial normal plane, corrects that intersection, and compares all pose coordinates and the reading with the start. A matching reading alone cannot show closure. The seam is counted once. Insert refined extrema into the sample list before looking for crossings. Otherwise two visits to a level close to an extremum could fall inside one step and disappear.

**Two speeds matter.** The playback coordinate s sums chord lengths in (q, λ) space. At an interior query, interpolate on the chord and correct in its normal plane. For unit chord e, corrected state X and unit tangent T, the plane equation e · (X − X₀) = s − s₀ gives dX/ds = T/(e · T). The path map uses that scale for both its push and its pull. The sample's `rate` is the λ component of T, measured per unit of smooth arclength. At a stored knot the adjacent chord planes can give different speeds. Evaluation remains available there. Requesting a derivative of the piecewise playback map at a knot raises an error. Use a local tangent chart for the underlying smooth geometry.

## Changing which leg is free

The [survey](../../experiments/math/linkages/survey.mjs) starts at A, frees one leg at a time and tracks the component through the seed. It uses a nominal step of 0.08, a 2,000-node budget and a correction tolerance of 10⁻¹³. All six runs returned to their start numerically.

| Free leg | Detected turns | Reference poses on trace | Above | Below | Lowest sampled moving joint z |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 6 | 4 | 4 | 0 | −0.838 |
| 2 | 6 | 4 | 4 | 0 | 0.503 |
| 3 | 20 | 6 | 4 | 2 | −2.298 |
| 4 | 2 | 2 | 2 | 0 | 0.266 |
| 5 | 6 | 4 | 4 | 0 | 0.118 |
| 6 | 4 | 2 | 2 | 0 | 0.422 |

Legs 2 and 5 recover the same four poses through different curves. Reversing the fifth-leg trace with half the step recovers the poses and sensitivities in reverse order. Leg 3 also reaches two solutions entirely below the anchor plane. These are valid bar equations. A base plate would obstruct the pictured motion through the plane. The model ignores collisions, rod thickness, actuator limits and dynamics.

The survey counts visits found by numerical continuation. It cannot rule out additional folds, branches, or disconnected components. Sampled clearances do not prove clearance along an entire path. For comparison, [algebraic forward kinematics](https://arxiv.org/abs/2505.00634) addresses the different problem of finding all assemblies.

## What the integer check proves

The [certificate](../../experiments/math/linkages/certificate.ts) works on the original squared-distance system of 18 equations in 18 coordinates. Read each reference coordinate as an exact decimal tenth. Compute each reference squared length directly from those rational numbers. The verifier does not square a rounded square root. Floating-point arithmetic proposes a center c and an approximate inverse Y, rounded to a grid with denominator S = 10¹². The proof uses those specific rational numbers, regardless of how accurately they were proposed.

Take a closed box of radius r = 10⁻⁸ in the infinity norm. For a row with m movable endpoints, changing the pose inside the box changes each difference coordinate by at most mr. Each movable endpoint contributes twice that change to its Jacobian entries, across three axes. This bounds the absolute row sum of the Jacobian variation by 6m²r. For the squared-distance system H, bound

- q ≥ sup ‖I − Y DH(x)‖∞ throughout the box, using that row variation and the exact matrix at c.
- b ≥ ‖Y H(c)‖∞, using the exact residual at c.

The code stores Q = qS², B = bS³ and R = rS as integers. It checks Q < S² and B < R(S² − Q) using BigInt. Then x ↦ x − Y H(x) contracts the box strictly into itself. It has a unique fixed point. Since ‖I − Y DH‖∞ < 1, the square product and hence Y are invertible. The fixed point is exactly a zero of H. Pairwise disjoint boxes certify distinct solutions. For A through D, the largest q was less than 4.6 × 10⁻⁶.

To bound a derivative, let w solve DH(x)w = eⱼ at the root for the row of leg j. Then ‖w − Yeⱼ‖∞ ≤ q ‖Yeⱼ‖∞/(1 − q). When the height component of Yeⱼ exceeds this bound in magnitude, its sign is proved. The actual derivative with respect to leg length is 2ℓⱼw, with positive multiplier. All 24 component signs passed. The exact check covers these boxes and signs. It makes no claim of exhaustive root counts, certified loop connectivity or globally safe motion.

## Reproduce

From the repository root run

```sh
node_modules/.bin/tsc -p experiments/math/linkages
node_modules/.bin/tsc -p demos/linkage-branches
node --test experiments/math/linkages/*.test.mjs test/kit/continuation.test.mjs
node experiments/math/linkages/survey.mjs
```

The tests include an analytic circle, a genuine rank loss, trace-budget exhaustion, near-fold pairs, seam handling, all six derivative columns by fresh solves, negative certificate controls, a second free leg, path composition and the two below-plane solutions. The [monodromy study](monodromy.md) transports a local inverse along a two-parameter loop and certifies the entire lift from A to C.
