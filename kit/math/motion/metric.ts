import { prepare } from '../functions/execute.ts'
import { differential, scalar, type Expr, type Formula, type Space } from '../functions/formula.ts'
import type { Matrix } from '../linear/matrix.ts'
import { components, matrixReader, pullbackComponents, type Rows } from './components.ts'
import { checkInvertible, factorMetric } from './inverse.ts'
import { mechanicalSystem, type MechanicalSystem } from './mechanical.ts'
import { geodesic, type Geodesic, type GeodesicOptions } from './geodesic.ts'

type Vector = ArrayLike<number>

/** The metric at one point. Vectors and covectors are lists of components. */
export interface InnerProduct {
  readonly matrix: Matrix
  inner(u: Vector, v: Vector): number
  /** The covector g(v, ·). */
  lower(v: Vector): Float64Array
  /** The vector v with g(v, ·) = a. */
  raise(a: Vector): Float64Array
}

/** A metric of any signature on one coordinate patch of any dimension. */
export interface MetricField {
  readonly space: Space
  /** The entries gᵢⱼ as a formula on space, row by row. */
  readonly components: Formula
  at(point: Vector): InnerProduct
  /** The vector field ∇f, defined by g(∇f, ·) = df. */
  gradient(f: Formula): (point: Vector) => Float64Array
  geodesic(point: Vector, velocity: Vector, to: number, options?: GeodesicOptions): Geodesic
}

// The builder receives as many expressions as the space has coordinates.
type Coordinates<N extends number> = Parameters<Parameters<typeof scalar<N>>[1]>

/** Write a metric as its matrix of components.
 *
 *     metricOn(polar, (r, theta) => [[1, 0], [0, r.square()]])
 */
export function metricOn<N extends number>(space: Space<N>, rows: (...q: Coordinates<N>) => Rows) {
  return metricField(components(space, q => rows(...(q as Coordinates<N>))))
}

/** Rows of a diagonal matrix. */
export function diagonal(...entries: (Expr | number)[]): Rows {
  return entries.map((entry, i) => entries.map((_, j) => (i === j ? entry : 0)))
}

/** The metric X*h pulled back by a map X. By default h is the Euclidean metric,
 * which gives the induced metric of an immersion. For a change of coordinates
 * this is the same metric h in the new chart. */
export function pullback(X: Formula, h?: MetricField) {
  if (h && h.space !== X.target) throw new TypeError('Expected a metric on the target of the map')
  return metricField(pullbackComponents(X, h?.components))
}

export function metricField(components: Formula): MetricField {
  const space = components.source
  const n = space.size
  const read = matrixReader(components)

  function vector(x: Vector) {
    const copy = Float64Array.from(x)
    if (copy.length !== n || !copy.every(Number.isFinite)) {
      throw new RangeError(`Expected ${n} finite components on ${space.name}`)
    }
    return copy
  }

  function at(point: Vector): InnerProduct {
    const matrix = read(vector(point))
    function lower(v: Vector) {
      return matrix.mulInto(new Float64Array(n), vector(v))
    }
    return {
      matrix,
      lower,
      raise(a) {
        checkInvertible(matrix, point)
        return factorMetric(matrix, point).solveInto(new Float64Array(n), vector(a))
      },
      inner(u, v) {
        const a = lower(v)
        return vector(u).reduce((sum, x, i) => sum + x * a[i]!, 0)
      },
    }
  }

  // Prepared on first use, then shared by every geodesic of this metric.
  let flow: MechanicalSystem | undefined

  const g: MetricField = {
    space,
    components,
    at,
    gradient(f) {
      if (f.source !== space || f.target.size !== 1)
        throw new TypeError('Expected a scalar formula on ' + space.name)
      const df = prepare(differential(f))
      return point => {
        const covector = new Float64Array(n)
        df(vector(point), covector)
        return at(point).raise(covector)
      }
    },
    geodesic(point, velocity, to, options) {
      flow ??= mechanicalSystem(g)
      return geodesic(g, flow, point, velocity, to, options)
    },
  }
  return g
}
