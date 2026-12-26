import {
  compose,
  formula,
  stack,
  type Formula,
  type Local,
  type Space,
} from '../functions/index.ts'
import { checkedDifferential } from '../functions/maps.ts'
import type { Branch, BranchOptions, Coordinates, LocalSolution, Transport } from './branch.ts'
import { levelSet } from './implicit.ts'
import { check, type Vector } from './rows.ts'
import type { LiftSample } from './track.ts'
import { liftPath, type TrackingOptions } from './transport.ts'

/** The roots z of F(z, w) = 0, as they depend on a parameter w. The formula takes
 * the coordinates of z first and then those of w. */
export function implicitFamily(rootSpace: Space, parameterSpace: Space, equations: Formula) {
  return family(rootSpace, parameterSpace, equations, local => local)
}

/**
 * An implicit family where `extend` can give each branch more to do, such as the
 * jets of a complex root. Transport makes its new branches here too, so they can
 * do the same.
 *
 * A root with its parameter is a point (z, w) of the graph F(z, w) = 0. A branch
 * is a chart of the graph that uses w as coordinates. To transport it, lift a path
 * through (z, w) ↦ (F(z, w), w), keeping the first part zero.
 */
export function family<T extends LocalSolution>(
  rootSpace: Space,
  parameterSpace: Space,
  equations: Formula,
  extend: (local: LocalSolution) => T,
) {
  const m = rootSpace.size
  const d = parameterSpace.size
  if (equations.source.size !== m + d || equations.target.size !== m)
    throw new RangeError('Expected one residual per unknown and parameters last')
  const root = formula(equations.source, rootSpace, (...q) => q.slice(0, m))
  const parameter = formula(equations.source, parameterSpace, (...q) => q.slice(m))
  const graph = levelSet(equations)
  const residualAndParameter = stack(equations, parameter)

  function branch(z: Coordinates, w: Coordinates, options: BranchOptions = {}): T & Branch {
    const value = check(Float64Array.from(z), m)
    const base = check(Float64Array.from(w), d)
    const center = join(value, base)
    const { domain, accepts } = options
    const chart = graph.chart(center, {
      drivers: parameter,
      ...(domain && { domain }),
      ...(accepts && { accepts: (q: Vector, w: Vector) => accepts(q.slice(0, m), w) }),
    })
    if (chart.correct(base).iterations !== 0) throw new RangeError('Unresolved branch center')

    const solution = extend({
      get value() {
        return value.slice()
      },
      get base() {
        return base.slice()
      },
      lift: compose(root, chart.lift),
      correct(parameter) {
        const requested = Float64Array.from(parameter)
        const { differential, ...report } = chart.correct(requested)
        return {
          ...checkedDifferential(rootDifferential(differential, m, d), d, m),
          requested,
          parameter: differential.value.slice(m),
          ...report,
        }
      },
      series: (direction, order) => chart.series(Float64Array.from(direction), order).observe(root),
    })
    return Object.freeze(
      Object.assign(solution, {
        transport: (vertices: readonly Coordinates[], options?: TrackingOptions) =>
          transport(center, vertices, options),
      }),
    )
  }

  function transport(
    start: Vector,
    vertices: readonly Coordinates[],
    options?: TrackingOptions,
  ): Transport<T & Branch> {
    const zero = new Float64Array(m)
    const targets = vertices.map(w => join(zero, check(Float64Array.from(w), d)))
    const first = targets[0]
    if (!first || start.some((x, i) => i >= m && x !== first[i]))
      throw new RangeError('Path must start at the branch parameter')
    const lift = liftPath(residualAndParameter, start, targets, options)
    const rootSample = ({ t, input, point, error }: LiftSample): LiftSample => ({
      t,
      input: input.slice(m),
      point: point.slice(0, m),
      error,
    })
    const end = rootSample(lift.end)
    const trace = {
      end,
      samples: lift.samples.map(rootSample),
      at: (t: number) => rootSample(lift.at(t)),
      lifted: compose(root, lift.lifted),
    }
    return lift.complete
      ? { ...trace, complete: true, arrival: branch(end.point, end.input) }
      : { ...trace, complete: false, arrival: undefined }
  }

  return { rootSpace, parameterSpace, equations, branch }
}

function join(z: Vector, w: Vector) {
  const q = new Float64Array(z.length + w.length)
  q.set(z)
  q.set(w, z.length)
  return q
}

/** The derivative of w ↦ z, from the derivative of w ↦ (z, w). */
function rootDifferential(graph: Local, m: number, d: number): Local {
  return {
    value: graph.value.slice(0, m),
    push(seed, out) {
      const both = new Float64Array(m + d)
      graph.push(seed, both)
      out.set(both.subarray(0, m))
    },
    pull(seed, out) {
      graph.pull(join(seed, new Float64Array(d)), out)
    },
  }
}
