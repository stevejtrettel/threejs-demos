# Report: complex and special functions

`kit/math/complex` and `kit/math/special` are finished, tested and documented, with three `World` scenes rebuilt on them.

```ts
import { complex, exp, I, rational } from 'kit/math/complex'
import { besselJ, besselZero, sphericalHarmonic } from 'kit/math/special'

const f = rational([1], [-1, 0, 1])              // 1/(z² − 1)
f(exp(I.mul(0.3))).abs()
const j = besselZero(2, 2)                       // second zero of J₂
const mode = (r, θ) => besselJ(2, j * r) * Math.cos(2 * θ)
sphericalHarmonic(4, 2, 0.3, 1.1)                // orthonormal, Condon–Shortley
```

READMEs: [complex](../../../../kit/math/complex/README.md) · [special](../../../../kit/math/special/README.md)

## What works, and how I know

All 490 existing kit tests pass unchanged, with 26 new ones, and `npm run check:kit` passes. I broke the code in 16 places. Two changes went unnoticed, both in complex: the sign of zero, and log near |z| = 1. I added tests that now catch them.

| Piece | Checked against | Largest error |
| --- | --- | --- |
| Complex functions | Python `cmath`, about 7000 points each (once, by hand), identities, GSL values | 10⁻¹⁵ relative |
| J_n | Exact series in long arithmetic, n ≤ 1500, x ≤ 3000. GSL values to x = 10¹⁰ | 7 × 10⁻¹⁵ |
| Zeros of J_n | GSL values to n = 500, interlacing, `demos/drum-modes` | 2 × 10⁻¹⁵ relative |
| Legendre, Laguerre | GSL values, closed forms, differential equations | 2 × 10⁻¹³ and 10⁻¹² relative |
| Harmonics | Orthonormality for l ≤ 6, addition theorem to l = 1900 | 10⁻¹² |
| Hydrogen | Closed forms, orthogonality, ⟨r⟩ to n = 100, the radial equation | 10⁻¹¹ |

The drum in `demos/drum-modes` agrees within 3%. Its rim is a staircase on a 56 × 56 grid, so that check finds a wrong or missing mode and nothing finer. The GSL numbers were copied from its test source. For the zeros, Laguerre and complex values the copy came through a web summary, not the raw text, but every one agrees with the kit to the tolerance tested.

A fresh subagent given only the two READMEs solved four new problems: a plucked drum, the densest point of a 3d orbital, Newton's method for z³ − 1, and values beside a cut. Its complaints led to these fixes: what happens at 0, how to catch a pole, the full norm of a drum mode, and a division error that named the numerator.

## Rebuilt scenes

`demos/disk-modes`, `demos/sphere-harmonics` and `demos/modulus-plot`, viewed beside the originals on port 5214. Shapes, colors and contours match at the default settings. The background is slightly darker. Contour lines also appear in the sphere's Modulus and Polar plots, where the original had none. The modulus plot puts x + iy the same way round for every function, and adds log z and coloring by phase.

## What surprised me

The originals are wrong within their own slider ranges:

- **Disk.** 22 of the 110 (m, n) pairs have a wrong or inaccurate zero. At m = 0, n = 8 the zero comes out as 148.7 instead of 24.35, and the picture is a field of false ripples. Its J_n is good to 10⁻⁹ at x = 25 but only 10⁻² at x = 40.
- **Sphere.** The formula divides by zero for m < 0, though the slider goes to −15.
- **Modulus plot.** "1/(z² − 1)" draws the square of the modulus. "tan(z)" is drawn over a plane stretched by two, so it shows tan(z/2).

I found the first two by running the shader formulas in double precision, and saw the n = 8 picture in the browser.

## Choices

- **One complex number.** `src` has `[re, im]` pairs and `{re, im}` objects. I took named parts with methods for arithmetic. `div(add(mul(z, z), 1), z)` is hard to read, and `z.pow(2).add(1).div(z)` is the notation `kit/math/continuation` already uses for formulas, so one function runs in both. The cost is an object for each operation: a million sines take about a second. The pairs were chosen for speed, so an inner loop over millions of points may still want them.
- **No negative zero.** Otherwise `sqrt(-1)` could be −i depending on how −1 was computed.
- **Errors, not infinities.** A pole throws the kit's `EvaluationError`, so a sheet leaves a hole.
- **Zeros by counting.** The original fits a starting guess to small orders. Counting needs no guess and cannot skip a zero.
- **Limits come from the arithmetic.** Unnormalized P_l^m overflows past l = 150. Harmonics stop at l = 1900, where sin^m θ underflows. n ≤ 100 for hydrogen is a tested limit, not a hard one.

Why the old code was as it was: it runs per vertex on the GPU in single precision, so a fixed 14-point quadrature, Clenshaw sums and a fitted guess were a sensible trade for pictures of low modes. The comment above the root finder says its guess was calibrated for m ≤ 10 and n ≤ 5. The slider went further than the comment. World's Clenshaw Legendre code agrees with the kit to 5 × 10⁻¹⁵ for 0 ≤ m ≤ l ≤ 15.

## Left out

Inverse hyperbolic functions, Y_n and other Bessel functions, zeros of J_n′ for a free rim, derivatives, and any shader version. Gamma, elliptic and theta functions, as asked.

## Changes wanted in existing files

- `kit/three/tsconfig.json`: add the three new demo folders to `include`. They pass with its settings, but `check:kit` does not see them.
- `kit/README.md`: list the two new entry points.

## For Steve

- Should real harmonics keep no Condon–Shortley sign? That makes degree 1 equal +x, +y, +z, as in chemistry and graphics.
- `demos/_shared/studies/world-stage.ts` reproduces the World lights and camera. Keep it for other World rebuilds, or fold it into the shared host in item 1 of the extraction plan?
