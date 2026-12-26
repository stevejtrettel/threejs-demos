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
import { checkedFrame, type GeometryAccuracy } from './frame-field.ts'
import { geodesic, type RayOptions } from './geodesics.ts'
import { innerProduct } from './inner-product.ts'
import { matrix } from './linear/matrix.ts'
import { chartCurve } from './maps.ts'
import { complete } from './results.ts'
import {
  components,
  surfaceGeometry,
  type FrameField,
  type SurfaceJet,
} from './surface-geometry.ts'
import { arcLength, parallelGuide, transportAlong, type GuidePoint } from './transport.ts'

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
 * ray. Its at(s) reconstructs coordinate velocity from this frame. */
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
    /** The inner product at a point (u, v). */
    at([u, v]: Pair) {
      const { A, B, C } = frame(u, v)
      const F = A * B
      return innerProduct(
        matrix([
          [A * A, F],
          [F, B * B + C * C],
        ]),
        [u, v],
      )
    },
    launch,
    /** The geodesic with this velocity at the start, for 0 ≤ t ≤ to, or backward
     * if `to` is negative. Its speed is constant. */
    geodesic(point: Pair, velocity: Pair, to: number, options?: RayOptions) {
      const { A, B, C } = frame(...point)
      const [x, y] = [A * velocity[0] + B * velocity[1], C * velocity[1]]
      const speed = Math.hypot(x, y) * Math.sign(to)
      if (!(speed !== 0 && Number.isFinite(speed * to))) {
        throw new RangeError('Expected a finite nonzero velocity and parameter')
      }
      const ray = launch(
        point,
        Math.atan2(Math.sign(to) * y, Math.sign(to) * x),
        speed * to,
        options,
      )
      const end = ray.length / speed
      // Dividing and multiplying again can round past the end.
      const distance = (t: number) => Math.min(speed * t, ray.length)
      const path = chartPath(end > 0 ? [0, end] : [end, 0], chart, t => {
        const { point, velocity } = ray.at(distance(t))
        return { point, velocity: [speed * velocity[0], speed * velocity[1]] }
      })
      return {
        ...complete,
        ...path,
        coordinateSpace,
        evaluate: (t: number) => ray.evaluate(distance(t)),
        t: end,
        edge: ray.edge,
        foci: ray.foci.map(s => s / speed),
      }
    },
  }

  /** The geodesic leaving a point at an angle from ∂u, as a curve in arc length. */
  function launch(point: Pair, angle: number, distance: number, options?: RayOptions) {
    const { trajectory, ...ray } = geodesic(bounded, point, angle, distance, options)
    // Drawing a recorded ray should not evaluate the metric at every sample.
    const positions = chartCurve(trajectory.domain, chart, s => {
      const y = trajectory.evaluate(s)
      return [y[0]!, y[1]!]
    })
    function at(s: number): GuidePoint {
      const y = trajectory.evaluate(s)
      const u = y[0]!,
        v = y[1]!,
        theta = y[2]!
      return {
        point: [u, v],
        velocity: components(frame(u, v), Math.cos(theta), Math.sin(theta)),
      }
    }
    return { ...complete, ...positions, ...ray, trajectory, chart, coordinateSpace, at }
  }
}

export type Metric = ReturnType<typeof metric>

/** Takes either analytic partials or a surfaceFromFormula result. */
export function inducedMetric(
  X: ChartCoordinates & { readonly domain: Chart; partials(u: number, v: number): SurfaceJet },
) {
  return metric(X.domain, (u, v) => surfaceGeometry(X.partials(u, v)), X.coordinateSpace)
}
