import type * as T from 'three-study/webgpu'
import { coordinates, type Path, type Triple } from 'kit/math'
import { sweep } from './sweep.ts'

export interface TubeOptions {
  radius?: number | ((parameter: number) => number)
  segments?: number
  sides?: number
  closed?: boolean
  material?: T.Material
  color?: T.ColorRepresentation
}

/** Any curve in space: from `curve` or `lift`, or anything else with a domain
 * and evaluate(t). */
export type SpaceCurve = Path<Triple | Float64Array | { x: number; y: number; z: number }>

export function tube(curve: SpaceCurve, options: TubeOptions = {}) {
  return sweep(
    curve,
    options,
    ({ domain: { a, b } }, i, n) => (i === n ? b : a + (b - a) * (i / n)),
    (source, _i, t, out) => {
      const p = coordinates(source.evaluate(t))
      if (p.length !== 3) throw new TypeError('A tube needs a curve in space')
      out.set(...(p as [number, number, number]))
    },
  )
}
