import { chart, inducedMetric } from 'kit/math'
import { formula, space, surfaceFromFormula } from 'kit/math/functions'
export const f = (u: number, v: number) => .55*Math.cos(1.6*u)*Math.cos(1.6*v)
const uv = space('uv', 2), xyz = space('ambient', 3)
const make = (r: number) => surfaceFromFormula(chart([-r, r], [-r, r]), formula(uv, xyz, (u, v) => [u, v, u.mul(1.6).cos().mul(v.mul(1.6).cos()).mul(.55)]))
export const X = make(2), D = X.domain, metric = inducedMetric(make(2.6))
