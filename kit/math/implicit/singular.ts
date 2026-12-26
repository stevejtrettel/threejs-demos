import { dot, type Vector } from '../continuation/rows.ts'
import { correct, distance, shortestStep, whereDefined, type Equations } from './equations.ts'

/** The point near p where F and its gradient both vanish, if there is one within
 * `reach`. Found by solving ∇F = 0, so it must be an isolated nondegenerate
 * double point. `scale` is the size of the surrounding features. */
export function singularNear(
  p: Vector,
  scale: number,
  reach: number,
  F: Equations,
  gradient: Equations,
) {
  const step = whereDefined(() => shortestStep(gradient(p)))
  // Newton's method is trusted only where its first step stays nearby.
  if (!step || Math.sqrt(dot(step, step)) > 2 * reach) return undefined
  const point = correct(p, scale, gradient)
  if (!point || distance(point, p) > reach) return undefined
  // At a nondegenerate critical point, F = ½ D²F(d,d) at distance |d|. The value
  // must be far below what one `scale` would produce.
  const bend = Math.max(...gradient(point).map(row => Math.sqrt(dot(row.gradient, row.gradient))))
  return Math.abs(F(point)[0]!.value) <= 1e-8 * bend * scale ** 2 ? point : undefined
}
