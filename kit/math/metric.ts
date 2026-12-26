import {
  asInterval,
  checkCoordinates,
  EvaluationError,
  type Chart,
  type ChartCoordinates,
  type Interval,
  type Pair,
  type Range,
} from './domain.ts'
import {
  arcLength,
  checkedFrame,
  geodesic,
  parallelGuide,
  transportAlong,
  type GeometryAccuracy,
  type GuidePoint,
  type RayOptions,
} from './geodesics.ts'
import { chartCurve } from './maps.ts'
import {
  components,
  surfaceGeometry,
  type FrameField,
  type SurfaceJet,
} from './surface-geometry.ts'

/** Enough to measure a path. Velocity is d(u,v)/dt in the shared chart,
 * independent of the metric used to produce or measure the path. */
export interface ChartPath extends ChartCoordinates {
  readonly chart: Chart
  readonly domain: Interval
  at(t: number): GuidePoint
}

/** One rule supplies both the drawable coordinates and the velocity for geometry. */
export function chartPath(range: Range, chart: Chart, rule: (t: number) => GuidePoint) {
  const domain = asInterval(range)
  function at(t: number) {
    if (!domain.contains(t)) throw new EvaluationError('outside', 'chartPath', t)
    const sample = rule(t)
    const { point, velocity } = sample
    if (
      !Number.isFinite(point[0]) ||
      !Number.isFinite(point[1]) ||
      !Number.isFinite(velocity[0]) ||
      !Number.isFinite(velocity[1])
    ) {
      throw new EvaluationError('nonfinite', 'chartPath', t)
    }
    if (!chart.contains(...point)) throw new EvaluationError('outside', 'chartPath', ...point)
    return sample
  }
  return { ...chartCurve(domain, chart, t => at(t).point), chart, at }
}

/** An oriented two-dimensional metric supplied in the frame starting along ∂u.
 * The integration chart must cover internal Runge–Kutta stages as well as the
 * solution. Use a smaller options.bounds rectangle for edge events.
 * Keep field and its captured inputs stable for the lifetime of any retained
 * ray. Its curve.at(s) reconstructs coordinate velocity from this frame. */
export function metric(chart: Chart, field: FrameField, coordinateSpace = chart.coordinateSpace) {
  checkCoordinates(chart, { coordinateSpace })
  function bounded(u: number, v: number) {
    if (!chart.contains(u, v)) throw new EvaluationError('outside', 'metric', u, v)
    return field(u, v)
  }
  function frame(u: number, v: number) {
    return checkedFrame(bounded, u, v)
  }
  function guide(c: ChartPath) {
    if (c.chart !== chart) throw new TypeError('Different coordinate charts')
    checkCoordinates({ coordinateSpace }, c)
    return (t: number) => c.at(t)
  }
  return {
    chart,
    frame,
    coordinateSpace,
    arcLength(c: ChartPath, accuracy?: GeometryAccuracy) {
      return arcLength(bounded, c.domain, guide(c), accuracy)
    },
    transport(c: ChartPath, accuracy?: GeometryAccuracy) {
      return parallelGuide(bounded, c.domain, guide(c), accuracy)
    },
    transportAlong(c: ChartPath, accuracy?: GeometryAccuracy) {
      return transportAlong(bounded, c.domain, guide(c), accuracy)
    },
    geodesic(point: Pair, angle: number, distance: number, options?: RayOptions) {
      const ray = geodesic(bounded, point, angle, distance, options)
      // Drawing a recorded ray should not evaluate the metric at every sample.
      const positions = chartCurve(ray.trajectory.domain, chart, s => {
        const y = ray.trajectory.evaluate(s)
        return [y[0]!, y[1]!]
      })
      function at(s: number): GuidePoint {
        const y = ray.trajectory.evaluate(s)
        const u = y[0]!,
          v = y[1]!,
          theta = y[2]!
        return {
          point: [u, v],
          velocity: components(frame(u, v), Math.cos(theta), Math.sin(theta)),
        }
      }
      return { ...ray, curve: { ...positions, chart, coordinateSpace, at } }
    },
  }
}

export type Metric = ReturnType<typeof metric>

/** Takes either analytic partials or a surfaceFromFormula result. */
export function inducedMetric(
  X: ChartCoordinates & { readonly domain: Chart; partials(u: number, v: number): SurfaceJet },
) {
  return metric(X.domain, (u, v) => surfaceGeometry(X.partials(u, v)), X.coordinateSpace)
}
