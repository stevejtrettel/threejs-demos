import type { Vector } from '../continuation/rows.ts'
import type { Equations } from './equations.ts'
import type { Curvature, Frame } from './tangent.ts'

/** How far apart to place charts. */
export interface Spacing {
  /** Largest distance between neighbouring charts. */
  readonly spacing: number
  /** Angle in radians the normal may turn between neighbours. Charts move
   * closer together where the surface bends. At most 0.8, default 0.5. */
  readonly turn?: number
  /** Smallest distance between neighbours. Where the turning angle asks for
   * less, growth stops and reports it. Default spacing / 10. */
  readonly finest?: number
}

/** Everything growth needs to know about F = 0 near one point. */
export interface Local {
  readonly F: Equations
  /** Keep the part of the surface where this one function is negative. */
  readonly region: Equations | undefined
  frame(p: Vector): Frame | undefined
  curvature(p: Vector, frame: Frame): Curvature
}

export function checkSpacing({ spacing, turn = 0.5, finest = spacing / 10 }: Spacing): Required<Spacing> {
  if (!(spacing > 0 && Number.isFinite(spacing))) throw new RangeError('Expected a positive spacing')
  if (!(turn > 0 && turn <= 0.8)) throw new RangeError('Expected a turning angle of at most 0.8 radians')
  if (!(finest > 0 && finest <= spacing)) throw new RangeError('Expected 0 < finest ≤ spacing')
  return { spacing, turn, finest }
}

/** The spacing wanted at a point with this curvature, or undefined when it
 * would have to be smaller than `finest`. */
export function spacingFor(curvature: number, { spacing, turn, finest }: Required<Spacing>) {
  const wanted = Math.min(spacing, turn / curvature)
  return wanted >= finest ? wanted : undefined
}
