# Repairs: report

All four faults were as described, or wider. Each is fixed in its own commit, with a test that fails on the old code. Formulas can now give an angle:

```ts
const plane = space('plane', 2)
const angle = scalar(plane, (x, y) => y.atan2(x))

evaluate(angle, [-1, 1])          // [3π/4]
linearize(angle, [-1, 1]).pull([1]) // [-1/2, -1/2]
jet(angle, [0, 2], 5)             // fine on the vertical axis, where y/x is not
```

## The repairs

| Repair | Why it was that way | Now | Evidence |
| --- | --- | --- | --- |
| **Metric at t = π/2**, four demos | `metric4` divides by ν, which vanishes there. The branch put a nonzero number in its place. | The common factor cos t is cancelled in closed form, with no branch. | h_tt at L = 3, φ = 0.4 is 0.566, was 5 × 10⁻³³. Within 5 × 10⁻⁷ of differences of the hinge positions, about the limit of that reference. Agrees with the old metric to 7 × 10⁻¹² where \|cos t\| > 0.01. |
| **`triangle-tiling`** | Matrix entries are rounded to text to absorb error. Zero then printed as `0.00000` or `-0.00000`. | The sign of zero is dropped. | (2, 3, 7) had 13 repeats in 1,500 and (2, 4, 7) had 41. All nine presets now have none. |
| **`certify-krawczyk`** | The lower wall was explained as the box missing the root, which is nearly true for a polished centre. | The message says the centre is too far off for this radius and that the box may or may not hold the root. The header comment is corrected too. | The root is inside from r = 0.0120 and the test passes from 0.0141. |
| **`linkage-config-space`** | It returned to the constraints by the shortest way from the landing point, the natural projection. | It corrects along the directions at the start of the step (RATTLE). | Error falls 4 times per halving at L = 1.7, 2.2 and 3. About 5% more time per step. |

## The angle

`y.atan2(x)` is the operation and `y.atan()` means `y.atan2(1)`. I chose this over `atan` alone because `atan(y/x)` fails on the vertical axis and loses the quadrant. One rule serves both.

- The cut is the negative x axis. The value jumps by 2π there and the derivative does not. The README says so.
- `Math.atan2(0, 0)` returns 0. A formula raises an `EvaluationError` there, as `log` does at zero.
- Forward, reverse, Taylor and generated code agree with the exact gradient to 10⁻¹². Through fifth order the coefficients match those of log r, the other half of log(x + iy).
- Breaking the Taylor rule, one derivative sign, or the generated origin check each makes the tests fail.

## What surprised me

- **Copying ν from `psi4Position` into `metric4` gives infinity at π/2.** That formula is right, but the metric needs a ratio of two things that both vanish. Anyone rebuilding this linkage should know it.
- `certify-krawczyk` also gave its wrong message near the upper wall, r = 0.088 to 0.102, where the box is large.

## Checks

All 519 kit tests pass: the 490 that existed, unchanged, and 29 new ones. `npm run check:kit` passes.

All seven demos load in a browser without console errors. I did not drag a geodesic through t = π/2 by hand.

The older demos keep their mathematics in `main.ts` beside the drawing, so `test/kit/demo-source.mjs` reads named functions out of that file and runs them. The demos did not have to be rearranged to be tested.

## Left alone

- `src/math/certify/krawczyk.ts` says the lower edge is where the box is wide enough to contain the root. That is necessary but not sufficient. It was not a file I could edit.
- `m4-jacobi` line 487 has an old type error, a comparison that is always false. It does not affect running.
- The four copies of `metric4` and `psi4Position` are still four copies.

Nothing here needs a decision from Steve.
