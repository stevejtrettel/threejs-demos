// node core/gradient-check.ts
import assert from 'node:assert/strict'
import { descend, horizon } from '../core/gradient.ts'

const near = (label: string, got: number, want: number, tol: number) => {
  console.log(label.padEnd(34), got.toFixed(10), 'error', Math.abs(got - want).toExponential(1))
  assert(Math.abs(got - want) <= tol, label)
}
const h = Math.PI/2, d = descend(1, h, h)
for (const i of [0, 1]) {
  near(`flat ${'uv'[i]}(1)`, d.flat.at(1)![i]!, 2.43656581, 5e-9)
  near(`graph ${'uv'[i]}(1)`, d.graph.at(1)![i]!, 1.90614034, 5e-9)
}
// Off the diagonal. Flat has u = 2 atan(tan(u0/2) e^t), ωv = 2 atan(tan(ωv0/2) e^{ω²t}).
// Eliminating t gives an invariant of the curve that both metrics must keep.
const w = 1.3, u0 = .7, v0 = .9, e = descend(w, u0, v0)
const [u, v] = e.flat.at(1.5)!
near('flat u, exact', u, 2*Math.atan(Math.tan(u0/2)*Math.exp(1.5)), 1e-9)
near('flat v, exact', v, 2*Math.atan(Math.tan(w*v0/2)*Math.exp(w*w*1.5))/w, 1e-9)
const orbit = (u: number, v: number) => w*w*Math.log(Math.tan(u/2)) - Math.log(Math.tan(w*v/2))
for (const t of [.5, 1.5, horizon]) near(`graph stays on flat curve, t=${t}`, orbit(...e.graph.at(t)!), orbit(u0, v0), 1e-7)
// The square is not invariant for general ω, and a critical start never moves.
assert.equal(descend(1.25, 1, 6).flat.at(horizon), null)
const still = descend(1, Math.PI, Math.PI)
near('minimum stays put', still.flat.at(horizon)![0], Math.PI, 1e-12)
assert.equal(still.flat.moving(1), null)
