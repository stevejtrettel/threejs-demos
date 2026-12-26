// Periodic motions in which three equal masses follow one curve, after
// World/worlds/dynam-sys/choreography. The orbits are Carles Simó's, listed at
// https://analyticphysics.com/Gravitational%20Choreographies/
import { Dop853, planarThreeBody, record, type Pair } from 'kit/math'

export interface Orbit {
  /** Position in the table, from 1. */
  number: number
  /** Three positions and then three velocities in the plane. */
  start: readonly number[]
  /** The time from one mass to the next along the curve. */
  delay: number
}

/** Each line holds a, b, c, d and the delay. The masses start on an isosceles
 * triangle that the reflection (x, y) → (x, -y) preserves. */
export function readOrbits(table: string): Orbit[] {
  return table
    .trim()
    .split('\n')
    .map((line, i) => {
      const [a, b, c, d, delay] = line.trim().split(/\s+/).map(Number) as [
        number,
        number,
        number,
        number,
        number,
      ]
      const positions = [-2 * a, 0, a, b, a, -b]
      const velocities = [0, -2 * d, c, d, -c, d]
      return { number: i + 1, start: [...positions, ...velocities], delay }
    })
}

/** Zero for the figure eight and for no other orbit in the table. */
export function angularMomentum({ start }: Orbit) {
  const [xs, vs] = [start.slice(0, 6), start.slice(6)]
  return [0, 2, 4].reduce((sum, i) => sum + (xs[i]! * vs[i + 1]! - xs[i + 1]! * vs[i]!) / 3, 0)
}

export const gravity = planarThreeBody([1 / 3, 1 / 3, 1 / 3])
const solver = new Dop853(gravity.system, { rtol: 1e-13, atol: 1e-13 })

/**
 * Follow the three masses for half a delay h and fill in the rest by symmetry.
 *
 * Let R be the reflection. Running time backward from the start gives the
 * mirror image of the motion, so the first mass satisfies x(-t) = R x(t). The
 * masses follow one curve, so the other two are x(t + 2h) and x(t + 4h).
 * Together these say what x is at every time from the first h of all three.
 *
 * Many of these orbits are unstable. A shorter calculation loses less.
 */
export function dance({ start, delay }: Orbit) {
  const half = delay / 2
  const { status, trajectory } = record(solver, start, { from: 0, to: half })
  if (status !== 'ok' || !trajectory) throw new Error(`The calculation stopped early: ${status}`)

  // At time h the first mass is the mirror image of the one behind it, and the
  // one ahead is on the axis.
  const end = trajectory.evaluate(half)
  const [ahead, behind] = mirrorGap(end, 2) < mirrorGap(end, 1) ? [1, 2] : [2, 1]
  const order = [0, ahead, behind]

  const state = new Float64Array(trajectory.dimension)
  function position(mass: number, t: number): Pair {
    trajectory!.evaluateInto(state, t)
    return [state[2 * mass]!, state[2 * mass + 1]!]
  }
  /** Where the first mass is at time t. */
  function place(t: number): Pair {
    const turns = t / delay
    const leg = Math.floor(turns)
    const since = (turns - leg) * delay
    const next = ((leg % 3) + 3) % 3
    if (since <= half) return position(order[next]!, since)
    const [x, y] = position(order[2 - next]!, delay - since)
    return [x, -y]
  }
  return {
    delay,
    period: 3 * delay,
    place,
    gap: Math.max(mirrorGap(end, behind), 2 * Math.abs(end[2 * ahead + 1]!)),
  }
}

/** The distance from the first mass to the mirror image of another. */
function mirrorGap(state: Float64Array, mass: number) {
  return Math.hypot(state[0]! - state[2 * mass]!, state[1]! + state[2 * mass + 1]!)
}

export type Dance = ReturnType<typeof dance>
