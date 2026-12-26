import type { Triple } from '../domain.ts'
import { checkUnit, pointAt, type Ray } from './ray.ts'

export interface MarchOptions {
  /** Give up after this distance. */
  reach: number
  /** Stop when the surface is this close. Default reach / 10⁶. */
  tolerance?: number
  maxSteps?: number
}

export interface March {
  /** Each point visited, with its distance to the scene. The ball of that radius
   * is empty. */
  readonly steps: readonly { readonly point: Triple; readonly radius: number }[]
  /** How far along the ray the march got. */
  readonly distance: number
  /** A ray that skims a surface can use up its steps before it lands. */
  readonly end: 'met' | 'left' | 'tooManySteps'
}

/**
 * Advance along a ray by the distance to the scene, again and again. Such a step
 * can never pass through anything. J. C. Hart, Sphere tracing (1996).
 *
 * distance(p) must be at most the true distance from p to the scene. The least
 * of several distances is again a distance. For paths use trace, whose balls and
 * walls are exact.
 */
export function march(distance: (p: Triple) => number, ray: Ray, options: MarchOptions): March {
  const { reach, tolerance = reach / 1e6, maxSteps = 1000 } = options
  if (!(reach > 0 && Number.isFinite(reach) && tolerance > 0))
    throw new RangeError('Expected a finite reach and a positive tolerance')
  checkUnit(ray.direction)
  const steps: { point: Triple; radius: number }[] = []
  let travelled = 0
  while (steps.length < maxSteps) {
    const point = pointAt(ray, travelled)
    const radius = distance(point)
    if (!(radius >= -tolerance))
      throw new RangeError(`Distance ${radius} at (${point}). The march must stay outside`)
    steps.push({ point, radius: Math.max(0, radius) })
    if (radius <= tolerance) return { steps, distance: travelled, end: 'met' }
    if (travelled + radius > reach) return { steps, distance: reach, end: 'left' }
    travelled += radius
  }
  return { steps, distance: travelled, end: 'tooManySteps' }
}
