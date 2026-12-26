import { Dop853 } from '../integrate/dop853.ts'
import type { Detection, OdeEvent } from '../integrate/events.ts'
import { record, integrate, type Recording, type Solution } from '../integrate/integrate.ts'
import type { Trajectory } from '../integrate/trajectory.ts'
import type { StepStats } from '../integrate/types.ts'
import { Matrix } from '../linear/matrix.ts'
import { finite } from '../linear/vector.ts'
import { numerical, type MathMap } from './maps.ts'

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

export interface SectionOptions {
  /** End of the search interval. May precede the initial time. */
  to: number
  /** Sign of crossing along travel. */
  direction?: 1 | -1
  /** One-based, after direction filtering. Excludes the starting zero. */
  occurrence?: number
  /** Equal search intervals per accepted step, using dense output. Default 1. */
  subdivisions?: number
  /** Reject derivatives when |dg/dt| is at or below this threshold. */
  minSlope?: number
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

function block(
  path: Trajectory,
  work: Float64Array,
  offset: number,
  dimension: number,
): Trajectory {
  function evaluateInto(out: Float64Array, t: number) {
    if (out.length !== dimension) throw new RangeError('Wrong trajectory output dimension')
    path.evaluateInto(work, t)
    out.set(work.subarray(offset, offset + dimension))
  }
  return Object.freeze({
    ...path,
    dimension,
    byteLength: path.byteLength + work.byteLength,
    evaluateInto,
    evaluate(t: number) {
      const out = new Float64Array(dimension)
      evaluateInto(out, t)
      return out
    },
  })
}

function differentiable(f: MathMap) {
  const map = 'nodes' in f ? numerical(f) : f
  if (!map.linearize) throw new TypeError('Flow requires a differentiable map')
  return { run: map.run.bind(map), linearize: map.linearize.bind(map) }
}

/** A continuous first variation, integrated together with the physical state.
 * Constant parameters can be state coordinates with zero velocity. */
export function flow(field: MathMap, options: FlowOptions = {}) {
  const {
    from = 0,
    timeDependent = false,
    rtol = 1e-11,
    atol = 1e-11,
    hmax = Infinity,
    maxSteps = 100000,
  } = options
  const state = field.target,
    n = state.size
  if (timeDependent ? field.source.size !== n + 1 : field.source !== state) {
    throw new TypeError('Expected a state field or a time-dependent field on [time, ...state]')
  }
  if (options.initial && options.initial.target !== state)
    throw new TypeError('Initial state space differs')
  const initial = options.initial && differentiable(options.initial)
  const source = options.initial?.source ?? state,
    k = source.size
  const f = differentiable(field)
  const offset = timeDependent ? 1 : 0

  // The first n entries are the state. Each subsequent block of n entries
  // carries either a basis variation or the single requested direction.
  function start(x: ArrayLike<number>, variations: boolean | Float64Array) {
    if (x.length !== k) throw new RangeError('Wrong shooting dimension')
    const point = Float64Array.from(x)
    for (const v of point) finite(v)
    const columns = variations === true ? k : variations === false ? 0 : 1
    const y = new Float64Array(n * (columns + 1))
    if (!initial) {
      y.set(point)
      if (variations === true) {
        for (let j = 0; j < k; j++) y[n * (j + 1) + j] = 1
      } else if (variations) y.set(variations, n)
    } else if (!variations) initial.run(point, y)
    else {
      const L = initial.linearize(point)
      y.set(L.value)
      if (variations !== true) {
        L.push(variations, y.subarray(n))
        return y
      }
      const seed = new Float64Array(k)
      for (let j = 0; j < k; j++) {
        seed[j] = 1
        L.push(seed, y.subarray(n * (j + 1), n * (j + 2)))
        seed[j] = 0
      }
    }
    return y
  }

  function stepper(dimension: number) {
    const timed = new Float64Array(n + 1),
      seed = new Float64Array(n + offset)
    return new Dop853(
      {
        dimension,
        rhs(t, y, out) {
          const z = y.subarray(0, n)
          if (timeDependent) {
            timed[0] = t
            timed.set(z, 1)
          }
          const input = timeDependent ? timed : z
          if (dimension === n) return f.run(input, out)
          const L = f.linearize(input)
          out.set(L.value)
          // At fixed integration time the time component of each seed is zero.
          for (let i = n; i < dimension; i += n) {
            seed.set(y.subarray(i, i + n), offset)
            L.push(seed, out.subarray(i, i + n))
          }
        },
      },
      { rtol, atol, hmax },
    )
  }

  function section(g: MathMap, options: SectionOptions) {
    const { direction, occurrence = 1, minSlope = 0, subdivisions = 1 } = options
    const timed = timeDependent && g.source === field.source
    if (g.target.size !== 1 || (!timed && g.source !== state)) {
      throw new TypeError('Expected a scalar section on the state or field input space')
    }
    if (
      !(Number.isFinite(minSlope) && minSlope >= 0) ||
      (direction !== undefined && direction !== 1 && direction !== -1)
    ) {
      throw new RangeError('Invalid section options')
    }
    const G = differentiable(g)
    const scalar = new Float64Array(1)
    function input(t: number, y: Float64Array) {
      const x = y.subarray(0, n)
      return timed ? Float64Array.of(t, ...x) : x
    }
    function normal(t: number, y: Float64Array) {
      const z = y.subarray(0, n),
        velocity = new Float64Array(n)
      f.run(timeDependent ? Float64Array.of(t, ...z) : z, velocity)
      const gradient = new Float64Array(g.source.size)
      G.linearize(input(t, y)).pull(Float64Array.of(1), gradient)
      const spatial = gradient.subarray(timed ? 1 : 0)
      let slope = timed ? gradient[0]! : 0
      for (let i = 0; i < n; i++) slope += spatial[i]! * velocity[i]!
      return { slope: finite(slope), spatial, velocity }
    }
    const event: OdeEvent = {
      name: 'section',
      terminal: true,
      occurrence,
      subdivisions,
      ...(direction === undefined ? {} : { direction }),
      g(t, y) {
        G.run(input(t, y), scalar)
        return scalar[0]!
      },
      slope: (t, y) => normal(t, y).slope,
    }
    return { event, normal, minSlope }
  }

  function endpoint(to: number, stop?: ReturnType<typeof section>) {
    const settings = { from, to, maxSteps, events: stop ? [stop.event] : [] }
    function checked<T extends Solution>(result: T) {
      if (result.status === 'ok' && stop) throw new RangeError('Section crossing not found')
      if (result.status !== (stop ? 'event' : 'ok'))
        throw new RangeError('Flow failed: ' + result.status)
      for (const v of result.y) finite(v)
      return result
    }

    function integrateShot(x: ArrayLike<number>, request: true | Float64Array, retain: boolean) {
      const initial = start(x, request)
      const follow = retain ? record : integrate
      const result: Recording = checked(follow(stepper(initial.length), initial, settings))
      const { t, y, stats, trajectory } = result
      const normal = stop?.normal(t, y)
      if (stop && normal && Math.abs(normal.slope) <= stop.minSlope) {
        throw new RangeError('Section crossing insufficiently transverse')
      }
      const shot: Shot = {
        t,
        value: y.slice(0, n),
        integratedDimension: y.length,
        slope: normal?.slope,
        stats,
      }
      if (stop) {
        const { bracket, direction, occurrence, startValue } = result.events[0]!
        shot.crossing = { bracket, direction, occurrence, startValue, derivative: 'local' }
      }
      let variationTrajectory: Trajectory | undefined
      if (trajectory) {
        const work = new Float64Array(trajectory.dimension)
        shot.trajectory = block(trajectory, work, 0, n)
        if (request !== true) variationTrajectory = block(trajectory, work, n, n)
      }
      // Differentiate the selected local zero g(T(x), y(T(x),x)) = 0.
      // The dense polynomial always stores variations at fixed time.
      function move(v: Float64Array, out: Float64Array) {
        if (!normal) {
          out.set(v)
          return 0
        }
        let dg = 0
        for (let i = 0; i < n; i++) dg += normal.spatial[i]! * v[i]!
        const dt = finite(-dg / normal.slope)
        for (let i = 0; i < n; i++) out[i] = finite(v[i]! + normal.velocity[i]! * dt)
        return dt
      }
      return { shot, y, move, variationTrajectory }
    }

    function shoot(x: ArrayLike<number>, options: { record?: boolean } = {}): FlowShot {
      const { shot, y, move } = integrateShot(x, true, options.record ?? false)
      const jacobian = new Matrix(n, k),
        timeGradient = new Float64Array(k)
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
      options: { record?: boolean } = {},
    ): DirectionalShot {
      if (seed.length !== k) throw new RangeError('Wrong shooting direction dimension')
      const direction = Float64Array.from(seed)
      for (const v of direction) finite(v)
      const { shot, y, move, variationTrajectory } = integrateShot(
        x,
        direction,
        options.record ?? false,
      )
      const fixedVariation = y.slice(n),
        endpointVariation = new Float64Array(n)
      const timeVariation = move(fixedVariation, endpointVariation)
      const answer: DirectionalShot = { ...shot, fixedVariation, timeVariation, endpointVariation }
      if (variationTrajectory) answer.variationTrajectory = variationTrajectory
      return answer
    }

    const map = {
      source,
      target: state,
      shoot,
      shootDirection,
      run(x: Float64Array, out: Float64Array) {
        if (out.length !== n) throw new RangeError('Wrong flow output dimension')
        out.set(checked(integrate(stepper(n), start(x, false), settings)).y)
      },
      record(x: ArrayLike<number>) {
        return checked(record(stepper(n), start(x, false), settings))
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
    return map
  }

  return {
    atTime: (to: number) => endpoint(to),
    atEvent: (g: MathMap, options: SectionOptions) => endpoint(options.to, section(g, options)),
  }
}
