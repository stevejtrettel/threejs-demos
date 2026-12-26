import { inducedMetric, lift, surface } from 'kit/math'
import {
  chartOn,
  covector,
  formula,
  linearizeAt,
  metricAt,
  pair,
  space,
  surfaceFromFormula,
  tangent,
  velocityAt,
  type Covector,
  type Tangent,
} from 'kit/math/functions'

const uv = space('saddle coordinates', 2)
const xyz = space('ambient', 3)
const D = chartOn(uv, [-2, 2], [-2, 2])
const X = formula(uv, xyz, (u, v) => [u, v, u.mul(v)])
export const saddle = surfaceFromFormula(D, X)
const g = inducedMetric(saddle)

const p = D.point([1, 2])
const v = tangent(p, [3, -1])
const L = linearizeAt(X, p)
const dz = covector(L.value, [0, 0, 1])
export const dh: Covector<2> = L.pull(dz)
export const rate = pair(dh, v)
export const gradient: Tangent<2> = metricAt(g, p).raise(dh)

const ray = g.geodesic([0, 0], Math.PI / 4, 0.5)
const velocity = velocityAt(ray.curve, 0.2)
export const ambientVelocity = linearizeAt(X, velocity.at).push(velocity)
export const onSaddle = lift(saddle, ray.curve)
export const inChart = lift(
  surface(D, (u, v) => [u, v, 0]),
  ray.curve,
)

if (false) {
  // @ts-expect-error A covector cannot be pushed forward as a tangent.
  L.push(dh)
  // @ts-expect-error Pullback takes a covector.
  L.pull(ambientVelocity)
  // @ts-expect-error A point cannot serve as the tangent in a pairing.
  pair(dh, p)
  // @ts-expect-error A linearization is based at a point.
  linearizeAt(X, v)
  // @ts-expect-error A rectangular chart has two coordinates.
  chartOn(xyz, [-1, 1], [-1, 1])
}
