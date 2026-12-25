import { add, dot, largest, type Vector } from './equations.ts'
import type { Mechanism } from './mechanism.ts'
import { Locked, SingularPose, type RegularPose } from './pose.ts'

export interface Dragged {
  pose: Vector
  /** The distance left between the joint and the target. */
  gap: number
  /** - `arrived`: the joint is at the target.
   * - `edge`: no small motion brings it closer.
   * - `singular`: the way leads to a pose where the bars are dependent.
   * - `locked`: some bar would have to stretch.
   * - `unfinished`: still getting closer when the steps ran out. */
  status: 'arrived' | 'edge' | 'singular' | 'locked' | 'unfinished'
}

/** Take hold of a joint and bring it toward a point, through poses.
 *
 * Every step brings the joint closer and passes the test in canMove(), so the
 * result can be reached by moving the mechanism, and is on the same branch.
 * It is the nearest such pose only locally.
 *
 * This is a trust-region Newton method for half the squared distance. Nocedal
 * and Wright, Numerical Optimization, algorithms 4.1 and 7.2. */
export function drag(
  arm: Mechanism, pose: Vector, joint: number, target: readonly number[], { maxSteps = 200 } = {},
): Dragged {
  const { dimension, skeleton, metric } = arm
  if (skeleton.pinned[joint] !== false) throw new RangeError(`Joint ${joint} cannot be dragged`)
  if (target.length !== dimension || !target.every(Number.isFinite)) {
    throw new RangeError(`Expected ${dimension} finite coordinates for the target`)
  }
  const first = dimension*joint
  const reach = Math.max(...arm.lengths)
  // A joint moved alone by a displacement of kinetic length 1 goes this far.
  const travel = Math.sqrt(metric.inverse(joint, joint))

  /** The vector from the joint to the target, with zeros for the other joints. */
  function pullAt(pose: Vector) {
    const pull = new Float64Array(pose.length)
    for (let k = 0; k < dimension; k++) pull[first + k] = target[k]! - pose[first + k]!
    return pull
  }
  const size = (x: Vector) => Math.sqrt(dot(x, x))

  let pull = pullAt(pose)
  const finish = (status: Dragged['status']): Dragged => ({ pose, gap: size(pull), status })
  let radius = reach/travel
  try {
    let here = arm.at(pose)
    for (let step = 0; step < maxSteps; step++) {
      const gap = size(pull)
      // The gap is only as exact as the coordinates it comes from.
      if (gap <= Math.max(1e-12*reach, 1e-14*largest(pose))) return finish('arrived')
      const downhill = here.project(metric.raise(pull))
      const slope = Math.sqrt(Math.max(0, dot(pull, downhill)))
      if (slope <= 1e-8*gap*travel) return finish('edge')

      const { z, gain } = newtonStep(arm, here, joint, pull, radius)
      const length = Math.sqrt(arm.inner(z, z))
      const moved = here.move(z)
      if (!moved) {
        radius = length/2
        continue
      }
      const next = pullAt(moved.pose)
      const ratio = (dot(pull, pull) - dot(next, next))/2/gain
      if (ratio < 1/4) radius = length/4
      else if (ratio > 3/4) radius = Math.max(radius, 2*length)
      if (ratio > 0 && size(next) < gap) {
        here = arm.at(moved.pose, here)
        pose = moved.pose
        pull = next
      } else if (gain <= 1e-14*gap*gap || radius*travel < 1e-12*reach) {
        return finish('edge') // what is left to gain is lost in rounding
      }
    }
    return finish('unfinished')
  } catch (error) {
    if (error instanceof SingularPose) return finish('singular')
    if (error instanceof Locked) return finish('locked')
    throw error
  }
}

/** The allowed z with |z| ≤ radius that nearly maximizes pull·z − ½H(z, z), and
 * the value there. H is the second derivative of half the squared distance,
 *
 *     H(z, w) = zᵢ·wᵢ + s·D²c(z, w),
 *
 * for the dragged joint i, where s balances the pull. The second term is there
 * because the poses curve. Without it the method crawls near an arm that is
 * stretched straight.
 *
 * Conjugate gradients, in the kinetic metric. Follow a direction to the
 * boundary if H is not positive along it. */
function newtonStep(arm: Mechanism, here: RegularPose, joint: number, pull: Vector, radius: number) {
  const { dimension, equations, metric } = arm
  const u = equations.directions(here.pose)
  const s = here.balance(equations.stretch(u, metric.raise(pull)))
  function hessian(z: Vector) {
    const Hz = equations.forces(equations.directions(z), s)
    for (let i = dimension*joint; i < dimension*(joint + 1); i++) Hz[i]! += z[i]!
    return Hz
  }

  let z: Vector = new Float64Array(pull.length)
  let rest = pull
  let gradient = here.project(metric.raise(rest))
  let direction = gradient
  let square = dot(rest, gradient)
  // Stop at eight digits, or where the gradient is only rounding error.
  const rounding = 1e-28*dot(pull, metric.raise(pull))
  const enough = Math.max(1e-16*square, rounding)
  for (let k = 0; k < pull.length && square > enough; k++) {
    const Hd = hessian(direction)
    const curvature = dot(direction, Hd)
    const ahead = curvature > 0 ? square/curvature : Infinity
    const most = toBoundary(arm, z, direction, radius)
    z = add(z, Math.min(ahead, most), direction)
    if (ahead >= most) break
    rest = add(rest, -ahead, Hd)
    gradient = here.project(metric.raise(rest))
    const next = dot(rest, gradient)
    direction = add(gradient, next/square, direction)
    square = next
  }
  return { z, gain: dot(pull, z) - dot(z, hessian(z))/2 }
}

/** The t > 0 with |z + t d| = radius. */
function toBoundary(arm: Mechanism, z: Vector, d: Vector, radius: number) {
  const a = arm.inner(d, d)
  const b = arm.inner(z, d)
  const c = arm.inner(z, z) - radius*radius
  return (-b + Math.sqrt(Math.max(0, b*b - a*c)))/a
}
