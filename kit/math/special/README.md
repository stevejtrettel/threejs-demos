# Special functions

**Conventions.** `sphericalHarmonic(l, m, θ, φ)` takes θ from the north pole and φ around the axis. The harmonics are orthonormal on the unit sphere, ∫ |Y|² sin θ dθ dφ = 1, and include the Condon–Shortley sign, so Y₁¹ = −√(3/8π) sin θ e^{iφ}. The real harmonics are orthonormal too, without that sign: `realSphericalHarmonic(1, m, θ, φ)` is √(3/4π) times x, y, z for m = 1, −1, 0.

```ts
import { besselJ, besselZero, hydrogenOrbital, sphericalHarmonic } from 'kit/math/special'

// A drum of radius 1. This mode has two nodal diameters and one nodal circle inside the rim.
const j = besselZero(2, 2) // 8.417244140399864
const mode = (r, θ) => besselJ(2, j * r) * Math.cos(2 * θ)
mode(1, 0) // 0 on the rim, up to rounding
// Its angular frequency is j times the wave speed. For radius a, use j r/a and j c/a.

sphericalHarmonic(4, 2, 0.3, 1.1) // a Complex number, with .re, .im and .abs()
hydrogenOrbital(3, 2, 1, 5, 0.3, 1.1) // ψ₃₂₁ at r = 5 Bohr radii, also Complex
```

| Function                            | Meaning                                           | Allowed                     |
| ----------------------------------- | ------------------------------------------------- | --------------------------- |
| `besselJ(n, x)`                     | J_n(x)                                            | any integer n, any real x   |
| `besselZero(n, k)`                  | the k-th positive zero of J_n, k = 1, 2, …        | n ≥ 0                       |
| `legendre(l, x)`                    | the polynomial P_l(x)                             | l ≥ 0, any real x           |
| `associatedLegendre(l, m, x)`       | P_l^m(x), with the Condon–Shortley sign           | \|m\| ≤ l ≤ 150, −1 ≤ x ≤ 1 |
| `normalizedLegendre(l, m, θ)`       | the θ factor of Y_l^m, so Y_l^m = this × e^{imφ}  | \|m\| ≤ l ≤ 1900            |
| `laguerre(n, α, x)`                 | L_n^{(α)}(x), with α = 0 for the plain polynomial | n ≥ 0, α > −1               |
| `sphericalHarmonic(l, m, θ, φ)`     | Y_l^m, a `Complex`                                | \|m\| ≤ l ≤ 1900            |
| `realSphericalHarmonic(l, m, θ, φ)` | cos mφ for m > 0, sin \|m\|φ for m < 0            | \|m\| ≤ l ≤ 1900            |
| `hydrogenRadial(n, l, r)`           | R_{nl}(r), with ∫ R² r² dr = 1                    | 0 ≤ l < n ≤ 100, r ≥ 0      |
| `hydrogenOrbital(n, l, m, r, θ, φ)` | R_{nl}(r) Y_l^m(θ, φ), a `Complex`                | the same, \|m\| ≤ l         |

Angles are in radians. Lengths for hydrogen are in Bohr radii, and the energy of level n is −1/2n² hartree. For the usual pictures of real orbitals multiply `hydrogenRadial(n, l, r)` by `realSphericalHarmonic(l, m, θ, φ)`.

A bad order throws a `RangeError`. A bad argument or an overflow throws an `EvaluationError` from `kit/math`, which kit surfaces turn into a hole. Methods for the complex results are in [complex](../complex/README.md).

## Useful formulas

- Derivative: J_n′(x) = (J_{n−1}(x) − J_{n+1}(x))/2.
- Norm of a drum mode: ∫₀¹ J_n(jr)² r dr = J_{n+1}(j)²/2 at a zero j of J_n. Over the disk, multiply by 2π for n = 0 and by π for a mode with cos nθ or sin nθ, n > 0.
- Expanding a radial shape f(r) = Σ c_k J₀(j_k r) on the unit disk: c_k = 2/J₁(j_k)² ∫₀¹ f(r) J₀(j_k r) r dr.
- Electron density: `hydrogenOrbital(n, l, m, r, θ, φ).abs() ** 2`, per cubic Bohr radius. The axis θ = 0 and the nucleus r = 0 are ordinary points.
- The function r^l Y_l^m is harmonic in space, and Y_l^m has eigenvalue −l(l+1) for the Laplacian on the sphere.

## Accuracy

Measured against exact series in long arithmetic, published tables, quadrature and the addition theorem, in [the tests](../../../test/kit/special.test.mjs).

| Function             | Tested range                                  | Error                                                                                                               |
| -------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `besselJ`            | n ≤ 1500, x ≤ 3000, and x = 10¹⁰ for n = 0, 1 | below 3 × 10⁻¹⁴ of the amplitude √(2/πx) for x > n, and of the value itself for x < n                               |
| `besselZero`         | n ≤ 500, k ≤ 100                              | relative 2 × 10⁻¹⁵                                                                                                  |
| `legendre`           | l ≤ 4000 on [−1, 1]                           | relative 2 × 10⁻¹³ for \|x\| ≤ 0.999, growing to 4 × 10⁻¹⁰ beside ±1 at l = 4000                                    |
| `associatedLegendre` | \|m\| ≤ l ≤ 150                               | relative 2 × 10⁻¹³                                                                                                  |
| spherical harmonics  | l ≤ 1900                                      | the addition theorem holds to 10⁻¹² at mid-latitudes. Near a pole the relative error grows to 5 × 10⁻¹¹ at l = 1900 |
| `laguerre`           | n ≤ 1000                                      | relative 10⁻¹² for n ≤ 300. At n = 1000 it grows to 3 × 10⁻¹¹ as x → 0                                              |
| hydrogen             | n ≤ 100                                       | norm and mean radius to 10⁻¹¹                                                                                       |

Near a zero of a function its absolute error stays small, but its relative error cannot. `besselJ` loses digits slowly beyond the tested orders, with an error of 10⁻¹³ at n = x = 10⁵. A value below 10⁻³⁰⁸ comes out as 0 or with few digits.

`besselJ` takes about n + x steps, or n steps when n ≤ x. `besselZero` searches by counting zeros and takes about 25 passes of length j, so compute zeros once, outside a drawing loop.

## Sources

Formulas are from the [NIST Digital Library of Mathematical Functions](https://dlmf.nist.gov), cited by equation number in each file. The Bessel functions use Miller's backward recurrence and the Hankel expansion. The zeros come from counting eigenvalues of a tridiagonal matrix (Ikebe, Kikuchi and Fujishiro, 1991). The normalized Legendre recurrence is from Holmes and Featherstone, 2002.
