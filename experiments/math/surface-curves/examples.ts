import { chart, interval, lift } from 'kit/math'
import { chartPath, coordinates, immersion, induced, metric, patch, surface } from './designs.ts'
import type { Immersion, Rule } from './geometry.ts'

// Work on an unwrapped strip. The two endpoints are distinct parameters
// whose images agree. Neither the pole nor a chart transition is involved.
export const tau = 2*Math.PI
export const I = interval(0, tau)
export const bounds = [[-1, tau + 1], [-1, 1]] as const
export const sphere: Immersion = (u, v) => [v.cos().mul(u.cos()), v.cos().mul(u.sin()), v.sin()]
export const cylinder: Immersion = (u, v) => [u.cos(), u.sin(), v]
export const latitude: Rule = t => [t, Math.asin(1/4)]

// A. Unbound coordinates.
export function unbound() {
  const X = patch(bounds, sphere)
  const c = coordinates(I, latitude)
  const g = induced(X)
  const trace = lift(X, c)
  const k = g.geodesicCurvature(c, 0)
  const { length, turn } = g.transport(c)
  const ray = g.geodesic(c.point(tau), turn, 0.5)

  const Y = patch(bounds, cylinder)
  const second = induced(Y).transport(c)
  return { trace, k, length, turn, ray, second }
}

// B. The curve belongs to a particular Riemannian surface.
export function owned() {
  const S = surface(bounds, sphere)
  const c = S.curve(I, latitude)
  const trace = S.lift(c)
  const k = S.geodesicCurvature(c, 0)
  const { length, turn } = S.transport(c)
  const ray = S.geodesic(c.point(tau), turn, 0.5)

  const T = surface(bounds, cylinder)
  const second = T.transport(T.curve(I, latitude))
  return { trace, k, length, turn, ray, second }
}

// C. X and Y induce two metrics on one common parameter strip.
export function shared() {
  const D = chart(...bounds)
  const X = immersion(D, sphere)
  const c = chartPath(D, I, latitude)
  const g = metric(X)
  const trace = lift(X, c)
  const k = g.geodesicCurvature(c, 0)
  const { length, turn } = g.transport(c)
  const ray = g.geodesic(c.point(tau), turn, 0.5)

  const Y = immersion(D, cylinder)
  const second = metric(Y).transport(c)
  return { trace, k, length, turn, ray, second }
}
