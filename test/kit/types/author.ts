import {
  R3,
  Vec2,
  Vec3,
  chart,
  chartCurve,
  curve,
  lift,
  patchInto,
  grid,
  sampleInto,
  surface,
  type Curve,
  type Surface,
} from 'kit/math'
import { X, path, point } from '../saddle.ts'

const D = chart([0, 1], [-1, 1])
const c: Curve<Vec2> = chartCurve(D.u, D, t => [t, -t])
const Y: Surface = patchInto(D, R3, (p, u, v) => {
  p.x = u
  p.y = v
  p.z = u * v
})
const line: Curve<Vec3> = lift(Y, c)
const p: Vec3 = point.add(line.evaluate(0))
path.evaluateInto(p, 0.1)
const plan = grid(D, { samples: [2, 3] })
const values: Float32Array = sampleInto(Y, plan, new Float32Array(18), new Uint8Array(6)).values
export { p, values }

const spatial = curve([0, 1], t => [1, t, 0])
// @ts-expect-error A lift requires chart coordinates.
lift(X, spatial)
// @ts-expect-error A surface must return three coordinates.
surface(D, (u, v) => [u, v])
// @ts-expect-error A variable-length array cannot guarantee a curve's dimension.
curve([0, 1], t => Array.of(t, t))
// @ts-expect-error A position needs three slots.
X.evaluateInto(new Vec2(0, 0), 0, 0)
// @ts-expect-error Joining seams is a later feature.
grid(D, { samples: [8, 4], periodic: [true, false] })
