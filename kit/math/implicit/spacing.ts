import type { Vector } from '../continuation/rows.ts'
import { distance, type Equations } from './equations.ts'
import { singularNear } from './singular.ts'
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
  /** ∇F as equations of its own, for a single F. */
  readonly gradient: Equations | undefined
}

export function checkSpacing({
  spacing,
  turn = 0.5,
  finest = spacing / 10,
}: Spacing): Required<Spacing> {
  if (!(spacing > 0 && Number.isFinite(spacing)))
    throw new RangeError('Expected a positive spacing')
  if (!(turn > 0 && turn <= 0.8))
    throw new RangeError('Expected a turning angle of at most 0.8 radians')
  if (!(finest > 0 && finest <= spacing)) throw new RangeError('Expected 0 < finest ≤ spacing')
  return { spacing, turn, finest }
}

/** The spacing wanted at a surface point, or undefined when it would have to be
 * smaller than `finest`. A shallow cone bends too little to give away its apex,
 * so the distance to a double point is a second limit. */
export function spacingAt(
  local: Local,
  p: Vector,
  frame: Frame,
  { spacing, turn, finest }: Required<Spacing>,
) {
  const curved = Math.min(spacing, turn / local.curvature(p, frame).largest)
  if (!(curved >= finest)) return undefined
  const apex = local.gradient && singularNear(p, curved, curved, local.F, local.gradient)
  const wanted = apex ? Math.min(curved, distance(p, apex)) : curved
  return wanted >= finest ? wanted : undefined
}
