import type { Triple } from '../domain.ts'
import { complex, type Complex } from '../complex/complex.ts'
import { sqrt } from '../complex/elementary.ts'
import { homogeneous, infinity, ratio, type SpherePoint } from '../complex/sphere.ts'
import { checkSL2C, sinhSquared, type SL2C } from './sl2c.ts'
import { SL2R } from './sl2r.ts'

/** z ↦ (az + b)/(cz + d) on the complex numbers together with infinity. */
function act(g: SL2C, p: SpherePoint): SpherePoint {
  checkSL2C(g)
  const [[a, b], [c, d]] = g
  const [w, z] = homogeneous(p)
  return ratio(a.mul(w).add(b.mul(z)), c.mul(w).add(d.mul(z)))
}

/** Stereographic projection to the unit sphere, with 0 at the south pole and
 * infinity at the north pole. */
function toSphere(p: SpherePoint): Triple {
  if (p === infinity) return [0, 0, 1]
  const size = p.abs()
  // Outside the unit disk, use 1/z̄ to avoid overflow in |z|².
  if (size > 1) {
    const r = 1 / size
    const s = 1 + r * r
    return [(2 * r * (p.re * r)) / s, (2 * r * (p.im * r)) / s, (1 - r * r) / s]
  }
  const s = 1 + size * size
  return [(2 * p.re) / s, (2 * p.im) / s, (size * size - 1) / s]
}

function fromSphere([x, y, z]: Triple): SpherePoint {
  if (!(Math.abs(Math.hypot(x, y, z) - 1) < 1e-9)) throw new RangeError('Expected a unit vector')
  // (x + iy)/(1 - z), or the same number as (1 + z)/(x - iy) near the north pole.
  return z < 0 ? complex(x / (1 - z), y / (1 - z)) : ratio(1 + z, complex(x, -y))
}

export type MobiusClass = 'identity' | 'elliptic' | 'parabolic' | 'hyperbolic' | 'loxodromic'

/** The type of the Möbius map. Here hyperbolic means loxodromic without rotation.
 * A map is called parabolic when rounding could hide the difference. */
export function classify(g: SL2C | SL2R): MobiusClass {
  const h = isReal(g) ? SL2R.toSL2C(g) : g
  checkSL2C(h)
  const [[a, b], [c, d]] = h
  if (a.sub(d).abs() + b.abs() + c.abs() <= 1e-13) return 'identity'
  const { value, rounding } = sinhSquared(h)
  if (value.abs() <= rounding) return 'parabolic'
  const { re: x, im: y } = value
  // An elliptic map has trace in (-2, 2), a hyperbolic one has real trace outside [-2, 2].
  if (Math.abs(y) > rounding || x < -1 - rounding) return 'loxodromic'
  return x < 0 ? 'elliptic' : 'hyperbolic'
}

function isReal(g: SL2C | SL2R): g is SL2R {
  return typeof g[0][0] === 'number'
}

/** The isolated fixed points: two, or one if g is parabolic, or none if g is ±1. */
function fixedPoints(g: SL2C): SpherePoint[] {
  const type = classify(g)
  if (type === 'identity') return []
  const [[a, b], [c, d]] = g
  const half = a.sub(d).mul(0.5)
  // The roots of cz² + (d - a)z - b = 0 are q/c and -b/q, where q = half ± root.
  // The larger choice of q avoids cancellation.
  const root: Complex = type === 'parabolic' ? complex(0) : sqrt(sinhSquared(g).value)
  const plus = half.add(root)
  const minus = half.sub(root)
  const q = plus.abs() > minus.abs() ? plus : minus
  if (type !== 'parabolic') return [ratio(q, c), ratio(b.neg(), q)]
  return [c.abs() > b.abs() ? ratio(q, c) : ratio(b.neg(), q)]
}

/** The complex numbers with infinity, where SL(2,C) acts by Möbius maps. */
export const riemannSphere = { act, toSphere, fromSphere, fixedPoints }
