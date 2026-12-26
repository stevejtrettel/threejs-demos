import { chartPath, inducedMetric, lift, surface, type Pair } from 'kit/math'
import {
  chartOn,
  formula,
  metricFromFormula,
  space,
  surfaceFromFormula,
  tangent,
} from 'kit/math/functions'
import { dop853, geodesicProblem, requireComplete, solve, type Connection } from 'kit/math/problems'

export const uv = space('saddle chart', 2)
export const D = chartOn(uv, [-3, 3], [-3, 3])
const X = formula(uv, space('ambient', 3), (u, v) => [u, v, u.mul(v)])
export const saddle = surfaceFromFormula(D, X)
export const plane = surface(D, (u, v) => [u, v, 0])
export const curved = inducedMetric(saddle)
export const flat = metricFromFormula(
  D,
  formula(uv, space('E,F,G', 3), () => [1, 0, 1]),
)

// Only X_uv is nonzero. Its orthogonal projection onto the tangent plane
// has coefficients (v,u)/(1+u²+v²) in the basis X_u, X_v.
export const connection: Connection = {
  chart: D,
  christoffel(u, v) {
    const d = 1 + u * u + v * v
    return [
      [0, 0],
      [v / d, u / d],
      [0, 0],
    ]
  },
}
export const flatConnection: Connection = {
  chart: D,
  christoffel: () => [
    [0, 0],
    [0, 0],
    [0, 0],
  ],
}

export type Geometry = 'induced' | 'flat'
export type Clock = 'time' | 'distance'
export type Slope = 1 | 2

/** Exact length on the positive straight chart line (r,b r) lifted to the saddle. */
export function lineLength(r: number, b: number) {
  const c = Math.hypot(1, b)
  if (!b) return r
  return (r * Math.hypot(c, 2 * b * r) + ((c * c) / (2 * b)) * Math.asinh((2 * b * r) / c)) / 2
}

const method = dop853({ rtol: 1e-12, atol: 1e-13, hmax: 0.1 })
const origin = D.point([0, 0])

export function study(b: Slope, geometry: Geometry) {
  const initial = tangent(origin, [1, b])
  const problem = geodesicProblem(geometry === 'flat' ? flatConnection : connection, {
    initial,
    time: [0, 1],
  })
  const run = solve(problem, method)
  const curve = requireComplete(run)
  const { trajectory } = curve
  const speed = Math.hypot(1, b)
  const line = chartPath([0, 1], D, r => ({ point: [r, b * r], velocity: [1, b] }))
  const views = (path: typeof line) => ({ chart: lift(plane, path), surface: lift(saddle, path) })
  const geodesic = views(curve),
    reference = views(line)
  const length = (r: number) => (geometry === 'flat' ? speed * r : lineLength(r, b))
  function parameter(t: number, clock: Clock) {
    if (!trajectory.domain.contains(t)) throw new RangeError('Outside the study interval')
    if (clock === 'time' || geometry === 'flat' || t === 0) return t
    // The lifted line has speed at least the launch speed. The root lies in [0,t].
    let lo = 0,
      hi = t
    for (let i = 0; i < 54; i++) {
      const r = (lo + hi) / 2
      if (length(r) < speed * t) lo = r
      else hi = r
    }
    return (lo + hi) / 2
  }
  function compare(t: number, clock: Clock) {
    const r = parameter(t, clock)
    const [u, v] = curve.at(t).point
    const linePoint: Pair = [r, b * r]
    return {
      t,
      r,
      u,
      v,
      linePoint,
      distance: speed * t,
      lineDistance: length(r),
      chartGap: Math.hypot(u - r, v - b * r),
      deviation: v - b * u,
    }
  }
  return {
    b,
    geometry,
    speed,
    curve,
    trajectory,
    geodesic,
    reference,
    line,
    compare,
    report: run.report,
  }
}
