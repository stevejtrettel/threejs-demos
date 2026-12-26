import type { Chart, Pair, Range } from './domain.ts'
import { asInterval } from './domain.ts'
import { Dop853 } from './integrate/dop853.ts'
import { record, integrate } from './integrate/integrate.ts'
import type { OdeEvent } from './integrate/events.ts'
import type { OdeSystem } from './integrate/types.ts'
import type { FrameField, SurfaceFrame } from './surface-geometry.ts'

export interface GuidePoint {
  point: Pair
  velocity: Pair
}
export interface GeometryAccuracy {
  tolerance?: number
  maxStep?: number
}

type Factor = Pick<SurfaceFrame, 'A' | 'B' | 'C'>
type FrameConnection = Omit<SurfaceFrame, 'K'>
type Field<T> = (u: number, v: number) => T

function checkedFactor<T extends Factor>(field: Field<T>, u: number, v: number) {
  const g = field(u, v)
  if (!(g.A > 0 && g.C > 0 && Number.isFinite(g.A) && Number.isFinite(g.B) && Number.isFinite(g.C)))
    throw new RangeError('Invalid surface frame at (' + u + ', ' + v + ')')
  return g
}

function checkedConnection<T extends FrameConnection>(field: Field<T>, u: number, v: number) {
  const g = checkedFactor(field, u, v)
  if (!Number.isFinite(g.omegaU) || !Number.isFinite(g.omegaV))
    throw new RangeError('Invalid surface frame at (' + u + ', ' + v + ')')
  return g
}

export function checkedFrame(field: FrameField, u: number, v: number) {
  const g = checkedConnection(field, u, v)
  if (!Number.isFinite(g.K)) throw new RangeError('Invalid surface frame at (' + u + ', ' + v + ')')
  return g
}

function solver(system: OdeSystem, { tolerance = 1e-10, maxStep = Infinity }: GeometryAccuracy) {
  return new Dop853(system, { atol: tolerance, rtol: tolerance, hmax: maxStep })
}

/** Integrate speed alone. Unlike the inverse arc-length map this also accepts stops. */
export function arcLength(
  field: Field<Factor>,
  domain: Range,
  guide: (t: number) => GuidePoint,
  accuracy: GeometryAccuracy = {},
) {
  const { a, b } = asInterval(domain)
  const stepper = solver(
    {
      dimension: 1,
      rhs(t, _state, out) {
        const {
          point,
          velocity: [u, v],
        } = guide(t)
        const g = checkedFactor(field, ...point)
        out[0] = Math.hypot(g.A * u + g.B * v, g.C * v)
        if (!Number.isFinite(out[0])) throw new RangeError('Nonfinite speed')
      },
    },
    accuracy,
  )
  const result = integrate(stepper, [0], { from: a, to: b })
  if (result.status !== 'ok') throw new Error('Length integration: ' + result.status)
  return result.y[0]!
}

// In an oriented orthonormal frame, theta' = -omega(c'). Transport
// itself remains defined when a guide stops for an interval.
function integrateGuide(
  field: Field<FrameConnection>,
  domain: Range,
  guide: (t: number) => GuidePoint,
  accuracy: GeometryAccuracy,
  regular: boolean,
) {
  const { a, b } = asInterval(domain)
  const stepper = solver(
    {
      dimension: 2,
      rhs(t, _state, out) {
        const {
          point,
          velocity: [u, v],
        } = guide(t)
        const g = checkedConnection(field, ...point)
        const speed = Math.hypot(g.A * u + g.B * v, g.C * v)
        if (!Number.isFinite(speed) || (regular && !speed))
          throw new RangeError('Expected a regular guide')
        out[0] = speed
        out[1] = -g.omegaU * u - g.omegaV * v
      },
    },
    accuracy,
  )
  const result = record(stepper, [0, 0], { from: a, to: b })
  if (result.status !== 'ok' || !result.trajectory)
    throw new Error('Guide integration: ' + result.status)
  const path = result.trajectory,
    length = result.y[0]!
  return { length, turn: result.y[1]!, trajectory: path }
}

/** Transport in the original parameter, without inverting arc length. */
export function transportAlong(
  field: Field<FrameConnection>,
  domain: Range,
  guide: (t: number) => GuidePoint,
  accuracy: GeometryAccuracy = {},
) {
  return integrateGuide(field, domain, guide, accuracy, false)
}

/** For a regular guide also recover the point and tangent at a given distance. */
export function parallelGuide(
  field: Field<FrameConnection>,
  domain: Range,
  guide: (t: number) => GuidePoint,
  accuracy: GeometryAccuracy = {},
) {
  const { a, b } = asInterval(domain)
  const { length, turn, trajectory: path } = integrateGuide(field, domain, guide, accuracy, true)
  if (!(length > 0 && Number.isFinite(length))) throw new RangeError('Invalid guide length')
  function atDistance(s: number) {
    if (!(s >= 0 && s <= length)) throw new RangeError('Outside guide length')
    const z = new Float64Array(2)
    let lo = a,
      hi = b,
      t = s === length ? b : a
    if (s > 0 && s < length) {
      for (;;) {
        t = lo + (hi - lo) / 2
        if (t === lo || t === hi) break
        path.evaluateInto(z, t)
        if (z[0] === s) break
        if (z[0]! < s) lo = t
        else hi = t
      }
    }
    path.evaluateInto(z, t)
    const {
      point,
      velocity: [u, v],
    } = guide(t)
    const g = checkedConnection(field, ...point)
    const tangent = Math.atan2(g.C * v, g.A * u + g.B * v)
    return { t, point, tangent, turn: z[1]! }
  }
  return { length, turn, atDistance, trajectory: path }
}

export interface RayOptions extends GeometryAccuracy {
  /** Clip to a visible rectangle. The field must extend beyond its edges for RK stages. */
  bounds?: Chart
  /** Initial transverse variation [j, dj/ds]. The default varies launch angle. */
  jacobi?: Pair
}

const edges = ['uMin', 'uMax', 'vMin', 'vMax'] as const

/** Unit speed geodesic and signed transverse Jacobi field. Dense state
 * [u,v,theta,j,j'] at distance s. theta is measured in the chart frame. */
export function geodesic(
  field: FrameField,
  point: Pair,
  angle: number,
  distance: number,
  options: RayOptions = {},
) {
  if (!(distance > 0 && Number.isFinite(distance)))
    throw new RangeError('Expected a positive finite distance')
  const system: OdeSystem = {
    dimension: 5,
    rhs(_s, y, out) {
      const g = checkedFrame(field, y[0]!, y[1]!)
      const v = Math.sin(y[2]!) / g.C,
        u = (Math.cos(y[2]!) - g.B * v) / g.A
      out[0] = u
      out[1] = v
      out[2] = -g.omegaU * u - g.omegaV * v
      out[3] = y[4]!
      out[4] = -g.K * y[3]!
    },
  }
  const events: OdeEvent[] = []
  const { bounds, jacobi = [0, 1] } = options
  const initial = Float64Array.of(...point, angle, ...jacobi)
  if (bounds) {
    if (!bounds.contains(...point)) throw new RangeError('Launch outside board')
    const d = new Float64Array(5)
    system.rhs(0, initial, d)
    for (const [i, name] of edges.entries()) {
      const axis = i >> 1,
        range = axis === 0 ? bounds.u : bounds.v
      const sign = i % 2 ? -1 : 1,
        limit = sign === 1 ? range.a : range.b
      if (initial[axis] === limit) {
        if (sign * d[axis]! < 0) throw new RangeError('Outward launch on ' + name)
        if (d[axis] === 0) throw new RangeError('Tangent launch on ' + name)
      }
      events.push({
        name,
        direction: -1,
        terminal: true,
        g: (_s, y) => sign * (y[axis]! - limit),
        slope: (_s, y) => {
          system.rhs(0, y, d)
          return sign * d[axis]!
        },
      })
    }
  }
  events.push({ name: 'focus', g: (_s, y) => y[3]!, slope: (_s, y) => y[4]! })
  const result = record(solver(system, options), initial, { from: 0, to: distance, events })
  if (!result.trajectory || (result.status !== 'ok' && result.status !== 'event'))
    throw new Error('Geodesic integration: ' + result.status)
  return {
    trajectory: result.trajectory,
    length: result.t,
    edge: result.events.find(e => e.terminal)?.name,
    foci: result.events.filter(e => e.name === 'focus').map(e => e.t),
  }
}
