import type { OdeEvent } from '../integrate/events.ts'
import { finite } from '../linear/vector.ts'
import type { MathMap } from './maps.ts'
import { differentiable, type Vector, type VectorField } from './variation.ts'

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

/** The first derivatives of g and of the solution where they meet. */
interface LocalCrossing {
  /** Total derivative dg/dt in increasing time. */
  slope: number
  /** ∇g, over the state coordinates only. */
  gradient: Vector
  velocity: Vector
}

export type Section = ReturnType<typeof section>

/** Where a solution of the field crosses g = 0, and how fast. */
export function section(g: MathMap, field: VectorField, options: SectionOptions) {
  const { direction, occurrence = 1, minSlope = 0, subdivisions = 1 } = options
  const n = field.state.size
  const timeDependent = field.timeDependent && g.source === field.source
  if (g.target.size !== 1 || (!timeDependent && g.source !== field.state))
    throw new TypeError('Expected a scalar section on the state or field input space')
  if (
    !(Number.isFinite(minSlope) && minSlope >= 0) ||
    (direction !== undefined && direction !== 1 && direction !== -1)
  )
    throw new RangeError('Invalid section options')

  const { run, linearize } = differentiable(g)
  const value = new Float64Array(1)

  // The solver also carries variations after the first n coordinates.
  function input(t: number, y: Vector) {
    const state = y.subarray(0, n)
    return timeDependent ? Float64Array.of(t, ...state) : state
  }

  /** dg/dt = ∂g/∂t + ∇g · y′ */
  function differentiate(t: number, y: Vector): LocalCrossing {
    const velocity = field.velocity(t, y.subarray(0, n))
    const covector = new Float64Array(g.source.size)
    linearize(input(t, y)).pull(Float64Array.of(1), covector)
    const gradient = timeDependent ? covector.subarray(1) : covector
    let slope = timeDependent ? covector[0]! : 0
    for (let i = 0; i < n; i++) slope += gradient[i]! * velocity[i]!
    return { slope: finite(slope), gradient, velocity }
  }

  const event: OdeEvent = {
    name: 'section',
    terminal: true,
    occurrence,
    subdivisions,
    ...(direction && { direction }),
    g(t, y) {
      run(input(t, y), value)
      return value[0]!
    },
    slope: (t, y) => differentiate(t, y).slope,
  }

  /** Refuse a tangency. There the crossing time has no derivative. */
  function transverse(t: number, y: Vector) {
    const crossing = differentiate(t, y)
    if (Math.abs(crossing.slope) <= minSlope)
      throw new RangeError('Section crossing insufficiently transverse')
    return crossing
  }

  return { event, transverse }
}

/** Let the crossing time T vary with the solution. If the solution varies by w
 * at a fixed time, then g(T, y(T)) = 0 gives dT = −∇g · w / (dg/dt), and the
 * crossing point varies by w + y′ dT. Writes that into out and returns dT. */
export function moveCrossing(crossing: LocalCrossing, w: Vector, out: Vector) {
  const { slope, gradient, velocity } = crossing
  let dg = 0
  for (let i = 0; i < w.length; i++) dg += gradient[i]! * w[i]!
  const dT = finite(-dg / slope)
  for (let i = 0; i < w.length; i++) out[i] = finite(w[i]! + velocity[i]! * dT)
  return dT
}
