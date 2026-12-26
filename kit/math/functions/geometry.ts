import { checkCoordinates, type Chart, type Range } from '../domain.ts'
import { chartPath, metric } from '../metric.ts'
import { apply, formula, partial, space, stack, type Formula } from './formula.ts'
import { compile } from './execute.ts'

/** A one-variable formula for (u,v). Differentiate once at construction. */
export function chartPathFromFormula(range: Range, chart: Chart, f: Formula) {
  if (f.source.size !== 1 || f.target.size !== 2) throw new TypeError('Expected an R → R² formula')
  checkCoordinates(chart, { coordinateSpace: f.target })
  const run = compile(stack(f, partial(f, 0)))
  const input = new Float64Array(1),
    out = new Float64Array(4)
  const path = chartPath(range, chart, t => {
    input[0] = t
    run(input, out)
    return { point: [out[0]!, out[1]!], velocity: [out[2]!, out[3]!] }
  })
  return { ...path, coordinateSpace: f.target }
}

/** A smooth positive definite metric E du² + 2F du dv + G dv².
 * Form the orthonormal coframe (A du + B dv, C dv) and use Cartan's
 * structure equations. Symbolic differentiation happens before integration. */
export function metricFromFormula(chart: Chart, f: Formula) {
  if (f.source.size !== 2 || f.target.size !== 3) throw new TypeError('Expected (u,v) → (E,F,G)')
  checkCoordinates(chart, { coordinateSpace: f.source })
  const coframe = formula(f.source, space('coframe', 3), (...x) => {
    const [E, F, G] = apply(f, ...x)
    const A = E!.sqrt(),
      B = F!.div(A)
    return [A, B, G!.sub(B.square()).sqrt()]
  })
  const connection = formula(f.source, space('connection', 2), (...x) => {
    const [A, B, C] = apply(coframe, ...x)
    const [, Bu, Cu] = apply(partial(coframe, 0), ...x)
    const [Av] = apply(partial(coframe, 1), ...x)
    const omegaU = Bu!.sub(Av!).div(C!)
    return [omegaU, Cu!.add(B!.mul(omegaU)).div(A!)]
  })
  const frame = formula(f.source, space('metric frame', 6), (...x) => {
    const [A, B, C] = apply(coframe, ...x)
    const [omegaU, omegaV] = apply(connection, ...x)
    const [, dUomegaV] = apply(partial(connection, 0), ...x)
    const [dVomegaU] = apply(partial(connection, 1), ...x)
    // dω = -K A C du ∧ dv, with ω = <∇e₁,e₂>.
    const K = dVomegaU!.sub(dUomegaV!).div(A!.mul(C!))
    return [A!, B!, C!, omegaU!, omegaV!, K]
  })
  const run = compile(frame)
  const input = new Float64Array(2),
    out = new Float64Array(6)
  return metric(
    chart,
    (u, v) => {
      input[0] = u
      input[1] = v
      run(input, out)
      return { A: out[0]!, B: out[1]!, C: out[2]!, omegaU: out[3]!, omegaV: out[4]!, K: out[5]! }
    },
    f.source,
  )
}
