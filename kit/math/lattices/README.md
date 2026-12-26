# Lattices and elliptic functions

**Conventions.** `lattice(ω₁, ω₂)` is Λ = ℤω₁ + ℤω₂. Here **ω₁ and ω₂ are whole periods**, and τ = ω₂/ω₁ must be in the upper half-plane. If it is in the lower one, `lattice` throws and asks you to exchange the periods. The curve is **y² = 4x³ − g₂x − g₃** with x = ℘(z), y = ℘′(z), g₂ = 60 Σ ω⁻⁴ and g₃ = 140 Σ ω⁻⁶. The invariant is j = 1728 g₂³/(g₂³ − 27g₃²), so j(i) = 1728. The quasi-periods are η_k = ζ(z + ω_k) − ζ(z), and η₁ω₂ − η₂ω₁ = 2πi. These are the conventions of Silverman, _The Arithmetic of Elliptic Curves_, chapter VI. Books differ. In [DLMF chapter 23](https://dlmf.nist.gov/23) the periods are 2ω₁ and 2ω₃, η₁ is half of ours, the invariant is J = j/1728, and q = e^{iπτ}.

```ts
import { complex } from 'kit/math/complex'
import { kleinJ, lattice, periodLattice, weierstrass } from 'kit/math/lattices'

const L = lattice(1, complex(0.4, 0.2)) // ℤ + ℤτ
kleinJ(L.tau) // 1728 up to rounding, so this is a square lattice
L.reduced.tau // i
L.reduced.matrix // [[2, −1], [1, 0]], which takes τ to i

const { wp, wpPrime, g2, point, parameter } = weierstrass(L)
const z = complex(0.1, 0.05)
wp(z) // ℘(z) = 49.7945… − 66.3926…i
const P = point(z) // [℘(z) : ℘′(z) : 1] on the curve
parameter(P) // z again
point(0) // [0 : 1 : 0], the point at infinity

periodLattice(4, 0).periods // the periods 2.6220… and 2.6220…i of y² = 4x³ − 4x
```

Values are correct up to rounding. Results are the kit's [`Complex`](../complex/README.md), with `add`, `sub`, `mul`, `div`, `re`, `im` and `abs()`. Only areas, `coordinates` and the entries of `matrix` are plain numbers. As an argument, a real number will do for z, a period or a coordinate, but not for τ.

## A lattice

|                                |                                                                                                   |
| ------------------------------ | ------------------------------------------------------------------------------------------------- |
| `L.periods`, `L.tau`, `L.area` | [ω₁, ω₂], ω₂/ω₁, and the area of ℂ/Λ                                                              |
| `L.at(s, t)`                   | sω₁ + tω₂, for any real s and t                                                                   |
| `L.coordinates(z)`             | [s, t] with z = sω₁ + tω₂                                                                         |
| `L.mod(z)`                     | the point congruent to z with s and t in [0, 1)                                                   |
| `L.shortest(z)`                | the point congruent to z nearest to 0                                                             |
| `L.pointsWithin(r)`            | the lattice points with \|ω\| ≤ r, including 0. Rounding decides for points exactly on the circle |
| `L.reduced`                    | a short basis: its `periods`, its `tau` and the `matrix` that leads to it                         |

Rounding can put `mod(z)` beside ω₁ when z is a lattice point. To ask whether z and w are the same point of the torus, test that `L.shortest(z.sub(w)).abs()` is small. So z is in Λ when `L.shortest(z).abs()` is small. Two lattices are equal when their areas agree and both periods of one are in the other.

The reduced τ has |τ| ≥ 1 and −1/2 ≤ Re τ < 1/2, up to rounding. On the edge of this domain rounding decides between two equally short bases. The matrix [[a, b], [c, d]] has integer entries and determinant 1. Then the reduced τ is (aτ + b)/(cτ + d), which is also `halfPlane.act(matrix, tau)` in [Lie groups](../lie/README.md), and the reduced periods are cω₂ + dω₁ and aω₂ + bω₁.

`kleinJ(tau)` is j(τ). Two lattices are the same up to scale and rotation exactly when their j agree.

## Weierstrass's functions

`weierstrass(L)` prepares the constants of L once and returns

|                            |                                                             |
| -------------------------- | ----------------------------------------------------------- |
| `wp(z)`, `wpPrime(z)`      | ℘ and ℘′. For the second derivative, ℘″ = 6℘² − g₂/2        |
| `zeta(z)`, `sigma(z)`      | ζ′ = −℘ and σ′/σ = ζ                                        |
| `point(z)`                 | the point of the curve, in homogeneous coordinates          |
| `parameter([X, Y, W])`     | the inverse of `point`                                      |
| `g2`, `g3`, `discriminant` | g₂, g₃ and g₂³ − 27g₃²                                      |
| `roots`                    | [e₁, e₂, e₃], the values of ℘ at ω₁/2, ω₂/2 and (ω₁ + ω₂)/2 |
| `quasiPeriods`             | [η₁, η₂]                                                    |
| `lattice`                  | L                                                           |

The basis you gave is used for `roots` and `quasiPeriods`. Nothing else depends on it.

**Adding points.** `point(z.add(w))` is the sum of `point(z)` and `point(w)` on the curve. The points of z, w and −z − w lie on a line. The points whose order divides n are `point(L.at(j / n, k / n))` for j, k = 0, …, n − 1. Dividing the curve by a finite group of points adds their z to the lattice. For example ℂ/(Λ + ℤω₁/2) is the quotient by `roots[0]`, and its lattice is `lattice(ω₁/2, ω₂)`.

**Poles.** ℘, ℘′ and ζ throw an `EvaluationError` at a lattice point, as every function of a `Complex` does, and a kit surface turns that into a hole. On the curve nothing is wrong there, so `point` has a value everywhere. Use it to draw the whole torus. Its coordinates are determined up to a common factor. Away from Λ they are [℘(z), ℘′(z), 1], and beside Λ they are divided by ℘′(z). For the affine point, divide by the last one.

**The inverse.** `parameter` is Abel's map ∫ dx/y from the point at infinity. It is defined up to Λ, and the answer is `L.shortest` of any other. Its argument must satisfy the equation to about 8 digits, compared with the size of the cubic near its roots, and otherwise it throws a `RangeError`. To solve ℘(z) = x, choose a root y. The other solution is −z:

```ts
import { sqrt } from 'kit/math/complex'

const E = weierstrass(L)
const x = complex(0.3, 0.4)
const y = sqrt(x.pow(3).mul(4).sub(E.g2.mul(x)).sub(E.g3))
const solution = E.parameter([x, y, 1])
```

## From a curve to its lattice

`periodLattice(g2, g3)` is the lattice of y² = 4x³ − g₂x − g₃, with a reduced basis and Re ω₁ ≥ 0. It throws an `EvaluationError` when g₂³ = 27g₃² to 14 digits, where the curve has a double point. Before that the periods lose digits: when g₂³ and 27g₃² agree to k digits, about 16 − k are left in the longer period. The curve of the lattice is still the given one to 14 digits. **For y² = x³ + ax + b use `periodLattice(-4 * a, -4 * b)`**. Then x = ℘(z) and y = ℘′(z)/2, so the parameter of (x, y) is `parameter([x, 2 * y, 1])`. Back from a lattice, a = −g₂/4 and b = −g₃/4.

For a curve with a given j other than 0 and 1728, take g₂ = g₃ = 27j/(j − 1728).

As g₂ and g₃ move, the reduced basis jumps where a different vector becomes shortest. To follow a basis, replace each old period w by the nearest period of the new lattice M, `w.sub(M.shortest(w))`, as [the cubic curve demo](../../../demos/torus-of-a-cubic/model.ts) does.

## Theta functions

`theta(tau, [a, b])` is a function of z, with real characteristics that are [0, 0] if omitted:

θ[a, b](z, τ) = Σₙ exp(πiτ(n + a)² + 2πi(n + a)(z + b)).

This is Mumford's, for the lattice ℤ + ℤτ. It satisfies θ[a, b](z + 1) = e^{2πia} θ[a, b](z) and θ[a, b](z + τ) = e^{−πiτ − 2πi(z + b)} θ[a, b](z), and vanishes at z = (½ − a)τ + ½ − b. Jacobi's functions in the DLMF have **πz as their argument, and the first has the opposite sign**:

| DLMF §20.2  | Here           |
| ----------- | -------------- |
| θ₁(πz \| τ) | −θ[½, ½](z, τ) |
| θ₂(πz \| τ) | θ[½, 0](z, τ)  |
| θ₃(πz \| τ) | θ[0, 0](z, τ)  |
| θ₄(πz \| τ) | θ[0, ½](z, τ)  |

The N functions θ[k/N, 0](Nz, Nτ) for k = 0, …, N − 1 map the torus to projective space. For N = 3 the image is a cubic:

```ts
const tau = complex(0.2, 0.9)
const three = [0, 1, 2].map(k => theta(tau.mul(3), [k / 3, 0]))
const image = z => three.map(f => f(z.mul(3))) // homogeneous coordinates
```

These coordinates are not those of `point`, and here three points lie on a line when their z add to (1 + τ)/2 modulo Λ.

## Accuracy

Everything is computed in the reduced basis, where at most eight terms of a series matter, and carried back by the exact transformation law. It was compared with the defining series in arithmetic of 80 to 230 digits, without reduction, for 13 lattices with Im τ from 0.02 to 40, in [the tests](../../../test/kit/lattices.test.mjs).

|                                | Relative error                                         |
| ------------------------------ | ------------------------------------------------------ |
| ℘, ℘′, ζ, g₂, g₃, η            | 4 × 10⁻¹⁵ when the periods are not nearly parallel     |
| Δ and j                        | 10⁻¹⁴                                                  |
| σ and θ                        | 5 × 10⁻¹⁵, and more where they are very large or small |
| `parameter(point(z))`          | 10⁻¹⁵ of the shortest period, for reduced Im τ below 3 |
| g₂ and g₃ from `periodLattice` | 3 × 10⁻¹⁴                                              |

Beside a zero of a function, read these as fractions of its usual size. Where it gets worse:

- **Nearly parallel periods.** Errors grow like 1/sin of the angle between ω₁ and ω₂. With ω₁ = 1 and τ = 0.7 + 0.02i they reach 5 × 10⁻¹³. Below 10⁻¹² radians `lattice` throws.
- **Far from 0.** The digits of z that say where it lies in its cell are fewer when |z| is large.
- **Up the cusp.** For large Im τ two branch points come together and x and y barely depend on z in the middle of the cylinder. `parameter` then returns a z whose point agrees with the given one to 14 digits, but z itself is off by up to 10⁻¹¹ at Im τ = 6, 10⁻⁵ at 10, and is meaningless beyond 12. The information is not in x and y. When x is a double root to the last digit, `parameter` throws an `EvaluationError`.
- **Overflow.** `kleinJ` throws when |j| passes 10³⁰⁷, at a reduced Im τ of about 113. The discriminant comes out as 0 near there. The other functions work for Im τ = 1000. σ and θ grow like the exponential of a square, and throw when they overflow.
- **Units.** g₃ and Δ are of degree −6 and −12 in the periods. `weierstrass` throws when they overflow, for periods below about 10⁻²⁵. For periods above 10²⁶ Δ loses its digits and then becomes 0. Scale the lattice first.

## Sources

Series in q from DLMF §23.8 and §27.14, transformation laws of θ from Mumford, _Tata Lectures on Theta I_, reduction by Gauss, the inverse by Carlson's integral R_F (DLMF §19.36) and one Newton step. The reason for each is in its file.

None of these functions can be used inside a [formula](../functions/README.md) yet. For exact normals use ℘′ and ℘″ as [the cubic curve demo](../../../demos/torus-of-a-cubic/model.ts) does.

See it working: [the torus of a cubic](../../../demos/torus-of-a-cubic/main.ts) · [the space of tori](../../../demos/moduli-of-tori/main.ts).
