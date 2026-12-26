import type { Stepper } from './types.ts'

// Adapted from choreographies@c93885a, src/integrate/events.ts.
// A supplied derivative lets us bracket a turning point inside a step.
type Scalar = (t: number, y: Float64Array) => number

export interface OdeEvent {
  readonly name: string
  /** Continuous scalar along the trajectory. Treat y as borrowed, read-only storage. */
  readonly g: Scalar
  /** Total derivative dg/dt, even when integrating backward. */
  readonly slope?: Scalar
  /** Sign change along travel. Omit for both directions. */
  readonly direction?: 1 | -1
  /** Report only the kth matching crossing in traversal order, starting at 1. */
  readonly occurrence?: number
  /** Search this many equal subintervals of each accepted step. */
  readonly subdivisions?: number
  readonly terminal?: boolean
}

export interface Detection {
  /** Segment used for localization, in traversal order. It can contain other roots. */
  readonly bracket: readonly [number, number]
  /** One-based count after direction filtering. */
  readonly occurrence: number
  readonly direction: 1 | -1
  /** Section value at launch. An initial zero is excluded. */
  readonly startValue: number
}

export interface Crossing extends Detection {
  name: string
  t: number
  y: Float64Array
  terminal: boolean
}

function finite(x: number, event: OdeEvent, t: number) {
  if (!Number.isFinite(x)) throw new RangeError('Nonfinite event ' + event.name + ' at t=' + t)
  return x
}

// Keep a strict sign bracket in traversal order. Try a secant step near
// the center, bisect otherwise. The last interpolation also recovers
// representable roots such as t = 0.3 exactly for a linear event.
function root(at: (t: number) => number, a: number, fa: number, b: number, fb: number) {
  const tol = 2 * Number.EPSILON * Math.max(Math.abs(a), Math.abs(b))
  while (Math.abs(b - a) > tol) {
    const u = fa / (fa - fb)
    const m = a + (b - a) * (u > 0.25 && u < 0.75 ? u : 0.5)
    if (m === a || m === b) break
    const fm = at(m)
    if (fm === 0) return m
    if (fm < 0 === fa < 0) {
      a = m
      fa = fm
    } else {
      b = m
      fb = fm
    }
  }
  const c = a + (b - a) * (fa / (fa - fb))
  if (c !== a && c !== b && Math.abs(at(c)) < Math.min(Math.abs(fa), Math.abs(fb))) return c
  return Math.abs(fa) < Math.abs(fb) ? a : b
}

/** Track one event across consecutive accepted steps, excluding the starting zero. */
export function watch(event: OdeEvent, stepper: Stepper) {
  const { g, slope, name, terminal = false, occurrence, subdivisions = 1 } = event
  if (!Number.isSafeInteger(subdivisions) || subdivisions < 1) {
    throw new RangeError('Invalid event subdivisions')
  }
  if (occurrence !== undefined && (!Number.isSafeInteger(occurrence) || occurrence < 1)) {
    throw new RangeError('Invalid event occurrence')
  }
  let count = 0
  const work = new Float64Array(stepper.y.length)
  let ga = finite(g(stepper.t, stepper.y), event, stepper.t)
  const startValue = ga
  let da = slope ? finite(slope(stepper.t, stepper.y), event, stepper.t) : 0
  function at(fn: Scalar, t: number) {
    stepper.interpolate(t, work)
    return finite(fn(t, work), event, t)
  }
  const value = (t: number) => at(g, t)
  function segment(a: number, x: number, b: number, y: number, hits: Crossing[]) {
    if (x === 0 || (y !== 0 && x < 0 === y < 0)) return
    const direction = x < 0 ? 1 : -1
    if (event.direction && direction !== event.direction) return
    count++
    if (occurrence !== undefined && count !== occurrence) return
    const t = y === 0 ? b : root(value, a, x, b, y)
    const state = new Float64Array(work.length)
    stepper.interpolate(t, state)
    hits.push({
      name,
      t,
      y: state,
      direction,
      terminal,
      bracket: [a, b],
      occurrence: count,
      startValue,
    })
  }
  function scan(a: number, b: number, state: Float64Array, hits: Crossing[]) {
    const gb = finite(g(b, state), event, b)
    const db = slope ? finite(slope(b, state), event, b) : 0
    // For a single excursion, split at the zero of dg/dt. Opposite signs
    // of g already give a bracket. Tangency alone is not a pair of crossings.
    const turning = da !== 0 && db !== 0 && da < 0 !== db < 0
    const approaching = da < 0 === (b > a ? ga > 0 : ga < 0)
    if (slope && turning && (ga === 0 || gb === 0 || (approaching && ga < 0 === gb < 0))) {
      const m = root(t => at(slope, t), a, da, b, db)
      const gm = value(m)
      if (gm !== 0) {
        segment(a, ga, m, gm, hits)
        segment(m, gm, b, gb, hits)
      }
    } else if (ga === 0 && gb === 0) {
      // Adjacent search boundaries can both be roots. Look for a sign
      // between them to classify the incoming zero at b.
      const m = a + (b - a) / 2
      if (m !== a && m !== b) segment(m, value(m), b, gb, hits)
    } else segment(a, ga, b, gb, hits)
    ga = gb
    da = db
  }
  return (hits: Crossing[]) => {
    const from = stepper.tPrev,
      to = stepper.t
    const before = hits.length
    let a = from
    for (let i = 1; i < subdivisions; i++) {
      const b = from + (to - from) * (i / subdivisions)
      if (b === a) continue
      if (to > from ? b >= to : b <= to) break
      stepper.interpolate(b, work)
      scan(a, b, work, hits)
      if (terminal && hits.length > before) return
      a = b
    }
    scan(a, to, stepper.y, hits)
  }
}
