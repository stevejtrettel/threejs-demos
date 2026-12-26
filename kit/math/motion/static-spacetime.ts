import { apply, space, type Formula } from '../functions/formula.ts'
import { compile } from '../functions/execute.ts'
import { components } from './components.ts'
import { metricField, type MetricField } from './metric.ts'

export interface StaticSpacetime {
  readonly space: MetricField
  /** −N² dt² + h, in coordinates (t, x¹ … xⁿ). */
  readonly metric: MetricField
  /** h/N² on space. Its geodesics are the paths of light rays, and its length
   * along one is the coordinate time t that the light takes (Fermat). */
  readonly optical: MetricField
  /** The future null vector (dt, dx) over a spatial direction dx, with dt = |dx|/N. */
  light(x: ArrayLike<number>, direction: ArrayLike<number>): Float64Array
}

/** The spacetime ds² = −N² dt² + h, for a Riemannian metric h and a positive
 * scalar formula N² on space. Units have c = 1.
 *
 * The coordinates t and x end where N² reaches zero, at a horizon. Light takes
 * infinite time t to get there, so end such geodesics with an event outside it. */
export function staticSpacetime(lapseSquared: Formula, h: MetricField): StaticSpacetime {
  if (lapseSquared.source !== h.space || lapseSquared.target.size !== 1) {
    throw new TypeError('Expected the squared lapse as a scalar formula on space')
  }
  const n = h.space.size

  const metric = metricField(
    components(space(`t and ${h.space.name}`, n + 1), ([, ...x]) => {
      const N2 = apply(lapseSquared, ...x)[0]!
      const spatial = apply(h.components, ...x)
      return [
        [N2.mul(-1), ...x.map(() => 0)],
        ...x.map((_, i) => [0, ...spatial.slice(i * n, (i + 1) * n)]),
      ]
    }),
  )

  const optical = metricField(
    components(h.space, x => {
      // The root fails where N² < 0, so no path can start behind a horizon or step over it.
      const N = apply(lapseSquared, ...x)[0]!.sqrt()
      const spatial = apply(h.components, ...x)
      return x.map((_, i) => spatial.slice(i * n, (i + 1) * n).map(entry => entry.div(N.square())))
    }),
  )

  const evaluateLapse = compile(lapseSquared)
  return {
    space: h,
    metric,
    optical,
    light(x, direction) {
      const N2 = new Float64Array(1)
      evaluateLapse(Float64Array.from(x), N2)
      if (!(N2[0]! > 0))
        throw new RangeError('Expected a point outside every horizon, where N² > 0')
      const length2 = h.at(x).inner(direction, direction)
      if (!(length2 > 0)) throw new RangeError('Expected a nonzero direction')
      return Float64Array.of(Math.sqrt(length2 / N2[0]!), ...Array.from(direction))
    },
  }
}
