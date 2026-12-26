import { EvaluationError } from './domain.ts'
import { curve } from './maps.ts'
import { Vec3 } from './values.ts'

/**
 * The oriented Euclidean circle over a unit base point, in the identity
 * window of src/math/hopf/HopfChart.ts. No clipping or display scale.
 * The north fiber projects to a line, outside the domain of this function.
 *
 * Set (z1,z2) = (b exp(iq), a exp(i(q-θ))) with q increasing. The window
 * is (Re z2, -Re z1, Im z2)/(1+Im z1). Taking θ as base longitude,
 * e1=(a cosθ,-b,-a sinθ), e2=(sinθ,0,cosθ) are orthonormal. In this
 * plane the projected orbit is (-sin u, cos u-b)/a, where u is central
 * angle measured from the point nearest the origin, not the phase q.
 */
export function hopfCircle(base: Vec3) {
  const { x, y, z } = base
  const length = Math.hypot(x, y, z)
  if (!Number.isFinite(length) || Math.abs(length - 1) > 1e-12) {
    throw new RangeError('Expected a unit vector on the Hopf base sphere')
  }
  const rho = Math.hypot(x, y)
  if (!rho && z > 0) throw new EvaluationError('outside', 'hopfCircle', x, y, z)
  const c = rho ? x / rho : 1,
    s = rho ? y / rho : 0
  // Compute the smaller half-angle component from rho, avoiding cancellation
  // even if floating-point z has already rounded to ±1.
  const large = Math.sqrt((1 + Math.abs(z) / length) / 2)
  const small = rho / (2 * large * length)
  const a = z > 0 ? small : large
  const b = z > 0 ? large : small
  if (!Number.isFinite(1 / a)) throw new EvaluationError('nonfinite', 'hopfCircle', x, y, z)
  const centered = (u: number) => (u > Math.PI ? u - 2 * Math.PI : u)
  const circle = curve([0, 2 * Math.PI], angle => {
    const u = centered(angle)
    const sin = Math.sin(u)
    // (cos u-b)/a with 1-b = a²/(1+b).
    const v = a / (1 + b) - (2 * Math.sin(u / 2) ** 2) / a
    return [s * v - c * sin, (b * sin) / a, c * v + s * sin]
  })
  return Object.assign(circle, {
    center: new Vec3((-s * b) / a, 0, (-c * b) / a),
    axis: new Vec3(-c * b, -a, s * b),
    radius: 1 / a,
    // Stereographic length multiplier (1-b cos u)/a².
    magnification(u: number) {
      if (!circle.domain.contains(u)) throw new EvaluationError('outside', 'magnification', u)
      const m = 1 / (1 + b) + 2 * b * (Math.sin(centered(u) / 2) / a) ** 2
      if (!Number.isFinite(m)) throw new EvaluationError('nonfinite', 'magnification', u)
      return m
    },
  })
}
