import { EvaluationError, type Triple } from '../domain.ts'
import { curve, type Curve } from '../maps.ts'
import { SU2 } from './su2.ts'

/** The Hopf map S³ → S², q ↦ q k q⁻¹, where the rotation q takes the north pole.
 * The fiber through q is q exp(t e₃) for 0 ≤ t < 4π. With z₁ = w + iz and
 * z₂ = y + ix this is the point z₁/z₂ of the Riemann sphere. */
export function hopf(q: SU2): Triple {
  return SU2.act(q, [0, 0, 1])
}

/** A point of the fiber over the unit vector p: the shortest rotation taking
 * the north pole to p. It is continuous except at the south pole. No choice of
 * points can be continuous on the whole sphere. */
export function hopfLift([x, y, z]: Triple): SU2 {
  const length = Math.hypot(x, y, z)
  if (!(Math.abs(length - 1) < 1e-9)) throw new RangeError('Expected a unit vector')
  const rho = Math.hypot(x, y)
  if (rho === 0 && z < 0) return [0, 1, 0, 0]
  // Before scaling, 1 + z - yi + xj. Avoid the cancellation in 1 + z near the south pole.
  const w = z > 0 ? 1 + z : (rho * rho) / (1 - z)
  const size = Math.hypot(w, rho)
  return [w / size, -y / size, x / size, 0]
}

/** The fiber over the unit vector p, once around, as a curve in S³. */
export function hopfFiber(p: Triple): Curve<SU2> {
  const start = hopfLift(p)
  return curve([0, 4 * Math.PI], t => SU2.mul(start, SU2.exp([0, 0, 1], t)))
}

/** Stereographic projection of S³ from -k onto the space with coordinates
 * (y, -w, x). This view, from World and the Hopf demos, draws the fiber over the
 * north pole as the vertical axis and the fiber over the south pole as the unit
 * circle around it. `hopfCircle` gives the images of the fibers directly. */
export function hopfWindow([w, x, y, z]: SU2): Triple {
  const height = z > 0 ? 1 + z : (w * w + x * x + y * y) / (1 - z)
  if (height === 0) throw new EvaluationError('outside', 'hopfWindow', w, x, y, z)
  return [y / height, -w / height, x / height]
}

/** Stereographic projection of S³ from -1, taking 1 to the origin and the
 * imaginary unit quaternions to the unit sphere. */
export function stereographic([w, x, y, z]: SU2): Triple {
  // Near -1 use 1 + w = |v|²/(1 - w), where v is the imaginary part.
  const height = w > 0 ? 1 + w : (x * x + y * y + z * z) / (1 - w)
  if (height === 0) throw new EvaluationError('outside', 'stereographic', w, x, y, z)
  return [x / height, y / height, z / height]
}
