import type { Pair } from '../domain.ts'
import { asComplex, type Complex, type Scalar } from '../complex/complex.ts'
import { reduceBasis, type Periods, type ReducedBasis } from './reduce.ts'

/** The lattice ℤω₁ + ℤω₂ in the complex plane, with the basis it was given. */
export interface Lattice {
  readonly periods: Periods
  /** ω₂/ω₁, in the upper half-plane. */
  readonly tau: Complex
  /** The area of the parallelogram on ω₁ and ω₂, which is the area of ℂ/Λ. */
  readonly area: number
  /** A basis of short periods, and the integer matrix that leads to it. */
  readonly reduced: ReducedBasis
  /** The point sω₁ + tω₂. */
  at(s: number, t: number): Complex
  /** The real numbers s and t with z = sω₁ + tω₂. */
  coordinates(z: Scalar): Pair
  /** The point congruent to z with coordinates in [0, 1), up to rounding. */
  mod(z: Scalar): Complex
  /** The point congruent to z that is nearest to 0. Two numbers are congruent when
   * this is 0 for their difference. */
  shortest(z: Scalar): Complex
  /** The lattice points with |ω| ≤ radius, in no particular order. */
  pointsWithin(radius: number): Complex[]
}

/** The lattice ℤω₁ + ℤω₂, for ω₂/ω₁ in the upper half-plane. */
export function lattice(omega1: Scalar, omega2: Scalar): Lattice {
  const periods = checkPeriods(asComplex(omega1), asComplex(omega2))
  const [w1, w2] = periods
  const tau = w2.div(w1)
  const { shifts: _, ...reduced } = reduceBasis(periods)

  function at(s: number, t: number) {
    return w1.mul(s).add(w2.mul(t))
  }
  function coordinates(z: Scalar) {
    return coordinatesIn(periods, tau, z)
  }
  function mod(z: Scalar) {
    const [s, t] = coordinates(z)
    return asComplex(z).sub(at(Math.floor(s), Math.floor(t)))
  }
  return {
    periods,
    tau,
    area: w1.abs() * w1.abs() * tau.im,
    reduced,
    at,
    coordinates,
    mod,
    shortest: z => shortest(reduced, z),
    pointsWithin: radius => pointsWithin(reduced, radius),
  }
}

/** Throws unless ω₂/ω₁ is in the upper half-plane and far enough from the real axis. */
export function checkPeriods(w1: Complex, w2: Complex): Periods {
  if (w1.abs() === 0 || w2.abs() === 0) throw new RangeError('A period cannot be 0')
  const ratio = w2.div(w1)
  // Reducing the basis loses digits in proportion to 1/|sin| of this angle.
  const sine = ratio.im / ratio.abs()
  if (Math.abs(sine) < 1e-12)
    throw new RangeError('The periods are parallel, or too nearly so to find their lattice')
  if (sine < 0) throw new RangeError('Expected ω₂/ω₁ in the upper half-plane. Exchange the periods')
  return [w1, w2]
}

function coordinatesIn([w1]: Periods, tau: Complex, z: Scalar): Pair {
  const { re, im } = asComplex(z).div(w1)
  const t = im / tau.im
  return [re - t * tau.re, t]
}

/** Integers m and n, and the rest of z = mω₁ + nω₂ + rest, with the coordinates
 * of the rest between −1/2 and 1/2. */
export function nearestCell({ periods, tau }: ReducedBasis, z: Scalar) {
  const [m, n] = coordinatesIn(periods, tau, z).map(Math.round) as [number, number]
  const rest = asComplex(z).sub(periods[0].mul(m)).sub(periods[1].mul(n))
  return { m, n, rest }
}

// In a reduced basis the nearest lattice point is a corner of the cell of z or
// one step away.
function shortest(basis: ReducedBasis, z: Scalar) {
  const [w1, w2] = basis.periods
  const { rest } = nearestCell(basis, z)
  let best = rest
  for (const m of [-1, 0, 1]) {
    for (const n of [-1, 0, 1]) {
      const other = rest.add(w1.mul(m)).add(w2.mul(n))
      if (other.abs() < best.abs()) best = other
    }
  }
  return best
}

function pointsWithin({ periods: [w1, w2], tau }: ReducedBasis, radius: number) {
  // Measure in units of |ω₁|. The row nω₂ + ℤω₁ has height n Im τ.
  const r = radius / w1.abs()
  if (!(r >= 0 && r + (r * r) / tau.im < 1e6))
    throw new RangeError('Expected a radius with fewer than about 3 million points')
  const points: Complex[] = []
  const rows = Math.floor(r / tau.im)
  for (let n = -rows; n <= rows; n++) {
    const reach = Math.sqrt(r * r - (n * tau.im) ** 2)
    const center = -n * tau.re
    for (let m = Math.ceil(center - reach); m <= center + reach; m++) {
      points.push(w1.mul(m).add(w2.mul(n)))
    }
  }
  return points
}
