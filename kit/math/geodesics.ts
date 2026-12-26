import type { Chart, Pair } from './domain.ts'
import { checkedFrame, solver, type GeometryAccuracy } from './frame-field.ts'
import type { OdeEvent } from './integrate/events.ts'
import { record } from './integrate/integrate.ts'
import type { OdeSystem } from './integrate/types.ts'
import { components, type FrameField } from './surface-geometry.ts'

export interface RayOptions extends GeometryAccuracy {
  /** Clip to a visible rectangle. The field must extend beyond its edges for RK stages. */
  bounds?: Chart
  /** Initial transverse variation [j, dj/ds]. The default varies launch angle. */
  jacobi?: Pair
}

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
  const { bounds, jacobi = [0, 1] } = options
  const system = geodesicEquations(field)
  const initial = Float64Array.of(...point, angle, ...jacobi)
  const events: OdeEvent[] = bounds ? edgeEvents(bounds, system, initial) : []
  // Nearby geodesics of the family meet, to first order, where j = 0.
  events.push({ name: 'focus', g: (_s, y) => y[3]!, slope: (_s, y) => y[4]! })

  const result = record(solver(system, options), initial, { from: 0, to: distance, events })
  if (!result.trajectory || result.kind !== 'complete')
    throw new Error('Geodesic integration: ' + result.reason)
  return {
    trajectory: result.trajectory,
    length: result.t,
    edge: result.endedBy?.name,
    foci: result.events.filter(e => e.name === 'focus').map(e => e.t),
  }
}

/** The velocity is (cos θ, sin θ) in the frame. It is parallel along the curve,
 * so θ′ = −ω(u′, v′), and nearby geodesics separate by j″ = −K j. Evolving the
 * angle, rather than the velocity, keeps the speed equal to 1. */
function geodesicEquations(field: FrameField): OdeSystem {
  return {
    dimension: 5,
    rhs(_s, y, out) {
      const g = checkedFrame(field, y[0]!, y[1]!)
      const theta = y[2]!
      const [u, v] = components(g, Math.cos(theta), Math.sin(theta))
      out[0] = u
      out[1] = v
      out[2] = -g.omegaU * u - g.omegaV * v
      out[3] = y[4]!
      out[4] = -g.K * y[3]!
    },
  }
}

/** For each edge, the coordinate it bounds and the sign that points inward. */
const edges = [
  { name: 'uMin', axis: 0, inward: 1 },
  { name: 'uMax', axis: 0, inward: -1 },
  { name: 'vMin', axis: 1, inward: 1 },
  { name: 'vMax', axis: 1, inward: -1 },
]

/** Stop at the first edge that the ray leaves through. A ray may start on an
 * edge only if it heads inside, because a zero at the start is not an event. */
function edgeEvents(bounds: Chart, system: OdeSystem, initial: Float64Array): OdeEvent[] {
  if (!bounds.contains(initial[0]!, initial[1]!)) throw new RangeError('Launch outside board')

  function limit(axis: number, inward: number) {
    const range = axis === 0 ? bounds.u : bounds.v
    return inward > 0 ? range.a : range.b
  }

  const velocity = new Float64Array(system.dimension)
  system.rhs(0, initial, velocity)
  for (const { name, axis, inward } of edges) {
    if (initial[axis] !== limit(axis, inward)) continue
    if (inward * velocity[axis]! < 0) throw new RangeError('Outward launch on ' + name)
    if (velocity[axis] === 0) throw new RangeError('Tangent launch on ' + name)
  }

  return edges.map(({ name, axis, inward }) => {
    const edge = limit(axis, inward)
    return {
      name,
      direction: -1,
      terminal: true,
      g: (_s, y) => inward * (y[axis]! - edge),
      slope(s, y) {
        system.rhs(s, y, velocity)
        return inward * velocity[axis]!
      },
    }
  })
}
