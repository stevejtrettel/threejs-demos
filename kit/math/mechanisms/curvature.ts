import { add, largest, type Vector } from './equations.ts'
import type { Mechanism } from './mechanism.ts'
import { Locked, type RegularPose } from './pose.ts'
import { orthonormal, rigidity } from './rigidity.ts'

// Near a regular pose the poses form a surface in the space of joint positions,
// of some dimension, with the kinetic metric W. These are its tangent vectors,
// second fundamental form and curvature. No coordinates on it are needed.

/** Velocities that the bars allow to first order, orthonormal in the kinetic metric. */
export function motions(arm: Mechanism, pose: Vector): Vector[] {
  arm.at(pose)
  const { skeleton, equations, metric } = arm
  return orthonormal(metric, rigidity(skeleton, equations, pose, 1e-9).kernel())
}

/** The second fundamental form II(v, w) = −W⁻¹ Jᵀ A⁻¹ D²c(v, w), A = J W⁻¹ Jᵀ,
 * for allowed velocities. II(v, v) is the acceleration of free motion. */
export function secondForm(arm: Mechanism, pose: Vector, v: Vector, w: Vector): Vector {
  const here = arm.at(pose)
  return bending(arm, here, tangent(arm, here, v), tangent(arm, here, w))
}

/** The curvature of the plane spanned by two allowed velocities, by Gauss's
 * equation ⟨II(v, v), II(w, w)⟩ − |II(v, w)|². */
export function sectionalCurvature(arm: Mechanism, pose: Vector, v: Vector, w: Vector) {
  const here = arm.at(pose)
  const p = tangent(arm, here, v)
  const q = tangent(arm, here, w)
  const area = arm.inner(p, p) * arm.inner(q, q) - arm.inner(p, q) ** 2
  if (!(area > 1e-12 * arm.inner(p, p) * arm.inner(q, q)))
    throw new RangeError('Expected two independent velocities')
  const pq = bending(arm, here, p, q)
  const pp = bending(arm, here, p, p)
  const qq = bending(arm, here, q, q)
  return (arm.inner(pp, qq) - arm.inner(pq, pq)) / area
}

/** Remove rounding error from an allowed velocity, and refuse any other. */
function tangent(arm: Mechanism, here: RegularPose, v: Vector) {
  const allowed = here.project(v)
  const rest = add(v, -1, allowed)
  if (!(arm.inner(rest, rest) <= 1e-12 * arm.inner(v, v))) {
    throw new RangeError('Expected velocities that the bars allow. See project()')
  }
  return allowed
}

/** II(v, w) for tangent vectors. */
function bending(
  { skeleton, equations, metric }: Mechanism,
  here: RegularPose,
  v: Vector,
  w: Vector,
) {
  const u = equations.directions(here.pose)
  const second = equations.second(v, w)
  const form = metric.raise(equations.forces(u, here.balance(second))).map(x => -x)
  // Along a motion with velocity v and w = v, every bar satisfies J II + D²c = 0.
  // The independent bars do. At a locked pose some other bar does not.
  const size = Math.sqrt(largest(equations.second(v, v)) * largest(equations.second(w, w)))
  const stretched = add(second, 1, equations.stretch(u, form)).findIndex(
    x => Math.abs(x) > 1e-6 * size,
  )
  if (stretched >= 0) throw new Locked(skeleton.bars[stretched]!.index)
  return form
}

/** Gaussian curvature, where the poses form a surface of dimension two. */
export function gaussCurvature(arm: Mechanism, pose: Vector) {
  const basis = motions(arm, pose)
  if (basis.length !== 2) {
    throw new RangeError(`Gaussian curvature needs two degrees of freedom, not ${basis.length}`)
  }
  return sectionalCurvature(arm, pose, basis[0]!, basis[1]!)
}
