import {
  add,
  chart,
  chartCurve,
  curve,
  grid,
  lift,
  patch,
  sampleInto,
  surface,
  type Curve,
  type Pair,
  type Surface,
  type Triple,
} from 'kit/math'
import { X, path, point } from '../saddle.ts'

const D = chart([0, 1], [-1, 1])
const c: Curve<Pair> = chartCurve(D.u, D, t => [t, -t])
const Y: Surface = patch(D, 3, (u, v) => [u, v, u * v])
const line: Curve<Triple> = lift(Y, c)
const p: Triple = add(point, line.evaluate(0))
const q: Triple = path.evaluate(0.1)
const onTheThreeSphere: Curve<readonly [number, number, number, number]> = curve([0, 1], t => [
  Math.cos(t),
  Math.sin(t),
  0,
  0,
])
const plan = grid(D, { samples: [2, 3] })
const values: Float32Array = sampleInto(Y, plan, new Float32Array(18), new Uint8Array(6)).values
export { onTheThreeSphere, p, q, values }

const spatial = curve([0, 1], t => [1, t, 0])
// @ts-expect-error A lift requires chart coordinates.
lift(X, spatial)
// @ts-expect-error A surface must return three coordinates.
surface(D, (u, v) => [u, v])
// @ts-expect-error Points add in one dimension only.
add(point, [1, 2])
// @ts-expect-error Joining seams is a later feature.
grid(D, { samples: [8, 4], periodic: [true, false] })
