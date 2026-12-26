import { asInterval, chart, checkCoordinates, EvaluationError } from './domain.ts'
import type { Chart, ChartCoordinates, Interval, Pair, Range, Triple } from './domain.ts'
import { coordinates, type Coordinates, type Point, type PointLike } from './points.ts'

/** Anything with a value at each parameter: a curve, a recorded solution. */
export interface Path<P> {
  readonly domain: Interval
  evaluate(t: number): P
}

/** A path of points, in any dimension. One made by chartCurve stays in a chart. */
export interface Curve<P extends Point = Point> extends Path<P>, ChartCoordinates {
  readonly chart?: Chart
}

/** A map from a rectangle, with values in any dimension. */
export interface Patch<P extends Point = Point> extends ChartCoordinates {
  readonly domain: Chart
  readonly dimension: number
  evaluate(u: number, v: number): P
}

export type Surface = Patch<Triple>

function finite(p: Point): boolean {
  for (let i = 0; i < p.length; i++) if (!Number.isFinite(p[i])) return false
  return true
}

/** The curve t ↦ rule(t), in as many dimensions as the rule gives coordinates.
 *
 *     curve([0, 2 * Math.PI], t => [Math.cos(t), Math.sin(t), t / 5])
 */
export function curve<const P extends Point>(
  range: Range,
  rule: (t: number) => P,
): Curve<Coordinates<P>>
export function curve(range: Range, rule: (t: number) => PointLike): Curve
export function curve(range: Range, rule: (t: number) => PointLike): Curve {
  const domain = asInterval(range)
  // Known after the first evaluation. Making a curve never calls the rule.
  let dimension: number | undefined
  return {
    domain,
    evaluate(t) {
      if (!domain.contains(t)) throw new EvaluationError('outside', 'curve', t)
      // A copy, because the rule may reuse its own list.
      const p = coordinates(rule(t))
      dimension ??= p.length
      if (!p.length || p.length !== dimension) {
        throw new TypeError(`Curve gave ${p.length} coordinates after ${dimension}`)
      }
      if (!finite(p)) throw new EvaluationError('nonfinite', 'curve', t)
      return p
    },
  }
}

/** A curve in the coordinates of a chart, which must stay inside it. */
export function chartCurve(
  range: Range,
  chart: Chart,
  rule: (t: number) => PointLike,
): Curve<Pair> {
  const { domain, evaluate } = curve(range, rule)
  return {
    domain,
    chart,
    coordinateSpace: chart.coordinateSpace,
    evaluate(t) {
      const p = evaluate(t)
      const [u, v] = pair(p)
      if (!chart.contains(u, v)) throw new EvaluationError('outside', 'chartCurve', u, v)
      return [u, v]
    },
  }
}

function pair(p: PointLike): Pair {
  const uv = coordinates(p)
  if (uv.length !== 2) throw new TypeError('A chart path needs two coordinates')
  return uv as unknown as Pair
}

/** The map (u, v) ↦ rule(u, v) into any dimension. `surface` is the case of space. */
export function patch<const P extends Point>(
  domain: Chart,
  dimension: number,
  rule: (u: number, v: number) => PointLike,
): Patch<P> {
  return {
    domain,
    dimension,
    coordinateSpace: domain.coordinateSpace,
    evaluate(u, v) {
      if (!domain.contains(u, v)) throw new EvaluationError('outside', 'patch', u, v)
      const p = coordinates(rule(u, v))
      if (p.length !== dimension) {
        throw new TypeError(`Expected ${dimension} coordinates, received ${p.length}`)
      }
      if (!finite(p)) throw new EvaluationError('nonfinite', 'patch', u, v)
      return p as unknown as P
    },
  }
}

type SurfaceRule = (
  u: number,
  v: number,
) => Triple | Float64Array | { x: number; y: number; z: number }

/** A surface in space, over a chart or over the rectangle of two intervals.
 *
 *     surface([-2, 2], [-1, 1], (u, v) => [u, v, u * v])
 */
export function surface(domain: Chart, rule: SurfaceRule): Surface
export function surface(u: Range, v: Range, rule: SurfaceRule): Surface
export function surface(...args: [Chart, SurfaceRule] | [Range, Range, SurfaceRule]): Surface {
  if (args.length === 3 && !('u' in args[0])) return surface(chart(args[0], args[1]), args[2])
  if (args.length !== 2 || !('u' in args[0]) || typeof args[1] !== 'function') {
    throw new TypeError('Expected surface(chart, equation) or surface(U, V, equation)')
  }
  return patch(args[0], 3, args[1])
}

/** The curve X ∘ path on a surface, from a curve in its chart. */
export function lift<P extends Point>(
  X: Patch<P>,
  path: Path<Pair | Float64Array | { x: number; y: number }> &
    ChartCoordinates & { readonly chart?: Chart },
): Curve<P> {
  if (path.chart && path.chart !== X.domain) {
    throw new RangeError('Cannot lift across different charts')
  }
  checkCoordinates(X, path)
  return {
    domain: path.domain,
    evaluate: t => X.evaluate(...pair(path.evaluate(t))),
  }
}
