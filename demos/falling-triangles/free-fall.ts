import type { Pair } from 'kit/math'
import { planarThreeBody } from 'kit/subjects/three-body'

// Equal unit masses. Lambert equal-area coordinates divided by sqrt(2)
// put the counterclockwise shape hemisphere in the unit disk.
export const equalMassGravity = planarThreeBody([1, 1, 1])

export function shapeDisk(x: number, y: number): Pair {
  // Two vertices are fixed at (-1/2,0) and (1/2,0).
  if (!Number.isFinite(x * x + y * y) || !(y >= 0))
    throw new RangeError('Expected a finite upper-half-plane point')
  const p = 0.75 - x * x - y * y,
    q = 0.75 + x * x + y * y
  const scale = Math.sqrt(q * (q + Math.sqrt(3) * y))
  return [p / scale, (-Math.sqrt(3) * x) / scale]
}

export function thirdVertex(u: number, v: number): Pair {
  const r2 = u * u + v * v
  if (!(r2 < 1)) throw new RangeError('Expected an interior disk point')
  const f = Math.sqrt(2 - r2),
    a = u * f,
    b = v * f,
    c = 1 - r2
  // Rationalize 1 + a near the collision of the two base vertices.
  const scale = Math.sqrt(3) / 2 / (a < 0 ? (b * b + c * c) / (1 - a) : 1 + a)
  return [-b * scale, c * scale]
}

/** Center the triangle and rescale it to total Newtonian energy -1. */
export function freeFallStart(u: number, v: number) {
  const [x, y] = thirdVertex(u, v)
  const state = Float64Array.of(-0.5, 0, 0.5, 0, x, y, 0, 0, 0, 0, 0, 0)
  const scale = -equalMassGravity.energy(state)
  for (let i = 0; i < 6; i += 2) {
    state[i] = (state[i]! - x / 3) * scale
    state[i + 1] = (state[i + 1]! - y / 3) * scale
  }
  return state
}

export function longestSide(y: Float64Array) {
  return Math.max(
    Math.hypot(y[0]! - y[2]!, y[1]! - y[3]!),
    Math.hypot(y[0]! - y[4]!, y[1]! - y[5]!),
    Math.hypot(y[2]! - y[4]!, y[3]! - y[5]!),
  )
}

// Snapshot diagnostic from choreographies@c93885a, slop/escape-sphere.ts,
// specialized to three unit masses. A numerical candidate, not a proof.
export function escapeCandidate(y: Float64Array, initialSize: number) {
  for (let k = 0; k < 3; k++) {
    const a = 2 * k,
      b = 2 * ((k + 1) % 3),
      c = 2 * ((k + 2) % 3)
    const x = y[a]! - (y[b]! + y[c]!) / 2,
      h = y[a + 1]! - (y[b + 1]! + y[c + 1]!) / 2
    const R = Math.hypot(x, h)
    if (R < 5 * initialSize) continue
    const r = Math.hypot(y[b]! - y[c]!, y[b + 1]! - y[c + 1]!)
    if (R < 10 * r || !r) continue
    const vx = y[a + 6]! - (y[b + 6]! + y[c + 6]!) / 2,
      vy = y[a + 7]! - (y[b + 7]! + y[c + 7]!) / 2
    if (x * vx + h * vy <= 0) continue
    const outer = (vx * vx + vy * vy) / 3 - 2 / R
    const inner = ((y[b + 6]! - y[c + 6]!) ** 2 + (y[b + 7]! - y[c + 7]!) ** 2) / 4 - 1 / r
    if (outer > 0 && inner < 0) return k
  }
  return -1
}
