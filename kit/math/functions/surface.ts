import { checkCoordinates, EvaluationError, type Chart, type Triple } from '../domain.ts'
import { patchInto, type Surface } from '../maps.ts'
import { R3 } from '../values.ts'
import type { SurfaceJet } from '../surface-geometry.ts'
import type { Formula } from './formula.ts'
import { prepare } from './execute.ts'
import { taylor } from './taylor.ts'

export interface FormulaSurface extends Surface {
  readonly formula: Formula
  partials(u: number, v: number): SurfaceJet
}

/** Restrict a two-input position formula to a kit chart. Sampling uses only
 * the value kernel. Prepare quadratic Taylor storage on the first jet request. */
export function surfaceFromFormula(domain: Chart, f: Formula): FormulaSurface {
  if (f.source.size !== 2 || f.target.size !== 3)
    throw new TypeError('Expected a map from R² to R³')
  checkCoordinates(domain, { coordinateSpace: f.source })
  const run = prepare(f)
  const point = new Float64Array(2),
    value = new Float64Array(3)
  const patch = patchInto(domain, R3, (out, u, v) => {
    point[0] = u
    point[1] = v
    run(point, value)
    out.buffer.set(value, out.offset)
  })

  function preparePartials() {
    const plan = taylor(f, 2)
    const data = new Float64Array(plan.outputSize)
    function component(slot: number, scale = 1): Triple {
      const n = plan.size
      return [scale * data[slot]!, scale * data[n + slot]!, scale * data[2 * n + slot]!]
    }
    const u = plan.slot(1, 0),
      v = plan.slot(0, 1)
    const uu = plan.slot(2, 0),
      uv = plan.slot(1, 1),
      vv = plan.slot(0, 2)
    return (s: number, t: number): SurfaceJet => {
      if (!domain.contains(s, t)) throw new EvaluationError('outside', 'surface partials', s, t)
      point[0] = s
      point[1] = t
      plan.run(point, data)
      return {
        u: component(u),
        v: component(v),
        uu: component(uu, 2),
        uv: component(uv),
        vv: component(vv, 2),
      }
    }
  }
  let partials: ReturnType<typeof preparePartials> | undefined
  return {
    ...patch,
    coordinateSpace: f.source,
    formula: f,
    partials(u, v) {
      partials ??= preparePartials()
      return partials(u, v)
    },
  }
}
