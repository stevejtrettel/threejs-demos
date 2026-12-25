# Review: complex and special functions

**Merge.** Everything stays. The review found five faults in the code, all fixed on this branch, each with a test that failed before. Some accuracy claims were also too strong, and now give what I measured.

Lattices, elliptic functions and projective curves can be built on `Complex` as it now stands. Two of the faults were in its arithmetic and in `rational`, so take the branch with its fixes and not the version before them.

## Attacks that worked

| Attack | What came back | Now |
| --- | --- | --- |
| `associatedLegendre(150, −100, 0.3)` | 0, silently. The answer is 5.7 × 10⁻²¹⁶. The factorial ratio underflowed, for many large orders | The recurrence starts at order −m, and needs no ratio |
| `rational([1], [−49, 1])(49)`, exactly on a pole | 1.8 × 10¹⁴ where the README promises an error. Of the 361 Gaussian integers a + bi with \|a\|, \|b\| ≤ 9, 104 failed as poles, because 49 · (1/49) is not 1 | Large z is scaled by an exact power of 2, so poles and zeros stay exact. Values beside them improve too: the error at 2⁻³⁰ from a pole was 2 × 10⁻⁵ |
| Dividing by a number near 10³⁰⁸ | 0, silently, for 10³⁰⁰/(1.5 + 1.5i)10³⁰⁸. The answer is about 3 × 10⁻⁹ | Both numbers are divided by 4 first |
| `atan` within 10⁻¹⁵⁴ of ±i, and above 4 × 10³⁰⁷ i | Threw, though the value is finite | Throws only at ±i |
| `legendre(0, NaN)`, `laguerre(0, 0, ∞)`, `realSphericalHarmonic(1, 1, 1, NaN)` | 1, 1 and NaN | An `EvaluationError`, as the README says |
| Accuracy claims at the ends of the ranges | Five were too strong or missing, below | The READMEs give the measured errors |

The claims had been measured at points where the functions are easy. Beside x = 1, `legendre` at l = 4000 is good to 4 × 10⁻¹⁰, not 2 × 10⁻¹³. `laguerre` at n = 1000 and small x is good to 3 × 10⁻¹¹, not 10⁻¹². Harmonics near a pole at l = 1900 are good to 5 × 10⁻¹¹. `besselJ` with n close to x reaches 2.4 × 10⁻¹⁴, not 10⁻¹⁴. `pow(z, w)` has an error that grows with |w log z|, which nothing said. No picture could show any of these.

## Attacks that failed

The reference is mpmath, at 40 to 700 digits.

- **Elementary functions.** Twelve functions at 3784 points each, with parts from 5 × 10⁻³²⁴ to 1.7 × 10³⁰⁸: on every cut, 5 × 10⁻³²⁴ to either side of it, and around ±1, ±i and ±π/2. No error passed 10⁻¹⁵ except where a part is below 10⁻³⁰⁷. Each cut takes the side the README states.
- **Signed zero.** No operation returns −0, and no route to −1 changes a square root.
- **Bessel functions.** 486 values with n ≤ 5000: negative orders and arguments, n beside x, both sides of each change of method, beside zeros. A few more to n = 10⁵.
- **Bessel zeros.** 17 zeros to n = 5000 and k = 20000 are zeros of J_n to 10⁻¹⁶ relative. mpmath's own counting and asymptotic formulas agree on the index for eight of them.
- **Harmonics.** l = 1900 with sin θ beside m/l, where underflow should hurt first. The sign, the poles and m < 0 are as stated.
- **Hydrogen.** 80 values to n = 100, out to r = 20n². Relative error 8 × 10⁻¹⁴.
- **The continuation module.** Four polynomial formulas at 300 random points agree with `complexFormula` to 6 × 10⁻¹⁶, and z⁰ = 1 in both. There are two differences. The continuation type takes `[re, im]` as a constant, and it refuses negative powers. So a shared formula should use real constants and nonnegative powers.

## Two problems from the READMEs

- Kepler's equation by Bessel's series E = M + Σ (2/n) J_n(ne) sin nM, for e up to 0.8. The residual is 8 × 10⁻¹⁵.
- The modular invariant j(τ) from its q-series. j(i) = 1728, j(2i) = 66³ to 4 × 10⁻¹⁴, j = 0 at the hexagonal lattice, and j(−1/τ) = j(τ) to 10⁻¹⁵. The code reads like the formulas, which is the best sign for the lattice work.

## Are the tests strong enough?

I broke the code in 17 small ways. The tests noticed 15, one of them by running forever. The two that survived are now caught: rounding in `log` near |z| = 1, and running the Bessel recurrence upward past n = x.

## What remains weak

- Below 10⁻³⁰⁷ a number has few digits, and `sqrt` or a quotient can be 10% wrong there. Above |z| = 1.8 × 10³⁰⁸ `abs` is `Infinity` and `log` throws. Both are stated in the README. I did not think them worth more code.
- The recurrences for `legendre` and the harmonics lose digits in proportion to about l² beside a pole. A form written in 1 − cos θ would fix that if anyone needs it.
- `associatedLegendre` returns 0 for a value below 10⁻³²³, as with order 88 at x = 1 − 10⁻¹².
- `rational` now takes about twice as long, in a rough timing on a busy machine. If a large sheet feels slow, that is the place to look.
- `besselJ` takes n steps for huge n, so n = 10⁹ is slow, not wrong.
- I did not open the rebuilt demos in a browser. `demos/modulus-plot` is the one that uses `rational`. At all 160801 points of its sheet the new values equal the old to 7 × 10⁻¹⁵, with the same two holes.

The full kit suite passes, 522 tests, and so does `npm run check:kit`. This branch starts before `library-next`, so run both again after merging.
