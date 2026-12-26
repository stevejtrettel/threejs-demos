import { asInterval, type Pair, type Range } from './domain.ts'
import {
  checkedConnection,
  checkedFactor,
  solver,
  type Factor,
  type Field,
  type FrameConnection,
  type GeometryAccuracy,
} from './frame-field.ts'
import { integrate, record } from './integrate/integrate.ts'
import type { Trajectory } from './integrate/trajectory.ts'

/** A point of a curve in a chart, with its velocity in chart coordinates. */
export interface GuidePoint {
  point: Pair
  velocity: Pair
}

type Guide = (t: number) => GuidePoint

/** The length of a chart velocity (u, v). */
function speed({ A, B, C }: Factor, [u, v]: Pair) {
  return Math.hypot(A * u + B * v, C * v)
}

/** Integrate speed alone. Unlike the inverse arc-length map this also accepts stops. */
export function arcLength(
  field: Field<Factor>,
  domain: Range,
  guide: Guide,
  accuracy: GeometryAccuracy = {},
) {
  const { a, b } = asInterval(domain)
  const stepper = solver(
    {
      dimension: 1,
      rhs(t, _state, out) {
        const { point, velocity } = guide(t)
        out[0] = speed(checkedFactor(field, ...point), velocity)
        if (!Number.isFinite(out[0])) throw new RangeError('Nonfinite speed')
      },
    },
    accuracy,
  )
  const result = integrate(stepper, [0], { from: a, to: b })
  if (result.kind !== 'complete') throw new Error('Length integration: ' + result.reason)
  return result.y[0]!
}

/** Transport in the original parameter, without inverting arc length. The
 * trajectory holds [distance, turn], where a parallel vector turns by that angle
 * in the frame. The guide may stop for an interval. */
export function transportAlong(
  field: Field<FrameConnection>,
  domain: Range,
  guide: Guide,
  accuracy: GeometryAccuracy = {},
) {
  return integrateGuide(field, domain, guide, accuracy, false)
}

/** For a regular guide also recover the point and tangent at a given distance. */
export function parallelGuide(
  field: Field<FrameConnection>,
  domain: Range,
  guide: Guide,
  accuracy: GeometryAccuracy = {},
) {
  const { length, turn, trajectory } = integrateGuide(field, domain, guide, accuracy, true)
  if (!(length > 0 && Number.isFinite(length))) throw new RangeError('Invalid guide length')

  function atDistance(s: number) {
    if (!(s >= 0 && s <= length)) throw new RangeError('Outside guide length')
    const { a, b } = trajectory.domain
    const t = s === 0 ? a : s === length ? b : timeAt(trajectory, s)
    const { point, velocity } = guide(t)
    const { A, B, C } = checkedConnection(field, ...point)
    const [u, v] = velocity
    const tangent = Math.atan2(C * v, A * u + B * v)
    return { t, point, tangent, turn: trajectory.evaluate(t)[1]! }
  }

  return { length, turn, atDistance, trajectory }
}

// In an oriented orthonormal frame, a parallel vector turns by θ′ = −ω(c′).
function integrateGuide(
  field: Field<FrameConnection>,
  domain: Range,
  guide: Guide,
  accuracy: GeometryAccuracy,
  regular: boolean,
) {
  const { a, b } = asInterval(domain)
  const stepper = solver(
    {
      dimension: 2,
      rhs(t, _state, out) {
        const { point, velocity } = guide(t)
        const g = checkedConnection(field, ...point)
        const [u, v] = velocity
        const ds = speed(g, velocity)
        if (!Number.isFinite(ds) || (regular && ds === 0))
          throw new RangeError('Expected a regular guide')
        out[0] = ds
        out[1] = -g.omegaU * u - g.omegaV * v
      },
    },
    accuracy,
  )
  const result = record(stepper, [0, 0], { from: a, to: b })
  if (result.kind !== 'complete' || !result.trajectory)
    throw new Error('Guide integration: ' + result.reason)
  return { length: result.y[0]!, turn: result.y[1]!, trajectory: result.trajectory }
}

/** The time at which an increasing distance reaches s. Bisect until no number
 * lies between the ends, since the dense output is cheap to evaluate. */
function timeAt(trajectory: Trajectory, s: number) {
  const state = new Float64Array(trajectory.dimension)
  let { a: lo, b: hi } = trajectory.domain
  for (;;) {
    const t = lo + (hi - lo) / 2
    if (t === lo || t === hi) return t
    trajectory.evaluateInto(state, t)
    if (state[0] === s) return t
    if (state[0]! < s) lo = t
    else hi = t
  }
}
