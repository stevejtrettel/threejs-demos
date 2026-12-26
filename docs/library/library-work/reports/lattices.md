# Report: lattices and elliptic functions

`kit/math/lattices` is finished, tested and documented, with two demos built on it.

```ts
import { complex } from 'kit/math/complex'
import { kleinJ, lattice, periodLattice, weierstrass } from 'kit/math/lattices'

const L = lattice(1, complex(0.4, 0.2))     // ℤ + ℤτ
kleinJ(L.tau)                               // 1728, so this is a square lattice
L.reduced.matrix                            // [[2, −1], [1, 0]], which takes τ to i

const E = weierstrass(L)                    // y² = 4x³ − g₂x − g₃
const z = complex(0.1, 0.05)
const P = E.point(z)                        // [℘(z) : ℘′(z) : 1], and [0 : 1 : 0] at 0
E.parameter(P)                              // z again
periodLattice(4, 0)                         // the lattice of y² = 4x³ − 4x
```

It also has ζ, σ, theta functions with characteristics, quasi-periods, and points modulo Λ. [README](../../../../kit/math/lattices/README.md)

## The old code is wrong

- **℘ in `src/math/lattices/weierstrass.ts` is off by a constant**, 2π²E₂(τ)/3, about 6.6 for ω₁ = 1. Its comment has ℘ = −(log θ₁)″ + c with c = +π²E₂/3, and the sign must be −. ℘′ is right. So its ℘ and ℘′ do not satisfy the differential equation, and `demos/elliptic-curve` draws points that are not on its curve. **I did not fix this**, since the original was to be left alone. The repair is one sign.
- It gives NaN far from the origin, at a pole, and for tall lattices. At z = 100.3 + 50.2i on the square lattice ℘ is NaN.
- **j** divides by g₂³ − 27g₃², which cancels. It is right to 5 digits at Im τ = 5 and 2 at Im τ = 6, and comes out as 720 instead of 4 × 10¹⁸ at Im τ = 7. It also does not reduce τ, so at 0.2 + 0.1i it gives 55287 − 107530i. The true value is 287496.
- Its "θ₁" is −θ₁(πz) in the notation of the DLMF. `mod` and `coordinates` return 0 for a degenerate basis.

Why it was built that way: one `Lattice2D` carries the scale, and separate functions of τ hold the modular forms, so that demos could draw lattices with no elliptic functions. That split is good, and I kept it. The comment says to check the theta formula against a direct sum, but no test did.

## What works, and how I know

All 887 kit tests pass, 15 of them new, and so does `check:kit`. After that run I changed one series cutoff, and reran the 15 and `check:kit`.

| Check | Largest error |
| --- | --- |
| ℘, ℘′, ζ, η, g₂, g₃ against their series at 80 to 230 digits, unreduced, 13 lattices | 4 × 10⁻¹⁵ relative. 5 × 10⁻¹³ with periods 1.6° apart |
| Δ and j, the same | 2 × 10⁻¹⁴ |
| θ, the same, 10 cases | 2 × 10⁻¹⁴ |
| j at six points where it is an integer, up to −640320³ | 5 × 10⁻¹⁴ |
| Periods of y² = 4x³ − 4x and y² = 4x³ − 4 against Γ(1/4) and Γ(1/3) | 10⁻¹⁵ |
| Differential equation, Legendre, addition theorems, σ identities, σ from θ, change of basis | to rounding |
| z → point → z | 3 × 10⁻¹⁶ of a period for reduced Im τ ≤ 2 |

`mpmath` is not installed and I did not download it. The reference values come from `test/kit/lattices-reference.py`, which uses only Python's decimals and no modular transformation. The first version of θ had a sign error for general characteristics, and this comparison found it.

I broke the code in 52 small ways. In the first round 9 of 46 went unnoticed. Most were extra terms and an extra Newton step that nothing needed, so I removed them, and one missing test was added. Of the remaining changes that pass unnoticed, one is worse than harmless: `REACH = 3` in θ costs about 3 × 10⁻¹⁵, below the tolerance. The others are the last term of Carlson's series and the wording of an overflow error.

A fresh reader with only the README found 3-torsion points, a quotient curve that agrees with Vélu's formula, and Jacobi's identity. It caught a false sentence about real arguments and missing notes on torsion, quotients and y² = x³ + ax + b. All are fixed.

## The demos

- **`torus-of-a-cubic`**, from `algebraic-elliptic-curve`. The original walks randomly on the curve and draws dots. This draws the whole torus, with its point at infinity, exact normals and no seam. Drag P and Q on the parallelogram: the complex line through them is an ellipsoid that meets the torus at −P − Q.
- **`moduli-of-tori`**. Drag τ over the half-plane colored by j. The lattice, its short basis and the branch points of the curve follow.

I used every control at desktop and phone size. Each demo has a `check.mjs`.

## Choices

- **℘ throws at a pole and `point` does not.** ℘ is a `Complex`, always finite, and a surface makes a hole. The curve has an honest point there, so homogeneous coordinates give it. A `SpherePoint` for ℘ alone would make every use of it ask about ∞.
- **Whole periods**, as in Silverman, not the DLMF's half periods. The demos and `torus-lattice` all think in whole periods.
- **Rejected: `wp(z, L)` with plain functions.** It reads like the books, but repeats the lattice at every call and must hide a cache of constants. Preparing once with `weierstrass(L)` shows the cost. **Rejected: everything on `L`.** A page that draws a lattice does not need ζ.
- **Rejected: ℘ from θ.** Differences of products of θ lose digits near a pole and overflow up the cusp. A direct sum over rows does neither. θ is then an independent check.
- **Left out:** the flow on lattices and the map to S³ from `lattice-flow` (one demo each, and short with `SL2R`), modular tiles (kept in the demo), and ℘ inside a formula. For that, only values are needed as a primitive, since ℘′² and ℘″ are polynomials in ℘. The demo gets exact normals without it.

## What is weak

- Near-singular curves lose the parameter: about 5 digits are left at Im τ = 10 and none beyond 12. The point it returns is still right. The digits are not in x and y.
- `kleinJ` overflows above a reduced Im τ of 113, and the discriminant comes out as 0 there.
- ℘ costs about 4 μs, and `parameter` about 15. That is fine for a sheet of 5,000 points on each slider move, and slow for coloring a whole screen.
- The torus demo keeps its basis when a slider jumps over a singular curve. It is still a basis, but which one means nothing.

## For projective curves

They will need `CurvePoint`, a homogeneous triple, as their point type or something like it. From the torus demo: a picture of ℂP² in space with its derivative (`picture`), a complex line as an ellipsoid (`line`), and the invariant tangent field in both charts (`velocity`). Level-N theta embeddings already work: `theta(tau.mul(N), [k / N, 0])`.

## For Steve

- Should the old ℘ be repaired, or `demos/elliptic-curve` moved to this module? I would move it.
