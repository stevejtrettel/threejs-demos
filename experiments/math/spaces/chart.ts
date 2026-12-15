// A checked authoring boundary around the existing coordinate kernels.
// Each point names a chart on a local sheet, even at a self-intersection.
import { space as coordinates, numerical, real, type Formula, type Space } from 'kit/math/functions'
import { operator, scalar, space } from '../operators/operator.ts'

export type Pair = readonly [number, number]
export interface Point {
  readonly chart: Space<2>
  readonly xy: Pair
  tangent(x: number, y: number): Tangent
  covector(x: number, y: number): Covector
}
export interface Tangent {
  readonly kind: 'tangent'
  readonly at: Point
  readonly xy: Pair
}
export interface Covector {
  readonly kind: 'covector'
  readonly at: Point
  readonly xy: Pair
}

function pair(x: number, y: number): Pair {
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new RangeError('Expected finite components')
  return Object.freeze([x, y])
}

export function checkBase(p: Point, a: Tangent | Covector, kind: 'tangent' | 'covector') {
  if (a.kind !== kind) throw new TypeError('Expected a ' + kind)
  const q = a.at
  if (p.chart !== q.chart || p.xy[0] !== q.xy[0] || p.xy[1] !== q.xy[1])
    throw new TypeError('Different base point or chart')
}

export function pairing(a: Covector, v: Tangent) {
  checkBase(a.at, a, 'covector')
  checkBase(a.at, v, 'tangent')
  return a.xy[0] * v.xy[0] + a.xy[1] * v.xy[1]
}

export function chart(name: string, contains: (x: number, y: number) => boolean = () => true) {
  const coords = coordinates(name, 2)
  function check(p: Point) {
    if (p.chart !== coords) throw new TypeError('Wrong chart')
    if (!contains(...p.xy)) throw new RangeError('Outside ' + name)
  }
  function point(x: number, y: number): Point {
    const p: Point = {
      chart: coords,
      xy: pair(x, y),
      tangent: (u, v) => Object.freeze({ kind: 'tangent', at: p, xy: pair(u, v) }),
      covector: (a, b) => Object.freeze({ kind: 'covector', at: p, xy: pair(a, b) }),
    }
    check(p)
    return Object.freeze(p)
  }
  return Object.freeze({ coords, point, space: space<Point, Tangent, Covector>(name, pairing, check) })
}

export type Chart = ReturnType<typeof chart>

// A map need not be invertible. Only use it as a change of coordinates
// on a known regular overlap. Intermediate point checks survive composition.
export function map(U: Chart, V: Chart, f: Formula) {
  if (f.source !== U.coords || f.target !== V.coords) throw new TypeError('Wrong map spaces')
  const F = numerical(f)
  const toPoint = (y: Float64Array) => V.point(y[0]!, y[1]!)
  return operator(
    U.space,
    V.space,
    (p) => {
      const y = new Float64Array(2)
      F.run(Float64Array.from(p.xy), y)
      return toPoint(y)
    },
    (p) => {
      const L = F.linearize!(Float64Array.from(p.xy))
      const q = toPoint(L.value)
      const out = new Float64Array(2)
      return {
        value: q,
        push(v) {
          checkBase(p, v, 'tangent')
          L.push(Float64Array.from(v.xy), out)
          return q.tangent(out[0]!, out[1]!)
        },
        pull(a) {
          checkBase(q, a, 'covector')
          L.pull(Float64Array.from(a.xy), out)
          return p.covector(out[0]!, out[1]!)
        },
      }
    },
  )
}

export function field(U: Chart, f: Formula) {
  if (f.source !== U.coords || f.target !== real) throw new TypeError('Wrong field spaces')
  const F = numerical(f)
  return operator(
    U.space,
    scalar,
    (p) => {
      const y = new Float64Array(1)
      F.run(Float64Array.from(p.xy), y)
      return y[0]!
    },
    (p) => {
      const L = F.linearize!(Float64Array.from(p.xy))
      const df = new Float64Array(2)
      L.pull(Float64Array.of(1), df)
      const a = p.covector(df[0]!, df[1]!)
      return {
        value: L.value[0]!,
        push: (v) => pairing(a, v),
        pull: (c) => p.covector(c * df[0]!, c * df[1]!),
      }
    },
  )
}
