import type { Triple } from '../domain.ts'
import { abs, add, type Complex, divide, infinity, isInfinite, mul, neg, scale, sqrt, sub, zero } from './complex.ts'
import { checkSL2C, type SL2C } from './sl2c.ts'
import { SL2R } from './sl2r.ts'

function checkPoint(z: Complex): void {
  if (Number.isNaN(z[0]) || Number.isNaN(z[1])) throw new RangeError('Expected a complex number or infinity')
}

/** z ↦ (az + b)/(cz + d) on the complex numbers together with infinity. */
function act(g: SL2C, z: Complex): Complex {
  checkSL2C(g)
  checkPoint(z)
  const [[a, b], [c, d]] = g
  if (isInfinite(z)) return divide(a, c)
  return divide(add(mul(a, z), b), add(mul(c, z), d))
}

/** Stereographic projection to the unit sphere, with 0 at the south pole and
 * infinity at the north pole. */
function toSphere(z: Complex): Triple {
  checkPoint(z)
  const size = abs(z)
  // Outside the unit disk, use 1/z̄ to avoid overflow in |z|².
  if (size > 1) {
    const [x, y] = isInfinite(z) ? [0, 0] : [z[0] / size / size, z[1] / size / size]
    const s = 1 + 1 / size / size
    return [(2 * x) / s, (2 * y) / s, (1 - 1 / size / size) / s]
  }
  const s = 1 + size * size
  return [(2 * z[0]) / s, (2 * z[1]) / s, (size * size - 1) / s]
}

function fromSphere([x, y, z]: Triple): Complex {
  if (!(Math.abs(Math.hypot(x, y, z) - 1) < 1e-9)) throw new RangeError('Expected a unit vector')
  // (x + iy)/(1 - z), or the same number as (1 + z)/(x - iy) near the north pole.
  return z < 0 ? [x / (1 - z), y / (1 - z)] : divide([1 + z, 0], [x, -y])
}

export type MobiusClass = 'identity' | 'elliptic' | 'parabolic' | 'hyperbolic' | 'loxodromic'

/** The discriminant tr² - 4 of the fixed point equation cz² + (d - a)z - b = 0,
 * set to zero when it is no larger than the rounding error in computing it. */
function discriminant(g: SL2C) {
  checkSL2C(g)
  const [[a, b], [c, d]] = g
  const difference = sub(a, d)
  const value = add(mul(difference, difference), scale(4, mul(b, c)))
  const entries = Math.max(abs(a), abs(b), abs(c), abs(d))
  const rounding = 1e-13 * entries * (abs(difference) + abs(b) + abs(c))
  return { value: abs(value) <= rounding ? zero : value, rounding }
}

/** The type of the Möbius map. Here hyperbolic means loxodromic without rotation.
 * Rounding decides near a boundary, so a map within about 1e-13 of parabolic is
 * called parabolic. */
export function classify(g: SL2C | SL2R): MobiusClass {
  const complex = isReal(g) ? SL2R.toSL2C(g) : g
  const { value, rounding } = discriminant(complex)
  const [[a, b], [c, d]] = complex
  if (abs(sub(a, d)) + abs(b) + abs(c) <= 1e-13) return 'identity'
  if (abs(value) === 0) return 'parabolic'
  const [x, y] = value
  // An elliptic map has trace in (-2, 2), a hyperbolic one has real trace outside [-2, 2].
  if (Math.abs(y) > rounding || x < -4 - rounding) return 'loxodromic'
  return x < 0 ? 'elliptic' : 'hyperbolic'
}

function isReal(g: SL2C | SL2R): g is SL2R {
  return typeof g[0][0] === 'number'
}

/** The isolated fixed points: two, or one if g is parabolic, or none if g is ±1. */
function fixedPoints(g: SL2C): Complex[] {
  if (classify(g) === 'identity') return []
  const [[a, b], [c, d]] = g
  const difference = sub(a, d)
  const root = sqrt(discriminant(g).value)
  // The fixed points are q/c and -b/q. The larger choice of q avoids cancellation.
  const plus = scale(0.5, add(difference, root))
  const minus = scale(0.5, sub(difference, root))
  const q = abs(plus) > abs(minus) ? plus : minus
  if (abs(root) > 0) return [divide(q, c), divide(neg(b), q)]
  return [abs(c) > abs(b) ? divide(q, c) : divide(neg(b), q)]
}

/** The complex numbers with infinity, where SL(2,C) acts by Möbius maps. */
export const riemannSphere = { act, toSphere, fromSphere, fixedPoints, infinity }
