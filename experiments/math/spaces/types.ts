import { chart, pairing } from './chart.ts'
import { sphere } from './examples.ts'

export function check() {
  const { W, transition, round, height } = sphere()
  const p = W.point(0, 0)
  const L = transition.linearize(p)
  const q = L.value
  const v = L.push(p.tangent(1, 2))
  const a = round.hessian(height)(q)(v)
  const w = round.at(q).raise(a)
  // @ts-expect-error A point is not an admissible variation.
  L.push(p)
  // @ts-expect-error A cotangent seed is required even on a Euclidean chart.
  L.pull(w)
  // @ts-expect-error Lowering takes a vector.
  round.at(q).lower(a)
  // @ts-expect-error Raising takes a covector.
  round.at(q).raise(v)
  // @ts-expect-error A pair of tangent vectors needs a metric.
  pairing(w, v)
  // @ts-expect-error A chart cannot be used as a point.
  round.at(chart('new'))
  return pairing(a, w)
}
