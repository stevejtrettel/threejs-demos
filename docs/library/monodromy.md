# Monodromy of a six-leg platform

[Interactive study](../../demos/linkage-monodromy/main.ts) · [Path lifting](../../kit/math/continuation/transport.ts) · [Platform](../../experiments/math/linkages/monodromy.ts) · [Exact verification](../../experiments/math/linkages/certificate.ts) · [Tests](../../experiments/math/linkages/monodromy.test.mjs)

**One square in two controls takes A to C.** Every leg ends at its original length. The marked joint drops from 2.600000 to 2.005481 and its response to lengthening leg 5 changes sign. The inverse stays regular along this entire lift. The [previous study](linkage-branches.md) found the two assemblies by passing through folds. Here the length controls remain valid local coordinates at every point on the chosen motion.

Run `npm run dev` and open `/demos/linkage-monodromy/`. Leave the ghost of the starting pose on. Try **Next corner** four times, **Reverse from C**, **Second lap** and **Small loop**. The square shows changes in squared length. The readouts show actual lengths. The graph shows height, with one time unit per edge.

## The loop

The controls are x = ℓ₅² − 5.69 and y = ℓ₆² − 5.56. The other four leg lengths and all twelve frame bars remain fixed. Starting at the origin, follow

    (0,0) → (0,−2) → (2,−2) → (2,0) → (0,0).

Shorten leg 6, extend leg 5, restore leg 6, then restore leg 5. I found this example by screening triangular loops in pairs of squared lengths with a rigid-body solver, then simplifying a successful route to a square. The checked experiment starts directly from the square and solves the full 18-coordinate system. It needs no search or supplied intermediate poses.

| Start | Controls | Result | Evidence |
| --- | --- | --- | --- |
| A | Square | C | Certified nonsingular lift |
| C | Reversed square | A | Certified nonsingular lift |
| A, B, C, D separately | Square of side 1/8 | Each returns to itself | Four certified lifts |
| C or B | Square | Approaches a fold on edge 1 | Numerical continuation and second derivatives |

These are statements about **particular lifts**. In the language of Hauenstein and Regan's [Real monodromy action](https://arxiv.org/abs/1903.06126), a real loop can transport only some solutions regularly. We have proved a nonsingular assembly change. We make no claim of a permutation of the full fiber or of avoiding every critical value of the map. For a control example the tests also lift a diamond around zero through z ↦ z² on ℝ². Both roots exchange there and two laps restore them.

**Why the second lap stops.** Shortening leg 6 from C or B with every other length fixed leads numerically to the same minimum at ℓ₆ ≈ 1.98916832, or y ≈ −1.60320940. The square asks for ℓ₆ = √3.56 ≈ 1.8868. To distinguish a fold from Newton failure, follow the one-dimensional configuration curve independently from each seed with [pseudo-arclength continuation](linkage-branches.md#following-the-curve-through-folds). Both traces reach the same pose, the driver chart loses rank, the first derivative of the reading vanishes and the second is approximately +0.29742 in the unit tangent chart. A remains regular at this input on the first lap. The location and type of the obstruction on the other branches are numerical findings.

## Authoring and differentiation

Run this in a TypeScript module beside `platform.ts`.

```ts
import { compose, linearize } from 'kit/math/functions'
import { platformLoop } from './platform.ts'
import { squareLoop } from './monodromy.ts'
import { certifyLoop } from './certificate.ts'

const P = platformLoop()
const trip = squareLoop(P, { start: 0 })
if (!trip.complete || !trip.branch) throw new Error('Only a prefix was lifted')
const proof = certifyLoop(trip.samples, P.matches[0]!.point, P.matches[2]!.point)
if (!proof.valid || !proof.changed) throw new Error('Unverified A to C transport')

const along = compose(P.height, trip.lifted)
linearize(along, [1.5]).push([1])             // height rate on the second edge

const after = compose(P.height, trip.branch.lift)
linearize(after, P.lengths).pull([1])[4]      // +0.782483… at the original lengths
const v = Float64Array.of(0, 0, 0, 0, 1, 0)
const series = trip.branch.series(v, 4).observe(P.height)
series.coefficient(2)[0]                      // +0.045807…
```

Two maps answer different questions. The lifted path takes time to pose. The endpoint chart takes six ordinary leg lengths to a nearby pose. The latter is built from the actual arrival even if the catalog lacks a matching name. A partial trace offers evaluation only through `end.t` and no arrival chart. Check `complete` before interpreting `arrival`, which is −1 for both an unfinished trace and an unrecognized endpoint.

For the same perturbation h of leg 5, these are the ordinary Taylor coefficients of height at the original inputs. Each column multiplies the indicated power directly. Higher coefficients here are numerical.

| Branch | 1 | h | h² | h³ | h⁴ |
| --- | ---: | ---: | ---: | ---: | ---: |
| A before | 2.600000 | −0.836086 | −12.637395 | −128.416478 | −1892.081130 |
| C after | 2.005481 | +0.782483 | +0.045807 | +0.061541 | +0.083199 |

**Library decision.** Store the local inverse with its base pose. Transport returns a new local inverse, leaving the old one available. A cache of values, factorizations, pullbacks or jets needs the branch identity alongside the parameters. A history-dependent solver hidden inside a callable would make the result depend on evaluation order, especially during sampling or reverse mode.

## How the tracker works

`liftPath(map, seed, vertices)` accepts a square formula M and a polygon u in its target. On the platform M stacks the scaled frame constraints and the six changes in squared length. The predictor solves DM(q) δq = δu using the previous QR factorization. Newton corrects at the requested parameter. Large predictor errors or inconsistent endpoint velocities trigger bisection. Exhausting the refinement budget returns the accepted prefix. These tests guide step size and cannot prove successful tracking on their own.

Interior queries start Newton on the chord between nearby poses. On each open edge solve DM(q) q′ = u′ once. A push scales q′ and a pull pairs it with the supplied covector. The time derivative is available even at internal subdivision points. At polygon vertices the API supplies values only, since the input direction changes. The separate endpoint chart still differentiates with respect to lengths. This study uses dense QR and reverse AD rows. Numerical tracking, optional certification and display sampling are separate costs.

## A certificate between samples

Use the [previous contraction test](linkage-branches.md#what-the-integer-check-proves) with a moving box. The equations H are exact unscaled squared distances minus requested squared lengths. Reference coordinates are rational tenths. The verifier accepts squared length offsets on a 2⁻²⁴ grid and reconstructs them as integers in units of 1/S² with S = 10¹². It checks fixed frame inputs and positive squared lengths. Each segment joins two consecutive samples, interpolating the **inputs** and the proposed box centers linearly. The actual pose can curve inside the box.

For a segment parameter t in [0,1], let c(t) join the two rounded centers and Y approximate the inverse of the midpoint Jacobian. Use the same Y for this segment. The residual satisfies the exact identity

    H(c(t),t) = (1−t) H(c₀,0) + t H(c₁,1) − t(1−t) d.

Here dᵢ is the squared norm of the change in the endpoint difference vector of bar i. Thus each component of YH is bounded by its larger absolute endpoint value plus |(Yd)ᵢ|/4. The Jacobian is affine along c(t), so the absolute row sums of I − YDₛH at the centers are bounded by their endpoint maxima, where Dₛ differentiates in the pose variables. Add the preconditioned row variation for a box of radius r, using 6m²r per equation with m movable endpoints.

Let q bound ‖I − YDₛH‖∞ on the tube and b bound ‖YH(c(t),t)‖∞. The exact checks q < 1 and b < (1−q)r prove contraction in every slice, invertibility of the pose Jacobian and existence of one root inside each box. The implicit function theorem makes these roots continuous locally. Adjacent segments share precisely the same box and equations at their join, hence the same root. At both ends the larger boxes contain the previously certified radius-10⁻⁸ boxes for the requested poses. Disjoint endpoint boxes distinguish A and C.

With r = 0.0005 and 64 steps per edge, the 256 segments satisfy q < 0.490 and b < 0.000163. Every moving joint stays above z = 0.89 throughout. At 32 steps per edge the solver still reaches C but these bounds fail at this radius. The tests retain the coarse run as a negative control. They also check the exact square inputs, reversed samples, incorrect endpoint labels and deliberate jumps.

The proof concerns the ideal bar equations on the polygon described by the sample inputs. It does not check rod collisions, actuator limits, all assemblies or the floating-point rendering of each frame.

## Reproduce

```sh
node_modules/.bin/tsc -p experiments/math/linkages
node_modules/.bin/tsc -p demos/linkage-monodromy
node --test experiments/math/linkages/*.test.mjs
```
