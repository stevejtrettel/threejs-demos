# Review: lattices and elliptic functions

**Merge.** The functions ℘, ℘′, ζ, σ, θ, j and the periods survived everything I tried. Abel's map did not: it gave wrong answers in three ordinary situations. Those are fixed, each with a test that failed before.

## Attacks that worked

| What went wrong | Repair |
| --- | --- |
| `parameter([0, y, 1])` returned 0, the point at infinity, whenever x = 0 and \|y\| was at least about \|ω₁\|⁻³. The shortcut for points near infinity only looked at whether X/Y is small. | It also asks that W/Y be small like z³. `44f56b3` |
| `parameter` returned a wrong z when x − e₁, x − e₂ and x − e₃ were all beside the negative real axis, such as z = −0.001i on the square lattice. Rounding put them on different sides of the cut of √. | The ray of integration is turned so all three stay at least 60° from the cut. `54cb013` |
| `parameter([0, 0, 1])` refused a branch point of y² = 4x³ − 4x, because every term of the equation is 0 there. Coordinates of size 10⁻¹¹⁰ were accepted off the curve, and coordinates of size 10¹¹⁰ overflowed. | The error is compared with the size of the cubic, after scaling the coordinates. `76be6b6` |
| `kleinJ` within 10⁻¹² of the real axis threw a plain `RangeError`, which stops a sampled surface instead of leaving a hole. | `EvaluationError`. `42bced8` |
| `pointsWithin` on a very tall lattice passed its limit and listed millions of points. | Long rows are counted. `66234f9` |
| `periodLattice(1e-105, 0)` had 9 correct digits, from underflow. | It throws. `52bf854` |

The author's random points almost never have x = 0 or lie on a line of symmetry, so the tests could not see the first two.

## Attacks that failed

- **An independent reference.** For 43 curves, including real, imaginary, nearly singular, 10⁻³³ and 10²⁰, I took the periods from the complex AGM and ℘, ℘′, ζ, σ from their Taylor series at 0 and the duplication formulas, in 70 digits. No series in q is used. At 12 points of each, up to 2.5 periods away, ℘, ℘′ and ζ agree to 2 × 10⁻¹⁴ and σ to 3 × 10⁻¹⁴. The roots, η₁, η₂, g₂ and g₃ agree to 3 × 10⁻¹⁵, and the periods to 2 × 10⁻¹⁵ away from singular curves.
- Legendre's relation down to Im τ = 0.001, Jacobi's identity θ₃⁴ = θ₂⁴ + θ₄⁴, both translation laws of θ with characteristics up to 100, and j at ρ, i and Im τ = 112.5.
- Abel's map against Simpson's rule along a path in the x-plane (2 × 10⁻¹³), its additivity against the chord construction (2 × 10⁻¹²), and, after the repairs, 157,000 points on 60 rotated lattices (10⁻¹⁵).
- Lattices of size 10²⁵, and overflow at 10⁻²⁵ and 10⁶⁰, which throws.
- 19 small changes to the code. 14 were caught. Four that were not change no result that matters. The fifth, a loose test for being on the curve, now has a test.

From the README I found the potential of a vortex on a torus, from σ and the quasi-periods, and the period of a pendulum from `periodLattice`. Both came out right the first time. Both demos work in the browser, including across a singular curve.

## What remains weak

- Near a double root the longer period loses digits: g₃ = 0.9999999 with g₂ = 3 leaves about 10. It is in the data, and the README now says so.
- Far up the cusp x is a double root to the last digit, and `parameter` throws.
- Δ loses its digits for periods above 10²⁶, and `weierstrass` throws below 10⁻²⁵ because Δ overflows.

## Fit with the kit

It uses `Complex`, `Scalar`, `EvaluationError` and the `Matrix2` of `lie`, and the reduction matrix acts by `halfPlane.act`. No function is repeated. I would settle these when the library is put together, and changed none of them:

- **`shortest` means two things.** `L.shortest(z)` is a point congruent to z. In `stable-norm`, `torus.shortest` is the three shortest curves. `L.reduce(z)` would match `L.reduced`.
- **Two ways to change a basis.** Here it is a matrix acting on τ, so its rows give (ω₂, ω₁) in that order. `remark(torus, a, b)` takes the two new classes in order.
- `reduced.matrix` has determinant 1 and should have the type `SL2R`, not `Matrix2`. They are the same type today.
- `kit/math/complex/README.md` still says that elliptic and theta functions are not in the kit. It should link here.
- `src/math/lattices` has the older ℘ with the wrong constant. I agree with the author that `demos/elliptic-curve` should move to this module.

## Tests

`npm run check:kit` passes. The kit suite in three shards: 283 + 270 + 337 = 890 tests, 890 passed, none skipped. That is 887 and three new ones.
