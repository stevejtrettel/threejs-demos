import type { Trajectory } from '../integrate/trajectory.ts'
import type { OdeSystem } from '../integrate/types.ts'
import { finite } from '../linear/vector.ts'
import type { Space } from './formula.ts'
import { numerical, type MathMap } from './maps.ts'

export type Vector = Float64Array
export type VectorField = ReturnType<typeof vectorField>

/** A map with its derivative. A formula supplies its own. */
export function differentiable(f: MathMap) {
  const map = 'nodes' in f ? numerical(f) : f
  if (!map.linearize) throw new TypeError('Flow requires a differentiable map')
  return { run: map.run.bind(map), linearize: map.linearize.bind(map) }
}

/** The field y′ = f(y) or y′ = f(t, y), together with its variational equation. */
export function vectorField(field: MathMap, timeDependent: boolean) {
  const { source, target: state } = field
  const n = state.size
  const f = differentiable(field)

  function velocity(t: number, y: Vector) {
    const out = new Float64Array(n)
    f.run(timeDependent ? Float64Array.of(t, ...y) : y, out)
    return out
  }

  /** The system for [y, w₁, w₂, ...], where each variation obeys w′ = Df(y) w.
   * The buffers belong to one solver. */
  function withVariations(count: number): OdeSystem {
    const dimension = n * (1 + count)
    const first = timeDependent ? 1 : 0
    const timed = new Float64Array(1 + n)
    // The clock does not vary, so the time component stays zero.
    const tangent = new Float64Array(first + n)
    return {
      dimension,
      rhs(t, y, out) {
        const state = y.subarray(0, n)
        if (timeDependent) {
          timed[0] = t
          timed.set(state, 1)
        }
        const input = timeDependent ? timed : state
        if (count === 0) return f.run(input, out)
        const L = f.linearize(input)
        out.set(L.value)
        for (let i = n; i < dimension; i += n) {
          tangent.set(y.subarray(i, i + n), first)
          L.push(tangent, out.subarray(i, i + n))
        }
      },
    }
  }

  return { source, state, timeDependent, velocity, withVariations }
}

/** Starts a solution of the equations above from shooting coordinates x: the
 * state, then its variation along each direction in those coordinates. */
export function launcher(state: Space, initial?: MathMap) {
  const source = initial?.source ?? state
  const map = initial && differentiable(initial)
  const n = state.size

  return (x: ArrayLike<number>, directions: readonly Vector[] = []) => {
    if (x.length !== source.size) throw new RangeError('Wrong shooting dimension')
    const point = Float64Array.from(x)
    point.forEach(finite)
    const y = new Float64Array(n * (1 + directions.length))
    if (!map) {
      y.set(point)
      directions.forEach((v, j) => y.set(v, n * (j + 1)))
    } else if (directions.length === 0) {
      map.run(point, y)
    } else {
      const L = map.linearize(point)
      y.set(L.value)
      directions.forEach((v, j) => L.push(v, y.subarray(n * (j + 1), n * (j + 2))))
    }
    return y
  }
}

/** Views of a trajectory of [y, w₁, w₂, ...] as trajectories in n dimensions.
 * They share the recording and one scratch array, so count their bytes once. */
export function blocks(path: Trajectory, n: number) {
  const whole = new Float64Array(path.dimension)
  return (index: number): Trajectory => {
    function evaluateInto(out: Vector, t: number) {
      if (out.length !== n) throw new RangeError('Wrong trajectory output dimension')
      path.evaluateInto(whole, t)
      out.set(whole.subarray(n * index, n * (index + 1)))
    }
    return Object.freeze({
      ...path,
      dimension: n,
      byteLength: path.byteLength + whole.byteLength,
      evaluateInto,
      evaluate(t: number) {
        const out = new Float64Array(n)
        evaluateInto(out, t)
        return out
      },
    })
  }
}
