// A ribbon from a wall to a block. Its cross-section at s is turned by a rotation, so the ribbon is
// a path of rotations from 1 to that of the block, lifted to unit quaternions.
import { add, dot, norm, scale, type Triple } from 'kit/math'
import { SU2 } from 'kit/math/lie'

const { PI, sin, cos } = Math

/** How far the block has turned about the ribbon, up to two full turns, and how far the ribbon has
 * been passed around the block since, from 0 to 1. */
export interface Pose {
  readonly turn: number
  readonly pass: number
}
export const FULL = 4 * PI

/**
 * The path. All of ours lie on the 2-sphere of the quaternions w + xi + zk, and here they are given
 * by (w, x, z). Turning the block by θ gives the arc of a great circle from 1 to exp(θi/2). Then the
 * plane of that circle turns about the line through the two ends, which stay where they are. A half
 * turn of the plane leads to the rest of the great circle, run the other way: the twist is now
 * θ − 4π. For θ = 4π the rest is a single point, and the ribbon is flat.
 */
export function path({ turn, pass }: Pose) {
  const quarter = turn / 4
  const middle: Triple = [cos(quarter), sin(quarter), 0]
  const along: Triple = [-sin(quarter), cos(quarter), 0]
  const tilt = PI * pass
  // The plane holds `along` and `up`, and the circle in it has this center and radius.
  const up = add(scale(cos(tilt), middle), [0, 0, sin(tilt)])
  const height = -sin(tilt) * cos(quarter)
  const center = scale(height, add(scale(-sin(tilt), middle), [0, 0, cos(tilt)]))
  const radius = Math.sqrt(Math.max(0, 1 - height ** 2))
  const half = Math.atan2(sin(quarter), cos(tilt) * cos(quarter))
  return (s: number): Triple => {
    const angle = (2 * s - 1) * half
    return add(center, add(scale(radius * cos(angle), up), scale(radius * sin(angle), along)))
  }
}
const quaternion = ([w, x, z]: Triple): SU2 => [w, x, 0, z]

/** The pass that takes the path through a place on the sphere. */
export function passThrough({ turn, pass }: Pose, place: Triple): Pose {
  const quarter = turn / 4
  const tilt = Math.atan2(place[2], dot(place, [cos(quarter), sin(quarter), 0]) - cos(quarter))
  // Behind the sphere, stay at the nearer end.
  if (tilt < 0) return { turn, pass: Math.round(pass) }
  return { turn, pass: tilt / PI }
}

/** The distance from the wall to the middle of the block, half a side of the block, and the width
 * of the ribbon. */
export const LENGTH = 2.6
export const SIDE = 0.25
export const WIDTH = 0.36
/** The ball that holds the block. It turns as one piece. */
const CORE = SIDE * Math.sqrt(3)

/**
 * The ribbon in space, with the wall at x = 0. Think of all of space as spheres around the block.
 * The sphere that touches the wall stays, the ball with the block turns with it, and those between
 * turn by the rotations of the path. This stirs space without tearing it, so a ribbon that was
 * straight never meets itself or the block. It is carried around the block, and may stretch.
 */
export function ribbon(pose: Pose) {
  const at = path(pose)
  const turnAt = (radius: number) => {
    const s = (LENGTH - radius) / (LENGTH - CORE)
    return quaternion(at(Math.max(0, Math.min(1, s))))
  }
  return {
    /** The place at s along the ribbon and t across it, from −1 to 1. */
    point(s: number, t: number): Triple {
      const straight: Triple = [s * (LENGTH - SIDE) - LENGTH, 0, (t * WIDTH) / 2]
      return add([LENGTH, 0, 0], SU2.act(turnAt(norm(straight)), straight))
    },
    /** The rotation of the block. */
    end: SU2.toSO3(turnAt(0)),
  }
}

export type Turns = 'One turn' | 'Two turns'

/** Slow at the ends of each movement, so that one can see where it stands. */
const pace = (part: number) => 0.12 + sin(PI * part) ** 2

/**
 * Turn the block, pass the ribbon around it, and then turn on until it is flat. After two turns it
 * is flat already. After one it takes the second turn as well.
 */
export function onward({ turn, pass }: Pose, dt: number, turns: Turns): Pose {
  const goal = turns === 'One turn' ? 2 * PI : FULL
  if (pass === 0 && turn < goal)
    return { turn: Math.min(goal, turn + 2.4 * dt * pace((turn % (2 * PI)) / (2 * PI))), pass }
  if (pass < 1) return { turn, pass: Math.min(1, pass + 0.32 * dt * pace(pass)) }
  if (turn < FULL)
    return { turn: Math.min(FULL, turn + 2.4 * dt * pace((turn % (2 * PI)) / (2 * PI))), pass }
  return { turn: 0, pass: 0 }
}

/** In words, how the ribbon is twisted. */
export function twist({ turn, pass }: Pose) {
  if (pass > 0 && pass < 1) return 'on its way'
  const degrees = Math.round((180 * (turn - pass * FULL)) / PI)
  return degrees === 0 ? 'none' : `${degrees}°`.replace('-', '−')
}
