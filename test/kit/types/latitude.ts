import { chart, inducedMetric, lift, type Path } from 'kit/math'
import { chartPathFromFormula, formula, real, space, surfaceFromFormula } from 'kit/math/functions'

const tau = 2 * Math.PI
const D = chart([-1, tau + 1], [-1, 1])
const uv = space('longitude and latitude', 2)
const xyz = space('ambient', 3)

export const sphere = surfaceFromFormula(
  D,
  formula(uv, xyz, (u, v) => [v.cos().mul(u.cos()), v.cos().mul(u.sin()), v.sin()]),
)
export const c = chartPathFromFormula(
  [0, tau],
  D,
  formula(real, uv, t => [t, Math.asin(1 / 4)]),
)
export const g = inducedMetric(sphere)
export const guide = g.transport(c)
export const ray = g.geodesic(c.at(tau).point, guide.turn, 0.5)
export const trace = lift(sphere, ray.curve)

function middle<P>(p: Path<P>) {
  return p.evaluate((p.domain.a + p.domain.b) / 2)
}
export const state = middle(ray.trajectory)
export const position = middle(trace)
