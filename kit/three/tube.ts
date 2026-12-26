import type * as T from 'three-study/webgpu'
import { Vec3, type Curve } from 'kit/math'
import { sweep } from './sweep.ts'

export interface TubeOptions {
  radius?: number | ((parameter: number) => number)
  segments?: number
  sides?: number
  closed?: boolean
  material?: T.Material
  color?: T.ColorRepresentation
}

export function tube(curve: Curve<Vec3>, options: TubeOptions = {}) {
  const point = new Vec3(0, 0, 0)
  return sweep(
    curve,
    options,
    ({ domain: { a, b } }, i, n) => (i === n ? b : a + (b - a) * (i / n)),
    (source, _i, t, out) => {
      source.evaluateInto(point, t)
      out.set(point.x, point.y, point.z)
    },
  )
}
