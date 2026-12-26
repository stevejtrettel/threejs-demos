import type { Triple } from '../domain.ts'
import { Dop853 } from '../integrate/dop853.ts'
import { record } from '../integrate/integrate.ts'
import { requireComplete } from '../results.ts'
import type { SU2 } from './su2.ts'

// The calculation uses z₁ = a + ib and z₂ = c + id. In the notation of `hopf` these
// are z₁ = w + iz and z₂ = y + ix, so the unit quaternion is [a, d, c, b].
type Spinor = readonly [a: number, b: number, c: number, d: number]
export type SphereLoop = (t: number) => { point: Triple; velocity: Triple }
const tau = 2 * Math.PI

/** The flat torus in S³ over a regular closed curve of unit vectors on [0,1]:
 * `fiber(v).lift(s)` is a unit quaternion on the fiber over the point at the
 * fraction v of the curve's length.
 *
 * It follows the horizontal lift of the curve.
 * P = (I + [[z,x+iy],[x-iy,-z]])/2 projects onto the Hopf line.
 * Differentiating Pq=q with Pq'=0 gives q'=P'q, including at poles.
 * phaseNear chooses a marking among phases differing by full turns. */
export function hopfTorus(loop: SphereLoop, phaseNear = 0) {
  const [x, y, z] = loop(0).point
  const end = loop(1).point
  if (!(Math.hypot(x - end[0], y - end[1], z - end[2]) < 1e-10 && Number.isFinite(phaseNear)))
    throw new RangeError('Expected a closed loop and finite phase reference')
  const h = Math.sqrt((1 + Math.abs(z)) / 2)
  const initial: Spinor =
    z >= 0 ? [h, 0, x / (2 * h), -y / (2 * h)] : [x / (2 * h), y / (2 * h), h, 0]
  const solver = new Dop853(
    {
      dimension: 5,
      rhs(t, q, out) {
        const {
          point: p,
          velocity: [u, v, w],
        } = loop(t)
        const speed = Math.hypot(u, v, w)
        if (!(
          speed > 0 &&
          Number.isFinite(speed) &&
          Math.abs(Math.hypot(...p) - 1) < 1e-9 &&
          Math.abs(p[0] * u + p[1] * v + p[2] * w) < 1e-9 * speed
        ))
          throw new RangeError('Expected a regular unit sphere curve with tangent velocity')
        const a = q[0]!,
          b = q[1]!,
          c = q[2]!,
          d = q[3]!
        out[0] = (w * a + u * c - v * d) / 2
        out[1] = (w * b + u * d + v * c) / 2
        out[2] = (u * a + v * b - w * c) / 2
        out[3] = (u * b - v * a - w * d) / 2
        out[4] = speed
      },
    },
    { atol: 1e-12, rtol: 1e-12, hmax: 1 / 64 },
  )
  const result = requireComplete(record(solver, [...initial, 0], { from: 0, to: 1 }))
  const path = result.trajectory,
    q = result.y,
    length = q[4]!
  const [a, b, c, d] = initial
  const angle = Math.atan2(
    a * q[1]! - b * q[0]! + c * q[3]! - d * q[2]!,
    a * q[0]! + b * q[1]! + c * q[2]! + d * q[3]!,
  )
  const phase = angle + tau * Math.round((phaseNear - angle) / tau)

  // Invert arc length once per fiber. Remove holonomy before sweeping.
  function fiber(v: number) {
    if (!(v >= 0 && v <= 1)) throw new RangeError('Expected v in [0,1]')
    let lo = 0,
      hi = 1,
      t = v
    const row = new Float64Array(5)
    for (let i = 0; i < 55; i++) {
      path.evaluateInto(row, t)
      const error = row[4]! - v * length
      if (Math.abs(error) < 1e-13 * length) break
      if (error < 0) lo = t
      else hi = t
      t = (lo + hi) / 2
    }
    const A = row[0]!,
      B = row[1]!,
      C = row[2]!,
      D = row[3]!
    const norm = Math.hypot(A, B, C, D)
    return {
      t,
      /** The point at 0 ≤ s ≤ 4π along the fiber, as in `hopfFiber`. */
      lift(s: number): SU2 {
        const r = s / 2 - phase * v,
          co = Math.cos(r) / norm,
          si = Math.sin(r) / norm
        return [A * co - B * si, D * co + C * si, C * co - D * si, B * co + A * si]
      },
    }
  }
  return { length, phase, fiber, modulus: [-phase / tau, length / (2 * tau)] as const }
}
