# Review: one complex number

**Merge**, with the fixes on this branch. One notation is right, and keeping ∞ out of `Complex` is right. The change made nothing less accurate, and it turned many silent NaNs into answers. I found five faults. Three came with the change, and two are older faults in the code it touched. Each fix has a test that failed before it.

## Attacks that worked

| Attack | What came back | Now |
| --- | --- | --- |
| `parts` and `complexExpr` are public, so a residual for `complexFamily` can contain z̄ | For z + z̄² = w at 0, the jet gave ∂²z/∂u∂v = −2i. The answer is +2i. Before the change this could not be written | `parts` throws inside `complexFamily`, and works everywhere else |
| `I.mul([1, 2])` in plain JavaScript | An `EvaluationError`, which a surface shows as a hole. The whole picture goes blank without a message | A `TypeError`, also for `'∞'`, a string or a saved `{ re, im }` |
| `ratio(w, z)` where the parts are finite but \|w\| overflows | ∞. With w = z = 1.5 × 10³⁰⁸(1 + i) the answer is 1 | The right number |
| `disk.toHalfPlane` within 10⁻³⁰⁸ of 1 | Threw. It used to return (−∞, 0) | `infinity` |
| `halfSpace.act` at height 10⁻²⁰⁰ or 10²⁰⁰, for z ↦ −1/z or 4z | NaN when tiny, an error when huge. Both were NaN before the change | Right, because it now divides before multiplying |

## Attacks that failed

- **Möbius maps.** 60,000 points of the sphere and the half-plane, with entries to about 10¹²⁰ and points from 10⁻³²⁰ to 10³⁰⁷, against exact BigInt fractions. The worst relative error is 1.3 × 10⁻¹⁴, the same as before. About 4,900 of these gave NaN or ∞ before and are now right.
- **SL(2,C) `exp` and `log`,** against 90-digit arithmetic. The worst error is 2 × 10⁻¹³ for `exp` and 1.1 × 10⁻¹³ for `log`, no worse than before. No input that had an answer now throws. 115 that threw now have an answer.
- **Signed zero.** On 20,000 integer matrices, many with trace below −2, `SL2C.log` gives the same result as before, and its exponential gives g back.
- **`toDisk`, `disk.act`, `toSphere`, `fromSphere`,** 60,000 points each: the same as before to 3 × 10⁻¹⁵.
- **Types.** TypeScript refuses arithmetic on a `SpherePoint`, a pair in place of a number, and `conj` in a formula. One `Arithmetic` function serves both kinds. This is now in `test/kit/types/complex.ts`.
- **Old tests.** No expected value or tolerance was weakened. The two NaN cases that went away cannot be written now, since `Complex` refuses NaN. The test that z⁻¹ throws in a formula became z^0.5, because z⁻¹ is now allowed.
- **Demos.** The curves of the Möbius plane agree with the old ones to 5 × 10⁻¹⁶, and Boy's surface to 4 × 10⁻¹⁵. I compared numbers and did not open a browser.

## Two problems from the READMEs

- Limit sets of two-generator groups, by Grandma's recipe from *Indra's Pearls*. The commutator has trace −2 and is parabolic. For traces 3, 3 the limit set lies on the unit circle to 3 × 10⁻¹⁶.
- Richmond's minimal surface, from z⁻¹ and z³ with `parts`. It is conformal to 4 × 10⁻¹⁶ and its normal is z² on the sphere.

Both read like the mathematics, and the README statements I used are true.

## What is weak

- In a formula, a constant must stand on the right: `z.mul(I)`. `I.mul(z)` is an error in TypeScript and when run.
- A constant map, `complexFormula(Z, W, () => I)`, passes TypeScript and throws when run.
- Division in a formula fails above size 10¹⁵⁴, where `Complex` does not. The README says so.
- `classify`, `fixedPoints` and `log` throw when the trace is above about 10¹⁵⁴. Before, `log` gave NaN and `fixedPoints` gave one NaN, but `classify` did answer "hyperbolic". The README now says this.
- `disk.act` throws at −1 for diag(eˢ, e⁻ˢ) with large s, though −1 is fixed. Before, it gave NaN. I saw it at s = 300.
- `halfSpace.act` still throws when a product of an entry and a coordinate passes 10³⁰⁸.
- Distances in the half-plane can be `Infinity` when a height is near 10⁻³⁰⁰, as before.

## Checks run

- I broke the code in 20 small ways and the tests noticed 18. One survivor was a needless check that I had added to `ratio`, now deleted. The other was lost digits in `SL2C.log` near the identity, now tested.
- The full kit suite in three shards at once: 840 tests pass. `check:kit` passes, and so do the monodromy experiment's 8 tests and Boy's surface's own check.
