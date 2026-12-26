import { Dop853 } from '../integrate/dop853.ts'
import type { Detection } from '../integrate/events.ts'
import { integrate, record, type Recording, type Solution } from '../integrate/integrate.ts'
import type { Trajectory } from '../integrate/trajectory.ts'
import type { StepStats } from '../integrate/types.ts'
import { Matrix } from '../linear/matrix.ts'
import { finite } from '../linear/vector.ts'
import type { MathMap } from './maps.ts'
import { moveCrossing, section, type Section, type SectionOptions } from './section.ts'
import { blocks, launcher, vectorField, type Vector } from './variation.ts'

export interface FlowOptions {
  /** Initial time, fixed throughout differentiation. Default 0. */
  from?: number
  /** Field input is [t, ...state] instead of state. */
  timeDependent?: boolean
  /** Map from shooting coordinates to initial state. Default identity. */
  initial?: MathMap
  /** Scalar tolerances apply to both state and variations. Default 1e-11. */
  rtol?: number
  atol?: number
  hmax?: number
  maxSteps?: number
}

interface Shot {
  t: number
  value: Float64Array
  /** Total number of state and variation coordinates advanced together. */
  integratedDimension: number
  /** Total derivative of the section function in increasing time. */
  slope: number | undefined
  /** A derivative follows this local zero. No claim of stable ordinal selection. */
  crossing?: Detection & { readonly derivative: 'local' }
  /** Physical state on the same accepted steps, when requested and duration is nonzero. */
  trajectory?: Trajectory
  stats: StepStats
}

export interface FlowShot extends Shot {
  jacobian: Matrix
  timeGradient: Float64Array
}

export interface DirectionalShot extends Shot {
  /** Variation at the nominal final time, before moving the endpoint. */
  fixedVariation: Float64Array
  /** Change of the selected time along the supplied direction. */
  timeVariation: number
  /** Variation of the returned value, including the change of time. */
  endpointVariation: Float64Array
  /** Fixed-time variation, including at t. Shares storage with trajectory. */
  variationTrajectory?: Trajectory
}

interface ShotOptions {
  record?: boolean
}

/** Endpoints of solutions of an ODE, and how they vary with the initial state. The
 * variational equation is integrated together with the physical state. The choice
 * of steps is not differentiated. Constant parameters can be state coordinates
 * with zero velocity. */
export function flow(field: MathMap, options: FlowOptions = {}) {
  const {
    from = 0,
    timeDependent = false,
    initial,
    rtol = 1e-11,
    atol = 1e-11,
    hmax = Infinity,
    maxSteps = 100000,
  } = options
  const state = field.target
  const n = state.size
  if (timeDependent ? field.source.size !== n + 1 : field.source !== state)
    throw new TypeError('Expected a state field or a time-dependent field on [time, ...state]')
  if (initial && initial.target !== state) throw new TypeError('Initial state space differs')

  const source = initial?.source ?? state
  const k = source.size
  const start = launcher(state, initial)
  const equations = vectorField(field, timeDependent)

  function solver(variations: number) {
    return new Dop853(equations.withVariations(variations), { rtol, atol, hmax })
  }

  /** The map from shooting coordinates to the state at a time, or at a section. */
  function endpoint(to: number, stop?: Section) {
    const settings = { from, to, maxSteps, events: stop ? [stop.event] : [] }

    function arrived<T extends Solution>(result: T) {
      if (result.kind !== 'complete') throw new RangeError('Flow failed: ' + result.reason)
      if (stop && !result.endedBy) throw new RangeError('Section crossing not found')
      result.y.forEach(finite)
      return result
    }

    /** Integrate the state and its variation along each direction at once. Every
     * part of a shot comes from this one solution. A second one could take other
     * steps and even stop at another crossing. */
    function follow(x: ArrayLike<number>, directions: Vector[], retain = false) {
      const solve = retain ? record : integrate
      const result: Recording = arrived(
        solve(solver(directions.length), start(x, directions), settings),
      )
      const { t, y, stats } = result
      const crossing = stop?.transverse(t, y)
      const shot: Shot = {
        t,
        value: y.slice(0, n),
        integratedDimension: y.length,
        slope: crossing?.slope,
        stats,
      }
      if (stop) {
        const { bracket, direction, occurrence, startValue } = result.events[0]!
        shot.crossing = { bracket, direction, occurrence, startValue, derivative: 'local' }
      }
      const paths = result.trajectory && blocks(result.trajectory, n)
      if (paths) shot.trajectory = paths(0)

      /** The variation of the endpoint. Returns the variation of the time. */
      function move(w: Vector, out: Vector) {
        if (crossing) return moveCrossing(crossing, w, out)
        out.set(w)
        return 0
      }
      return { shot, y, move, paths }
    }

    function shoot(x: ArrayLike<number>, options: ShotOptions = {}): FlowShot {
      const { shot, y, move } = follow(x, basis(k), options.record)
      const jacobian = new Matrix(n, k)
      const timeGradient = new Float64Array(k)
      const column = new Float64Array(n)
      for (let j = 0; j < k; j++) {
        timeGradient[j] = move(y.subarray(n * (j + 1), n * (j + 2)), column)
        for (let i = 0; i < n; i++) jacobian.set(i, j, column[i]!)
      }
      return { ...shot, jacobian, timeGradient }
    }

    function shootDirection(
      x: ArrayLike<number>,
      seed: ArrayLike<number>,
      options: ShotOptions = {},
    ): DirectionalShot {
      if (seed.length !== k) throw new RangeError('Wrong shooting direction dimension')
      const direction = Float64Array.from(seed)
      direction.forEach(finite)
      const { shot, y, move, paths } = follow(x, [direction], options.record)
      const fixedVariation = y.slice(n)
      const endpointVariation = new Float64Array(n)
      const timeVariation = move(fixedVariation, endpointVariation)
      return {
        ...shot,
        fixedVariation,
        timeVariation,
        endpointVariation,
        ...(paths && { variationTrajectory: paths(1) }),
      }
    }

    return {
      source,
      target: state,
      shoot,
      shootDirection,
      run(x: Float64Array, out: Float64Array) {
        if (out.length !== n) throw new RangeError('Wrong flow output dimension')
        out.set(arrived(integrate(solver(0), start(x), settings)).y)
      },
      record(x: ArrayLike<number>) {
        return arrived(record(solver(0), start(x), settings))
      },
      linearize(x: Float64Array) {
        const { value, jacobian } = shoot(x)
        const transpose = jacobian.transpose()
        return {
          value,
          push: (v: Float64Array, out: Float64Array) => jacobian.mulInto(out, v),
          pull: (w: Float64Array, out: Float64Array) => transpose.mulInto(out, w),
        }
      },
    }
  }

  return {
    atTime: (to: number) => endpoint(to),
    atEvent: (g: MathMap, options: SectionOptions) =>
      endpoint(options.to, section(g, equations, options)),
  }
}

function basis(k: number) {
  return Array.from({ length: k }, (_, j) => {
    const e = new Float64Array(k)
    e[j] = 1
    return e
  })
}
