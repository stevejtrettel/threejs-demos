import {
  compose,
  formula,
  stack,
  type Formula,
  type Space,
  type Jet,
  type Differential,
  type NumericalMap,
} from '../functions/index.ts'
import { checkedDifferential } from '../functions/maps.ts'
import { levelSet } from './implicit.ts'
import { liftPath, type LiftSample } from './transport.ts'
import { check, type Vector } from './rows.ts'

export interface TrackingOptions {
  steps?: number
  refinements?: number
}
export type Coordinates = ArrayLike<number>

/** Local assumptions for queries from this center. Transport defines a new center. */
export interface BranchOptions {
  domain?: (parameter: Vector) => boolean
  accepts?: (root: Vector, parameter: Vector) => boolean
}

/** A numerical candidate and its implicit differential at the recovered point. */
export interface RootCorrection extends Differential {
  readonly requested: Vector
  readonly parameter: Vector
  readonly iterations: number
  readonly residual: number
  readonly correction: number
  readonly tolerance: number
  readonly rankTolerance: number
}

export interface LocalSolution {
  readonly base: Vector
  readonly value: Vector
  readonly lift: NumericalMap
  correct(parameter: Coordinates): RootCorrection
  series(direction: Coordinates, order: number): Jet
}
// Each transport preserves the capabilities of its starting branch.
export interface Branch extends LocalSolution {
  transport(vertices: readonly Coordinates[], options?: TrackingOptions): Transport<this>
}
interface Trace {
  readonly end: LiftSample
  readonly samples: readonly LiftSample[]
  readonly lifted: NumericalMap
  at(t: number): LiftSample
}
export type Transport<B extends Branch = Branch> = Trace &
  (
    | { readonly complete: true; readonly arrival: B }
    | { readonly complete: false; readonly arrival: undefined }
  )

export function implicitFamily(rootSpace: Space, parameterSpace: Space, equations: Formula) {
  return family(rootSpace, parameterSpace, equations, local => local)
}

// Build the projection of the solution graph. Input coordinates are
// [unknowns, parameters]. The square tracker holds residuals fixed at zero.
export function family<T extends LocalSolution>(
  rootSpace: Space,
  parameterSpace: Space,
  equations: Formula,
  extend: (local: LocalSolution) => T,
) {
  const m = rootSpace.size,
    d = parameterSpace.size
  if (equations.source.size !== m + d || equations.target.size !== m)
    throw new RangeError('Expected one residual per unknown and parameters last')
  const drivers = formula(equations.source, parameterSpace, (...q) => q.slice(m))
  const root = formula(equations.source, rootSpace, (...q) => q.slice(0, m))
  const projection = stack(equations, drivers)
  const surface = levelSet(equations)
  function branch(z: Coordinates, w: Coordinates, options: BranchOptions = {}): T & Branch {
    const value = check(Float64Array.from(z), m),
      base = check(Float64Array.from(w), d)
    const seed = new Float64Array(m + d)
    seed.set(value)
    seed.set(base, m)
    const { domain, accepts } = options
    const local = surface.chart(seed, {
      drivers,
      ...(domain && { domain }),
      ...(accepts && { accepts: (point: Vector, u: Vector) => accepts(point.slice(0, m), u) }),
    })
    if (local.correct(base).iterations !== 0) throw new RangeError('Unresolved branch center')
    function correct(parameter: Coordinates): RootCorrection {
      const requested = Float64Array.from(parameter)
      const { differential: full, ...report } = local.correct(requested)
      // Project [root, parameter] onto the root, padding the dual seed by zero.
      const work = new Float64Array(m + d)
      const differential = checkedDifferential(
        {
          value: full.value.slice(0, m),
          push(seed, out) {
            full.push(seed, work)
            out.set(work.subarray(0, m))
          },
          pull(seed, out) {
            work.set(seed)
            work.fill(0, m)
            full.pull(work, out)
          },
        },
        d,
        m,
      )
      return { ...differential, requested, parameter: full.value.slice(m), ...report }
    }
    const series = (direction: Coordinates, k: number) =>
      local.series(Float64Array.from(direction), k).observe(root)
    function transport(
      vertices: readonly Coordinates[],
      options: TrackingOptions = {},
    ): Transport<T & Branch> {
      const path = vertices.map(p => {
        const target = new Float64Array(m + d)
        target.set(check(Float64Array.from(p), d), m)
        return target
      })
      if (!path[0] || base.some((x, i) => path[0]![m + i] !== x))
        throw new RangeError('Path must start at the branch parameter')
      const lift = liftPath(projection, seed, path, options)
      const unpack = (s: LiftSample) => ({
        t: s.t,
        input: s.input.slice(m),
        point: s.point.slice(0, m),
        error: s.error,
      })
      const end = unpack(lift.end)
      const trace = {
        end,
        samples: lift.samples.map(unpack),
        at: (t: number) => unpack(lift.at(t)),
        lifted: compose(root, lift.lifted),
      }
      return lift.complete
        ? { ...trace, complete: true, arrival: branch(end.point, end.input) }
        : { ...trace, complete: false, arrival: undefined }
    }
    const solution = extend({
      get value() {
        return value.slice()
      },
      get base() {
        return base.slice()
      },
      lift: compose(root, local.lift),
      correct,
      series,
    })
    return Object.freeze(Object.assign(solution, { transport }))
  }
  return { rootSpace, parameterSpace, equations, branch }
}
