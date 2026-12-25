# Lie groups: review

**Merge.** The conventions are right, the rotation groups and the rigid body stood up to everything I tried, and the interface is good to use. The 2×2 matrix groups had real numerical errors away from the identity. Those are fixed on this branch, one commit each, with a test that failed before.

## Attacks that worked

| Attack | What happened before | Now |
| --- | --- | --- |
| `SL2R.exp` and `SL2C.exp` of a long translation | The small diagonal entry was a difference of large numbers. Past hyperbolic distance 17 the action threw. At distance 40 the determinant was 0 | The determinant gives that entry. Tested to distance 200 |
| `exp(Ad(g, X))` when the diagonal of Ad(g, X) cancels | Threw "trace -5.6e-17" in 90% of random trials | Works |
| `classify` with large entries and a small trace | A map of trace 3 with entries near 10¹⁰ was called parabolic. So were elliptic maps about a point at distance 16 from i, with a fixed point on the boundary instead of inside | Uses the trace when that is more accurate |
| Logarithms at trace -2, with rounding | Sometimes gave a logarithm that does not exist | Throws |
| `SL2C.log` with a large trace of negative real part | Correct to only 4 digits at e¹⁵, and NaN or wrong at e²⁰ | 10⁻¹³ |
| `interpolate(SU2, q, -q)` | 62% of the time a full turn about an axis made of rounding error. Otherwise it threw | Always throws. The README says what to do |
| `disk.act` on the boundary point that g pushes away from hardest | Landed outside the disk by more than the next call accepts | Stays in the closed disk |
| `halfPlane.distance` with NaN or an infinite height | Returned NaN | Throws |

## Attacks that failed

- **Conventions.** On 3000 random elements the products, exponentials, logarithms, adjoints and Möbius maps agree with `src/math/lie`, to 3 × 10⁻¹² or better. The rigid body agrees too, up to the old step's first-order error in R. The demos write R ← exp(ω dt) R for ω in space and R ← R exp(Ω dt) in the body, as the README does.
- **Rotations.** `exp` and `log` for SO(3) hold to 2 × 10⁻¹⁵ at angles from 10⁻³⁰⁰ up to π exactly. SE(3) does as well, including pure translations, and its velocity field is ω × p + v.
- **Drift.** After a million random products, R Rᵀ is within 9 × 10⁻¹¹ of the identity, |q| within 2 × 10⁻¹¹ of 1, and det g within 2 × 10⁻¹¹ of 1. The README said 5 × 10⁻¹¹ for rotations, so I changed it to 10⁻¹⁰.
- **Rigid body.** Six runs of 2 × 10⁵ to 10⁶ steps, five starting near the unstable axis and one exactly on it. The energy error did not grow beyond rounding (5 × 10⁻¹¹), and the momentum in space stayed within 3 × 10⁻¹¹. Against an independent Runge–Kutta solution the step is second order.
- **Möbius maps at infinity and on the boundary**, the Hopf map as z₁/z₂, and SU(2) on the sphere and the ball: 10⁻¹⁴ or better.
- **After the fixes.** 20,000 exact integer matrices from words in SL(2,ℤ), with entries up to 2⁵³, were all classified correctly, and `log` threw exactly when it should. On 1500 random matrices with exponents up to about 12, `exp` and `exp(log g)` agree with 90-digit arithmetic to 7 × 10⁻¹⁵.

Breaking the source in 16 places left three breaks unnoticed. Two were gaps in the tests, now closed. The third does not change any result.

I also used it for two problems it was not written for: words in the modular group acting on the disk, and the holonomy of a ball rolling around a circle, which matched the closed form. Neither needed anything beyond the README.

## What changed

Seven fixes, two more tests for the gaps, and the README's statements about drift, logarithms and frames far apart. No function was added to or removed from the interface. No kit file outside `kit/math/lie` changed. I looked for parts to delete and found none worth it.

## What remains weak

- **Frames far from i.** `interpolate(SL2R, g, h)` forms g⁻¹h, which loses digits when both have large entries. It has 9 digits at distance 16 and throws near 20. The message mentions the determinant, not the distance.
- **Overflow.** `riemannSphere.act` gives infinity or NaN for |z| near 10³⁰⁸, and `halfSpace.act` gives NaN for coordinates near 10²⁰⁰.
- **NaN in the linear actions.** `SO3.act` and `SE3.exp` pass NaN through from a point or a velocity. The README now claims only that a rotation vector is checked.
- **No cleanup for SL(2).** Rotations have `SU2.toSO3(SO3.toSU2(R))`. After about 10⁸ products an SL(2) matrix would fail its determinant check, and there is no helper to rescale it.
- **Moments of inertia** that no real body has, such as 1, 1, 5, are accepted. That is useful for left-invariant metrics on SO(3), but it is not stated.

I did not look at the two demos in a browser. No function they call changed its arguments or its meaning.

All 519 kit tests pass, 29 of them for this module, and `check:kit` passes.
