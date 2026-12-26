import { real, type Formula, type Local, type NumericalMap } from '../functions/index.ts'
import { equations } from './jacobian.ts'
import { check, dot, factor, mix, sub, type Vector } from './rows.ts'
import { correct, track, type LiftSample } from './track.ts'

export interface TrackingOptions {
  /** Steps on each edge, before any is halved. */
  steps?: number
  /** How many times a step may be halved. */
  refinements?: number
}

/**
 * Lift a polygon through a map f between spaces of the same dimension, starting
 * at a seed over the first vertex. It takes one unit of time for each edge.
 *
 * If the lift cannot go on it stops. Then `complete` is false, and what came
 * before is good up to the time `end.t`. That alone does not show that the next
 * point is singular.
 */
export function liftPath(
  map: Formula,
  seed: Vector,
  vertices: readonly Vector[],
  { steps = 32, refinements = 12 }: TrackingOptions = {},
) {
  const n = map.source.size
  if (map.target.size !== n || vertices.length < 2)
    throw new TypeError('Expected a square map and a path')
  const validSteps = Number.isSafeInteger(steps) && steps >= 1
  const validRefinements = Number.isInteger(refinements) && refinements >= 0 && refinements <= 30
  if (!validSteps || !validRefinements) throw new RangeError('Invalid step budget')

  const polygon = vertices.map(v => check(v, n).slice())
  const f = equations(map)
  const samples = track(f, check(seed, n), polygon, steps, refinements)
  const end = samples.at(-1)!

  /** The lift at any time. Between samples, correct a point of the chord. */
  function at(t: number): LiftSample {
    if (!(t >= 0 && t <= end.t)) throw new RangeError('Outside lifted path')
    const [p, q] = surrounding(samples, t)
    if (t === p.t) return p
    if (t === q.t) return q
    const s = (t - p.t) / (q.t - p.t)
    const found = correct(f, t, mix(p.input, q.input, s), mix(p.point, q.point, s))
    if (!found) throw new RangeError('Unresolved interior point')
    return found.sample
  }

  /** The velocity x′ of the lift, from Df(x′) = (velocity along the edge). The
   * edges meet at an angle, so at a vertex there is none. */
  function velocity(t: number, point: Vector) {
    const edge = Math.floor(t)
    if (t === edge || t === end.t) throw new RangeError('Choose an interior point of an edge')
    const derivative = factor(f.jacobian(point).rows)
    if (derivative.rank < n) throw new RangeError('Singular lift')
    return derivative.solve(sub(polygon[edge + 1]!, polygon[edge]!))
  }

  /** Time ↦ point, as a map that can be composed and differentiated. */
  const lifted: NumericalMap = {
    source: real,
    target: map.source,
    run(time, out) {
      out.set(at(check(time, 1)[0]!).point)
    },
    linearize(time) {
      const t = check(time, 1)[0]!
      const { point } = at(t)
      return curveDifferential(point, velocity(t, point))
    },
  }

  return { samples, end, complete: end.t === polygon.length - 1, at, lifted }
}

function curveDifferential(point: Vector, velocity: Vector): Local {
  return {
    value: point.slice(),
    push(seed, out) {
      const rate = check(seed, 1)[0]!
      velocity.forEach((v, i) => (out[i] = rate * v))
    },
    pull(seed, out) {
      out[0] = dot(velocity, check(seed, velocity.length))
    },
  }
}

/** Two consecutive samples with t between their times. */
function surrounding(samples: readonly LiftSample[], t: number) {
  let lo = 0
  let hi = samples.length - 1
  while (hi - lo > 1) {
    const middle = (lo + hi) >> 1
    if (samples[middle]!.t < t) lo = middle
    else hi = middle
  }
  return [samples[lo]!, samples[hi]!] as const
}
