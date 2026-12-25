import type { Vector } from './equations.ts'
import type { Mechanism } from './mechanism.ts'
import { orthonormal, rigidity } from './rigidity.ts'

// Near a regular pose the poses form a surface in the space of joint positions,
// of some dimension, with the kinetic metric W. These are its tangent vectors,
// second fundamental form and curvature. No coordinates on it are needed.

/** Velocities that the bars allow, orthonormal in the kinetic metric. */
export function motions(arm: Mechanism, pose: Vector): Vector[] {
  arm.at(pose)
  const { skeleton, equations, metric } = arm
  return orthonormal(metric, rigidity(skeleton, equations, pose, 1e-9).kernel())
}

/** The second fundamental form II(v, w) = −W⁻¹ Jᵀ A⁻¹ D²c(v, w), A = J W⁻¹ Jᵀ,
 * for allowed velocities. II(v, v) is the acceleration of free motion. */
export function secondForm(arm: Mechanism, pose: Vector, v: Vector, w: Vector): Vector {
  const { equations, metric } = arm
  const s = arm.at(pose).balance(equations.second(v, w))
  return metric.raise(equations.forces(equations.directions(pose), s)).map(x => -x)
}

/** The curvature of the plane spanned by two allowed velocities, by Gauss's
 * equation ⟨II(v, v), II(w, w)⟩ − |II(v, w)|². */
export function sectionalCurvature(arm: Mechanism, pose: Vector, v: Vector, w: Vector) {
  const area = arm.inner(v, v)*arm.inner(w, w) - arm.inner(v, w)**2
  if (!(area > 1e-12*arm.inner(v, v)*arm.inner(w, w))) throw new RangeError('Expected two independent velocities')
  const vw = secondForm(arm, pose, v, w)
  const vv = secondForm(arm, pose, v, v)
  const ww = secondForm(arm, pose, w, w)
  return (arm.inner(vv, ww) - arm.inner(vw, vw))/area
}

/** Gaussian curvature, where the poses form a surface of dimension two. */
export function gaussCurvature(arm: Mechanism, pose: Vector) {
  const basis = motions(arm, pose)
  if (basis.length !== 2) {
    throw new RangeError(`Gaussian curvature needs two degrees of freedom, not ${basis.length}`)
  }
  return sectionalCurvature(arm, pose, basis[0]!, basis[1]!)
}
