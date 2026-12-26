import {
  checkCoordinates,
  EvaluationError,
  type Chart,
  type ChartCoordinates,
  type Pair,
} from '../domain.ts'
import type { Tangent } from '../functions/based.ts'
import { Dop853, type Dop853Options } from '../integrate/dop853.ts'
import type { OdeEvent } from '../integrate/events.ts'
import { record } from '../integrate/integrate.ts'
import type { Trajectory } from '../integrate/trajectory.ts'
import type { OdeSystem, StepStats, StepStatus } from '../integrate/types.ts'
import { chartPath } from '../metric.ts'

/** Symmetric part of a chart connection in the order uu, uv, vv.
 * Each coefficient is a vector with upper index u, v. */
export interface Connection extends ChartCoordinates {
  readonly chart: Chart
  christoffel(u: number, v: number): readonly [Pair, Pair, Pair]
}

type Launch = { point: Pair; velocity: Pair } | { initial: Tangent<2> }
type InitialData = Launch & {
  /** Increasing or decreasing affine time, with launch at the first endpoint. */
  time: Pair
  /** Optional inner rectangle for detecting exits. Allow room for internal stages. */
  bounds?: Chart
}

/** Describe the initial value problem without evaluating the connection. */
export function geodesicProblem(connection: Connection, data: InitialData) {
  const { chart } = connection
  checkCoordinates(chart, connection)
  const coordinateSpace = connection.coordinateSpace ?? chart.coordinateSpace
  if ('initial' in data) {
    if (data.initial.kind !== 'tangent') throw new TypeError('Expected a tangent')
    if (data.initial.at.space !== coordinateSpace) throw new TypeError('Different coordinate space')
  }
  const point = 'initial' in data ? data.initial.at.coordinates : data.point
  const velocity = 'initial' in data ? data.initial.components : data.velocity
  const [from, to] = data.time
  if (
    point.length !== 2 ||
    velocity.length !== 2 ||
    !velocity.every(Number.isFinite) ||
    !chart.contains(point[0]!, point[1]!) ||
    !Number.isFinite(to - from) ||
    from === to
  )
    throw new RangeError('Invalid geodesic launch or time interval')
  const { bounds } = data
  if (bounds) {
    checkCoordinates({ coordinateSpace }, bounds)
    if (
      !chart.contains(bounds.u.a, bounds.v.a) ||
      !chart.contains(bounds.u.b, bounds.v.b) ||
      !bounds.contains(point[0]!, point[1]!)
    )
      throw new RangeError('Invalid geodesic bounds')
  }
  return Object.freeze({
    connection,
    coordinateSpace,
    from,
    to,
    bounds,
    initial: Object.freeze([...point, ...velocity]),
  })
}

export type GeodesicProblem = ReturnType<typeof geodesicProblem>

function equations({ connection }: GeodesicProblem): OdeSystem {
  return {
    dimension: 4,
    rhs(_t, y, out) {
      const u = y[0]!,
        v = y[1]!,
        a = y[2]!,
        b = y[3]!
      if (!connection.chart.contains(u, v)) throw new EvaluationError('outside', 'connection', u, v)
      const [uu, uv, vv] = connection.christoffel(u, v)
      out[0] = a
      out[1] = b
      for (const k of [0, 1] as const) {
        const acceleration = -(uu[k] * a * a + 2 * uv[k] * a * b + vv[k] * b * b)
        if (!Number.isFinite(acceleration))
          throw new EvaluationError('nonfinite', 'acceleration', u, v)
        out[k + 2] = acceleration
      }
    },
  }
}

function exits({ bounds, initial, from, to }: GeodesicProblem): OdeEvent[] {
  if (!bounds) return []
  return ['uMin', 'uMax', 'vMin', 'vMax'].map((name, i) => {
    const axis = i >> 1,
      range = axis === 0 ? bounds.u : bounds.v
    const sign = i % 2 === 0 ? 1 : -1
    const limit = sign === 1 ? range.a : range.b
    if (initial[axis] === limit && Math.sign(to - from) * sign * initial[axis + 2]! <= 0)
      throw new RangeError('Launch must point into the bounds on ' + name)
    return {
      name,
      direction: -1,
      terminal: true,
      g: (_t, y) => sign * (y[axis]! - limit),
      slope: (_t, y) => sign * y[axis + 2]!,
    }
  })
}

function solution(problem: GeodesicProblem, trajectory: Trajectory) {
  const curve = chartPath(trajectory.domain, problem.connection.chart, t => {
    const y = trajectory.evaluate(t)
    return { point: [y[0]!, y[1]!], velocity: [y[2]!, y[3]!] }
  })
  return { trajectory, curve: { ...curve, coordinateSpace: problem.coordinateSpace } }
}

type Stop = Exclude<StepStatus, 'ok' | 'reachedLimit'> | 'tooManySteps' | 'event' | EvaluationError
type Report = {
  method: 'DOP853'
  requested: Pair
  stats: StepStats
  rtol: number
  atol: number | Float64Array
  hmax: number
  edge?: string
}
type Answer = ReturnType<typeof solution>
export type GeodesicRun =
  | { kind: 'complete'; solution: Answer; report: Report }
  | { kind: 'partial'; prefix: Answer; coverage: Pair; reason: Stop; report: Report }
  | { kind: 'failed'; reason: Stop; report: Report }

/** Reuse method settings across independent runs. Each run owns its stepper. */
export function dop853(options: Dop853Options & { maxSteps?: number }) {
  const { maxSteps = 100000, ...settings } = options
  const copyTolerance = (a: number | Float64Array) => (typeof a === 'number' ? a : a.slice())
  settings.atol = copyTolerance(settings.atol)
  return {
    solve(problem: GeodesicProblem): GeodesicRun {
      const { from, to, initial } = problem
      const stepper = new Dop853(equations(problem), settings)
      const report: Report = {
        method: 'DOP853',
        requested: [from, to],
        stats: stepper.stats,
        rtol: settings.rtol,
        atol: copyTolerance(settings.atol),
        hmax: settings.hmax ?? Infinity,
      }
      try {
        const run = record(stepper, initial, { from, to, maxSteps, events: exits(problem) })
        report.stats = run.stats
        if (run.events.length) report.edge = run.events[0]!.name
        if (run.status === 'ok' || (run.status === 'event' && run.t === to)) {
          if (!run.trajectory) throw new Error('Missing geodesic trajectory')
          return { kind: 'complete', solution: solution(problem, run.trajectory), report }
        }
        if (!run.trajectory) return { kind: 'failed', reason: run.status, report }
        return {
          kind: 'partial',
          prefix: solution(problem, run.trajectory),
          coverage: [from, run.t],
          reason: run.status,
          report,
        }
      } catch (error) {
        if (!(error instanceof EvaluationError)) throw error
        return { kind: 'failed', reason: error, report }
      }
    },
  }
}

/** Perform operator-specific setup now. The prepared method can serve many loads. */
export function prepare<A, P>(operator: A, method: { prepare(operator: A): P }): P {
  return method.prepare(operator)
}

export function solve<P, R>(problem: P, method: { solve(problem: P): R }): R {
  return method.solve(problem)
}

export function requireComplete<S>(
  run: { kind: 'complete'; solution: S } | { kind: 'partial' | 'failed'; reason: unknown },
): S {
  if (run.kind === 'complete') return run.solution
  throw new Error('Incomplete calculation: ' + String(run.reason), { cause: run })
}
