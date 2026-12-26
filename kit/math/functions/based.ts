import {
  chart,
  checkCoordinates,
  EvaluationError,
  type Chart,
  type ChartCoordinates,
  type Range,
} from '../domain.ts'
import type { ChartPath } from '../metric.ts'
import type { SurfaceFrame } from '../surface-geometry.ts'
import type { Space } from './formula.ts'
import { evaluate, linearize, type MathMap } from './maps.ts'

/** A local coordinate value. A point's identity identifies its fiber. */
export interface BasedPoint<N extends number = number> {
  readonly kind: 'point'
  readonly space: Space<N>
  readonly coordinates: readonly number[]
}

export interface Tangent<N extends number = number> {
  readonly kind: 'tangent'
  readonly at: BasedPoint<N>
  readonly components: readonly number[]
}

export interface Covector<N extends number = number> {
  readonly kind: 'covector'
  readonly at: BasedPoint<N>
  readonly components: readonly number[]
}

function snapshot(space: Space, values: ArrayLike<number>) {
  if (values.length !== space.size)
    throw new RangeError('Wrong number of coordinates for ' + space.name)
  const copy = Array.from(values)
  if (!copy.every(Number.isFinite)) throw new RangeError('Expected finite coordinates')
  return Object.freeze(copy)
}

export function point<N extends number>(
  space: Space<N>,
  coordinates: ArrayLike<number>,
): BasedPoint<N> {
  return Object.freeze({ kind: 'point', space, coordinates: snapshot(space, coordinates) })
}

function checkPoint(p: BasedPoint, space?: Space) {
  if (p.kind !== 'point') throw new TypeError('Expected a point')
  if (space && p.space !== space) throw new TypeError('Different coordinate space')
}

export function tangent<N extends number>(
  at: BasedPoint<N>,
  components: ArrayLike<number>,
): Tangent<N> {
  checkPoint(at)
  return Object.freeze({ kind: 'tangent', at, components: snapshot(at.space, components) })
}

export function covector<N extends number>(
  at: BasedPoint<N>,
  components: ArrayLike<number>,
): Covector<N> {
  checkPoint(at)
  return Object.freeze({ kind: 'covector', at, components: snapshot(at.space, components) })
}

function checkBase(p: BasedPoint, x: Tangent | Covector, kind: 'tangent' | 'covector') {
  if (x.kind !== kind) throw new TypeError('Expected a ' + kind)
  if (x.at !== p) throw new TypeError('Different base point')
}

/** Natural pairing. No inner product or identification with the dual is used. */
export function pair(a: Covector, v: Tangent) {
  checkBase(a.at, a, 'covector')
  checkBase(a.at, v, 'tangent')
  let sum = 0
  for (let i = 0; i < a.components.length; i++) sum += a.components[i]! * v.components[i]!
  if (!Number.isFinite(sum)) throw new RangeError('Nonfinite pairing')
  return sum
}

export function evaluateAt(f: MathMap, p: BasedPoint) {
  checkPoint(p, f.source)
  return point(f.target, evaluate(f, p.coordinates))
}

/** Retain one local calculation. Its output point is the base of every
 * pushed tangent and the required base of every covector to pull back. */
export function linearizeAt<N extends number>(f: MathMap, p: BasedPoint<N>) {
  checkPoint(p, f.source)
  const L = linearize(f, p.coordinates)
  const value = point(f.target, L.value)
  return Object.freeze({
    point: p,
    value,
    push(v: Tangent<N>) {
      checkBase(p, v, 'tangent')
      return tangent(value, L.push(v.components))
    },
    pull(a: Covector) {
      checkBase(value, a, 'covector')
      return covector(p, L.pull(a.components))
    },
  })
}

function checkDomain(domain: Chart, p: BasedPoint) {
  const u = p.coordinates[0]!,
    v = p.coordinates[1]!
  if (!domain.contains(u, v)) throw new EvaluationError('outside', 'chart', u, v)
}

/** Restrict a named coordinate convention to a rectangle. */
export function chartOn(space: Space<2>, u: Range, v: Range) {
  if (space.size !== 2) throw new TypeError('A chart needs two coordinates')
  const domain = chart(u, v)
  return Object.freeze({
    ...domain,
    coordinateSpace: space,
    point: (coordinates: ArrayLike<number>) => {
      const p = point(space, coordinates)
      checkDomain(domain, p)
      return p
    },
  })
}

function isPlane(space: object): space is Space<2> {
  return 'size' in space && space.size === 2 && 'name' in space && typeof space.name === 'string'
}

function coordinatesOf(x: ChartCoordinates & { readonly chart: Chart }): Space<2> {
  checkCoordinates(x.chart, x)
  const space = x.coordinateSpace ?? x.chart.coordinateSpace
  if (!space || !isPlane(space))
    throw new TypeError('Expected a named two-dimensional coordinate space')
  return space
}

/** Bind a path sample's velocity to its position from the very same read. */
export function velocityAt(path: ChartPath, t: number) {
  const space = coordinatesOf(path)
  if (!path.domain.contains(t)) throw new EvaluationError('outside', 'velocityAt', t)
  const sample = path.at(t)
  const p = point(space, sample.point)
  checkDomain(path.chart, p)
  return tangent(p, sample.velocity)
}

// Only the metric factor R = [[A,B],[0,C]] is needed here. The connection,
// orientation and curvature of a full SurfaceFrame are irrelevant.
interface FactoredMetric extends ChartCoordinates {
  readonly chart: Chart
  frame(u: number, v: number): Pick<SurfaceFrame, 'A' | 'B' | 'C'>
}

export function metricAt<N extends number>(metric: FactoredMetric, p: BasedPoint<N>) {
  checkPoint(p, coordinatesOf(metric))
  checkDomain(metric.chart, p)
  const { A, B, C } = metric.frame(p.coordinates[0]!, p.coordinates[1]!)
  if (!(A > 0 && C > 0 && [A, B, C].every(Number.isFinite)))
    throw new RangeError('Invalid metric factor')
  return Object.freeze({
    point: p,
    lower(v: Tangent<N>) {
      checkBase(p, v, 'tangent')
      const x = A * v.components[0]! + B * v.components[1]!
      return covector(p, [A * x, B * x + C * (C * v.components[1]!)])
    },
    raise(a: Covector<N>) {
      checkBase(p, a, 'covector')
      const x = a.components[0]! / A
      const v = (a.components[1]! - B * x) / C / C
      return tangent(p, [(x - B * v) / A, v])
    },
  })
}
