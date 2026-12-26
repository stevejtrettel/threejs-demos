// The functions of ℂ/Λ, from the series in q of DLMF §23.8. Every lattice is
// ω₁(ℤ + ℤτ) for a reduced basis, and every z is congruent to a point of the
// parallelogram centered at 0. There the terms fall at least as fast as |q|^{n−1/2}.
import { complex, cos, exp, I, sin, type Complex, type Scalar } from '../complex/index.ts'
import { parameter } from './abel.ts'
import { nearestCell, type Lattice } from './lattice.ts'
import { circle, modularForms } from './modular.ts'

const PI = Math.PI

/** Homogeneous coordinates [X : Y : W] of a point of Y²W = 4X³ − g₂XW² − g₃W³.
 * The affine point is x = X/W, y = Y/W, and [0 : 1 : 0] is the point at infinity. */
export type CurvePoint = readonly [X: Complex, Y: Complex, W: Complex]

/** The same, where real numbers will do. */
export type Coordinates = readonly [X: Scalar, Y: Scalar, W: Scalar]

/** Weierstrass's functions for one lattice Λ, and the curve y² = 4x³ − g₂x − g₃. */
export interface Weierstrass {
  readonly lattice: Lattice
  /** 60 Σ ω⁻⁴ over the nonzero ω in Λ. */
  readonly g2: Complex
  /** 140 Σ ω⁻⁶. */
  readonly g3: Complex
  /** g₂³ − 27g₃², never zero for a lattice except by underflow. */
  readonly discriminant: Complex
  /** ℘ at ω₁/2, ω₂/2 and (ω₁ + ω₂)/2, the roots of 4x³ − g₂x − g₃. */
  readonly roots: readonly [Complex, Complex, Complex]
  /** η₁ and η₂, with ζ(z + ω_k) = ζ(z) + η_k. */
  readonly quasiPeriods: readonly [Complex, Complex]
  /** ℘(z), with a pole at each lattice point. */
  wp(z: Scalar): Complex
  /** ℘′(z). */
  wpPrime(z: Scalar): Complex
  /** ζ(z), with ζ′ = −℘. */
  zeta(z: Scalar): Complex
  /** σ(z), with σ′/σ = ζ. It has a simple zero at each lattice point. */
  sigma(z: Scalar): Complex
  /** The point [℘(z) : ℘′(z) : 1] of the curve, which is [0 : 1 : 0] on Λ. */
  point(z: Scalar): CurvePoint
  /** The inverse of `point`, Abel's map. Of all the answers it gives the one nearest to 0. */
  parameter(p: Coordinates): Complex
}

export function weierstrass(L: Lattice): Weierstrass {
  const {
    periods: [w1],
    tau,
    matrix: [[a, b], [c, d]],
  } = L.reduced
  const { E2, E4, E6, Delta } = modularForms(tau)
  const g2 = E4.mul((4 * PI ** 4) / 3).div(w1.pow(4))
  const g3 = E6.mul((8 * PI ** 6) / 27).div(w1.pow(6))
  // η₁ for the lattice ℤ + ℤτ.
  const eta = E2.mul(PI ** 2 / 3)
  const rows = rowSeries(tau)
  const middle = rows(complex(0))
  const constant = sumOver(middle, r => r.mul(r.add(1))).mul(2)

  /** z = mω₁ + nω₂ + uω₁ in the reduced basis, with u near 0. */
  function cell(z: Scalar) {
    const { m, n, rest } = nearestCell(L.reduced, z)
    return { m, n, u: rest.div(w1) }
  }

  /** ζ(z + mω₁ + nω₂) − ζ(z), for the reduced periods. Legendre's relation gives the second. */
  function quasiPeriod(m: number, n: number) {
    const second = eta.mul(tau).sub(I.mul(2 * PI))
    return eta.mul(m).add(second.mul(n)).div(w1)
  }

  /** ℘ and ℘′ of ℤ + ℤτ without their poles, π²/sin² πu and its derivative. */
  function regular(u: Complex) {
    let value = constant
    let slope = complex(0)
    for (const [up, down] of rows(u)) {
      const above = up.mul(up.add(1))
      const below = down.mul(down.add(1))
      value = value.sub(above).sub(below)
      slope = slope.sub(above.mul(up.mul(2).add(1))).add(below.mul(down.mul(2).add(1)))
    }
    return {
      value: value.mul(4 * PI ** 2).sub(PI ** 2 / 3),
      slope: slope.mul(I).mul(8 * PI ** 3),
    }
  }

  function both(u: Complex) {
    const { value, slope } = regular(u)
    const pole = cosecantSquared(u)
    return {
      x: pole
        .mul(PI ** 2)
        .add(value)
        .div(w1.pow(2)),
      y: pole
        .mul(cotangent(u))
        .mul(-2 * PI ** 3)
        .add(slope)
        .div(w1.pow(3)),
    }
  }

  function zeta(z: Scalar) {
    const { m, n, u } = cell(z)
    let sum = complex(0)
    for (const [up, down] of rows(u)) sum = sum.add(down).sub(up)
    const inside = eta
      .mul(u)
      .add(cotangent(u).mul(PI))
      .add(sum.mul(I).mul(2 * PI))
    return inside.div(w1).add(quasiPeriod(m, n))
  }

  function sigma(z: Scalar) {
    const { m, n, u } = cell(z)
    let product = sin(u.mul(PI)).mul(w1).div(PI)
    // The factors are (1 − qⁿe^{2πiu})(1 − qⁿe^{−2πiu})/(1 − qⁿ)², and 1 − t = 1/(1 + r).
    for (const [k, [up, down]] of rows(u).entries()) {
      product = product.mul(middle[k]![0].add(1).pow(2)).div(up.add(1)).div(down.add(1))
    }
    // σ(z₀ + ω) = ±σ(z₀) exp(η(z₀ + ω/2)), DLMF 23.2.17. The sign is + when ω/2 is in Λ.
    const halfway = u.add(tau.mul(n).add(m).mul(0.5)).mul(w1)
    const growth = eta.mul(u).mul(u).mul(0.5).add(quasiPeriod(m, n).mul(halfway))
    const even = m % 2 === 0 && n % 2 === 0
    return product.mul(exp(growth)).mul(even ? 1 : -1)
  }

  function point(z: Scalar): CurvePoint {
    const { u } = cell(z)
    if (u.abs() > 0.1) {
      const { x, y } = both(u)
      return [x, y, complex(1)]
    }
    // Near the pole, multiply ℘ = s⁻² + … and ℘′ = −2 cos(πu) s⁻³ + … by s³, for
    // s = sin(πu)/π, and then divide by the second, which is close to −2.
    const s = sin(u.mul(PI)).div(PI)
    const cube = s.pow(3)
    const { value, slope } = regular(u)
    const X = value.mul(cube).add(s).mul(w1)
    const Y = slope.mul(cube).sub(cos(u.mul(PI)).mul(2))
    return [X.div(Y), complex(1), cube.mul(w1.pow(3)).div(Y)]
  }

  const wp = (z: Scalar) => both(cell(z).u).x
  const wpPrime = (z: Scalar) => both(cell(z).u).y
  const [omega1, omega2] = L.periods
  const curve = {
    lattice: L,
    g2,
    g3,
    discriminant: Delta.mul(
      complex(2 * PI)
        .div(w1)
        .pow(12),
    ),
    roots: [omega1, omega2, omega1.add(omega2)].map(w => wp(w.mul(0.5))) as [
      Complex,
      Complex,
      Complex,
    ],
    // The given periods are aω₁ − cω₂ and dω₂ − bω₁ in the reduced ones.
    quasiPeriods: [quasiPeriod(a, -c), quasiPeriod(-b, d)] as const,
    wp,
    wpPrime,
    zeta,
    sigma,
    point,
  }
  return { ...curve, parameter: p => parameter(curve, p) }
}

type Rows = readonly (readonly [up: Complex, down: Complex])[]

/**
 * Every series here is a sum over n = 1, 2, … of terms in t = qⁿe^{±2πiu}, one
 * term for each row of the lattice above and below 0. This gives r = t/(1 − t)
 * for both signs. Then t/(1 − t)² = r(1 + r), and its derivative in log t is
 * r(1 + r)(1 + 2r).
 */
function rowSeries(tau: Complex) {
  const q = circle(tau)
  // Each t is smaller than the last by the factor |q|. Stop when that has reached
  // e^{−39} ≈ 10⁻¹⁷ relative to the first, because ℘′ can be as small as the first.
  const count = Math.ceil(39 / (2 * PI * tau.im))
  return (u: Complex): Rows => {
    let up = circle(tau.add(u))
    let down = circle(tau.sub(u))
    return Array.from({ length: count }, () => {
      const row = [up.div(up.neg().add(1)), down.div(down.neg().add(1))] as const
      up = up.mul(q)
      down = down.mul(q)
      return row
    })
  }
}

/** Σ f(r) over the rows above 0. */
function sumOver(rows: Rows, f: (r: Complex) => Complex) {
  return rows.reduce((sum, [up]) => sum.add(f(up)), complex(0))
}

// Far from the real axis sin and cos overflow and 1/sin² does not. Write it in
// w = e^{±2πiu} with |w| < 1 there. Near the axis 1 − w would lose digits.
function cosecantSquared(u: Complex) {
  if (Math.abs(u.im) < 1) return complex(1).div(sin(u.mul(PI)).pow(2))
  const w = circle(u.im > 0 ? u : u.neg())
  return w.mul(-4).div(w.sub(1).pow(2))
}

function cotangent(u: Complex) {
  if (Math.abs(u.im) < 1) return cos(u.mul(PI)).div(sin(u.mul(PI)))
  const w = circle(u.im > 0 ? u : u.neg())
  return I.mul(u.im > 0 ? 1 : -1)
    .mul(w.add(1))
    .div(w.sub(1))
}
