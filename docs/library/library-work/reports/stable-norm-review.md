# Stable norms: review

**Merge.** The mathematics held against a calculation that does not use the published support formula. Four faults could return a plausible wrong number, all on extreme inputs. They are fixed on this branch, each with a test that failed before.

## Attacks that worked

| Attack | What came back | Now |
| --- | --- | --- |
| `markedTorus([3, 1e155, 2.618e155])` | The descent overflowed and stopped, so the three long curves were called the shortest. The true ones have traces near 3. | Throws. Traces must stay below about 10¹⁵⁴. |
| Classes with entries above 2²⁷ | Products in the determinant passed 2⁵³. On a torus with shortest trace 2 + 2⁻⁴⁶, a trace was wrong by 1 part in 10⁷. On ordinary tori a valid basis was called "not a basis". | Exact integers |
| `tracesAbove` beyond 10²⁹ | Newton's method stopped early and the traces missed the Markoff equation. The sum x/yz + y/xz + z/xy, which should be 1, came out in the thousands. | Refuses points beyond 10²⁵. The equation holds to 10⁻¹⁴ below that. |
| `innerArea` near the cusp | t² − 4 lost digits. The formula differed from `normBall` by 2 × 10⁻¹¹ at shortest trace 2.000002. | Uses (t − 2)(t + 2), as the caps do |
| `stableNorm` of NaN, ∞ or fractions | A stack overflow, or a value for (½, 0) | A clear error |

**One accuracy claim was too strong.** The README said that `excess` keeps about 12 digits, and `ball.ts` put every error near 10⁻¹⁵. Near the cusp, rounding the shortest trace t alone moves lengths and areas by a relative amount up to about 10⁻¹⁶/(t − 2), and excess by a few times that. At t = 2.0000000001 I measured 4 × 10⁻⁸ in area and 10⁻⁷ in excess. Both places now say so. The README also put the loss of the outer polygon at traces of 10¹⁶⁰. It is the product of two neighbouring traces that matters, so it happens before cutoff 200 on the hexagonal torus.

## Attacks that failed

- **Bounds.** My reference takes traces from matrices in SL(2,ℝ), each support line as the limit of ℓ(nu + v) − nℓ(u), and the outer area from intersecting those lines, in 150 to 330 digits. The module's own reference uses the Doan–Li–Nguyen formula, so it could not have caught an error in that formula. Over (3,3,3), (3,6,3), both forms of (3,15), the square torus and 9 random tori, at cutoffs up to 5, areas agree to 2 × 10⁻¹⁵ and excess to 7 × 10⁻¹⁵. Four tori with shortest trace from 2.01 to 2.0000000001 agree to the accuracy stated above.
- **The word "bound".** The README uses it for exact polygons and calls the printed numbers estimates. I checked by hand that the caps on the inner polygon are the whole intersection of half-planes, and that u + v is never the shorter curve in this fan.
- **Ties.** Either choice at the square torus gives the same areas. Areas and excess are continuous across the tie at steps down to 10⁻⁹. The gradient of `innerArea` there falls from 0.76 at cutoff 1 to 9 × 10⁻¹² at cutoff 16, as claimed.
- **The older study.** Inner and outer areas match `demos/stable-area` to 10⁻¹⁵ at cutoffs 1, 2, 4 and 8, at five points of its chart.
- **The note.** The caps are equivalent to `stable-norm-extremal-supports.md`. The support line recovered from `outer` gives its 2 log A to 10⁻¹⁵.
- **Nine deliberate breaks.** Seven were caught. The descent could stop 1% early, and the trace tolerance could grow to 10⁻⁶, unnoticed. New tests catch both, and another checks support lines as limits.

## Living with it

I solved two problems from the README: the support line at a corner, as in `markoff-support-line`, and the growth of the area toward the cusp. Both took a few lines. Nothing in the module repeats existing kit code, its errors match its neighbours, and I found nothing to delete.

## What remains weak

- **No printed number is certified.** Any inequality for a paper should come from the interval arithmetic in `stable-norm`.
- A `MarkedTorus` stores t, not t − 2. That is what limits accuracy near the cusp. Storing t − 2 would fix it, but would change the interface.
- `markedTorus` accepts traces that miss the equation by 10⁻¹². Close to the cusp an input that rough can spoil most digits, without a warning.
- `traceOf` takes one step for each multiple of a short curve. Classes with entries near 10⁸ take seconds.
- `outer` is all or nothing. One cap below the range of Float64 withholds it, even when that cap could not matter.
- I did not look at the two rebuilt demos in a browser. The module changes leave ordinary inputs alone.

## Final run

All 514 tests of the full kit suite pass at concurrency 2, 24 of them for this module, and `npm run check:kit` passes.
