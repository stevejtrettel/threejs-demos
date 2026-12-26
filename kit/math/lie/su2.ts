import type { Triple } from '../domain.ts'
import { complex } from '../complex/complex.ts'
import type { SL2C } from './sl2c.ts'
import type { SO3 } from './so3.ts'
import { add, cross, scale } from '../points.ts'
import { polar } from './triple.ts'

/** A unit quaternion w + xi + yj + zk, also a point of the 3-sphere. */
export type SU2 = readonly [w: number, x: number, y: number, z: number]

function checkUnit(q: SU2): void {
  // Loose enough for a quaternion that has been through single precision.
  if (!(Math.abs(Math.hypot(...q) - 1) < 1e-5)) {
    throw new RangeError(`Expected a unit quaternion, received (${q})`)
  }
}

function mul(p: SU2, q: SU2): SU2 {
  const [a, b, c, d] = p
  const [w, x, y, z] = q
  return [
    a * w - b * x - c * y - d * z,
    a * x + b * w + c * z - d * y,
    a * y - b * z + c * w + d * x,
    a * z + b * y - c * x + d * w,
  ]
}

function inverse([w, x, y, z]: SU2): SU2 {
  return [w, -x, -y, -z]
}

/** exp(tξ) = cos(θ/2) + sin(θ/2) n, where tξ = θn. It covers the rotation by
 * θ about n, so it reaches -1 after one full turn and 1 after two. */
function exp(xi: Triple, t = 1): SU2 {
  const { length: angle, direction } = polar(scale(t, xi))
  return [Math.cos(angle / 2), ...scale(Math.sin(angle / 2), direction)]
}

/** The shortest logarithm, of length less than 2π. Every vector of length 2π
 * exponentiates to -1, so there is no logarithm to prefer there. */
function log(q: SU2): Triple {
  checkUnit(q)
  const [w, x, y, z] = q
  const { length: sine, direction } = polar([x, y, z])
  // This close to -1 the direction is only rounding error.
  if (sine < 1e-14 && w < 0)
    throw new RangeError('-1 in SU(2) has a whole sphere of shortest logarithms')
  return scale(2 * Math.atan2(sine, w), direction)
}

/** The rotation v ↦ q v q⁻¹ of the imaginary quaternions, by Rodrigues' formula
 * v + 2w (u × v) + 2u × (u × v) with q = w + u. Both q and -q give the same one. */
function act(q: SU2, v: Triple): Triple {
  checkUnit(q)
  const [w, x, y, z] = q
  const u: Triple = [x, y, z]
  const uv = scale(2, cross(u, v))
  return add(v, add(scale(w, uv), cross(u, uv)))
}

/** The rotation that q covers. */
function toSO3(q: SU2): SO3 {
  checkUnit(q)
  const [w, x, y, z] = q
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
    [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
    [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
  ]
}

/** The matrix (α, -β̄; β, ᾱ) with α = w + iz and β = y + ix. As a Möbius map it
 * is the rotation act(q, ·) of the Riemann sphere. */
function toSL2C(q: SU2): SL2C {
  checkUnit(q)
  const [w, x, y, z] = q
  return [
    [complex(w, z), complex(-y, x)],
    [complex(y, x), complex(w, -z)],
  ]
}

const identity: SU2 = [1, 0, 0, 0]

/** Unit quaternions. The Lie algebra is R³, with the same vectors as SO(3). */
export const SU2 = {
  identity,
  mul,
  inverse,
  exp,
  log,
  act,
  toSO3,
  toSL2C,
  Ad: act,
}
