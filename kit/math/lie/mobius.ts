import type { Triple } from '../domain.ts'
import { abs, add, type Complex, divide, infinity, isInfinite, mul, neg, scale, sqrt, sub, zero } from './complex.ts'
import { checkSL2C, sinhSquared, type SL2C } from './sl2c.ts'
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
    const r = 1 / size
    const [x, y] = isInfinite(z) ? zero : scale(r, scale(r, z))
    const s = 1 + r * r
    return [(2 * x) / s, (2 * y) / s, (1 - r * r) / s]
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

/** The type of the Möbius map. Here hyperbolic means loxodromic without rotation.
 * A map is called parabolic when rounding could hide the difference. */
export function classify(g: SL2C | SL2R): MobiusClass {
  const complex = isReal(g) ? SL2R.toSL2C(g) : g
  checkSL2C(complex)
  const [[a, b], [c, d]] = complex
  if (abs(sub(a, d)) + abs(b) + abs(c) <= 1e-13) return 'identity'
  const { value, rounding } = sinhSquared(complex)
  if (abs(value) <= rounding) return 'parabolic'
  const [x, y] = value
  // An elliptic map has trace in (-2, 2), a hyperbolic one has real trace outside [-2, 2].
  if (Math.abs(y) > rounding || x < -1 - rounding) return 'loxodromic'
  return x < 0 ? 'elliptic' : 'hyperbolic'
}

function isReal(g: SL2C | SL2R): g is SL2R {
  return typeof g[0][0] === 'number'
}

/** The isolated fixed points: two, or one if g is parabolic, or none if g is ±1. */
function fixedPoints(g: SL2C): Complex[] {
  const type = classify(g)
  if (type === 'identity') return []
  const [[a, b], [c, d]] = g
  const half = scale(0.5, sub(a, d))
  // The roots of cz² + (d - a)z - b = 0 are q/c and -b/q, where q = half ± root.
  // The larger choice of q avoids cancellation.
  const root = type === 'parabolic' ? zero : sqrt(sinhSquared(g).value)
  const plus = add(half, root)
  const minus = sub(half, root)
  const q = abs(plus) > abs(minus) ? plus : minus
  if (type !== 'parabolic') return [divide(q, c), divide(neg(b), q)]
  return [abs(c) > abs(b) ? divide(q, c) : divide(neg(b), q)]
}

/** The complex numbers with infinity, where SL(2,C) acts by Möbius maps. */
export const riemannSphere = { act, toSphere, fromSphere, fixedPoints, infinity }
