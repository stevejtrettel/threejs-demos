import { implicitFamily } from 'kit/math/continuation'
import {
  apply,
  pushJet,
  compose,
  formula,
  partial,
  space,
  type Expr,
  type Formula,
  taylor,
  hessianAction as hessianProduct,
  type NumericalMap,
} from 'kit/math/functions'
import { surfaceGeometry } from '../../../kit/math/surface-geometry.ts'
import type { Triple } from '../../../kit/math/domain.ts'

export const time = space('time', 1)
export const chart = space('surface coordinates', 2)
export const xyz = space('ambient position', 3)
export const real = space('real', 1)
export const path = formula(time, chart, (t) => [t, t.square()])
export const saddle = formula(chart, xyz, (u, v) => [u, v, u.mul(v)])
export const lifted = compose(saddle, path)
export const torus = formula(chart, xyz, (u, v) => {
  const r = v.cos().add(2)
  return [r.mul(u.cos()), r.mul(u.sin()), v.sin()]
})

export function geometry(f: Formula) {
  if (f.source !== chart || f.target !== xyz) throw new TypeError('Expected a parametrized surface')
  const plan = taylor(f, 2)
  return (u: number, v: number) => {
    const j = plan.at([u, v])
    function d(i: number, k: number): Triple {
      const a = j.partial(i, k)
      return [a[0]!, a[1]!, a[2]!]
    }
    return surfaceGeometry({ u: d(1, 0), v: d(0, 1), uu: d(2, 0), uv: d(1, 1), vv: d(0, 2) })
  }
}

// One pair, active source mass. Compose a measurement with a vector field.
const pair = space('dx, dy, mass', 3)
const plane = space('planar acceleration', 2)
export const gravity = formula(pair, plane, (x, y, m) => {
  const s = x.square().add(y.square())
  const scale = m.div(s.mul(s.sqrt()))
  return [x.mul(scale), y.mul(scale)]
})
const energy = formula(plane, real, (x, y) => [x.square().add(y.square()).mul(0.5)])
export const objective = compose(energy, gravity)

export { differential } from 'kit/math/functions'
export const hessianAction = hessianProduct(objective)

// Static loops are ordinary TypeScript. The generated program sees 3 pairs.
// Same state layout as kit/subjects/three-body/planar.ts. Masses fixed at definition.
export const state = space('positions and velocities', 12)
export function threeBody(masses: Triple) {
  if (!masses.every((m) => Number.isFinite(m) && m > 0)) throw new RangeError('Invalid mass')
  return formula<typeof state.size, number>(state, state, (...y) => {
    const a: Expr[] = Array(6).fill(y[0].constant(0))
    for (let i = 0; i < 3; i++)
      for (let j = i + 1; j < 3; j++) {
        const x = y[2 * j]!.sub(y[2 * i]!),
          dy = y[2 * j + 1]!.sub(y[2 * i + 1]!)
        const s = x.square().add(dy.square())
        const inv = s.mul(s.sqrt()).reciprocal()
        for (const [k, d] of [x, dy].entries()) {
          const force = d.mul(inv)
          a[2 * i + k] = a[2 * i + k]!.add(force.mul(masses[j]!))
          a[2 * j + k] = a[2 * j + k]!.sub(force.mul(masses[i]!))
        }
      }
    return [...y.slice(6), ...a]
  })
}

// A competing low-order implementation via repeated graph differentiation.
// Output order per component matches the Taylor evaluator, including factors.
export function surfaceExpansion(f: Formula) {
  if (f.source !== chart || f.target !== xyz) throw new TypeError('Expected a parametrized surface')
  const u = partial(f, 0),
    v = partial(f, 1)
  const parts = [f, u, v, partial(u, 0), partial(u, 1), partial(v, 1)]
  return formula(chart, space<number>('quadratic coefficients', 18), (s, t) => {
    const rows = parts.map((g) => apply(g, s, t))
    return [0, 1, 2].flatMap((i) => rows.map((row, j) => (j === 3 || j === 5 ? row[i]!.mul(0.5) : row[i]!)))
  })
}

// A root solve with its own local rule. The model restricts eccentricities
// and mean anomalies to a well-conditioned range for this experiment.
const elements = space('mean anomaly and eccentricity', 2)
const solved = space('eccentric anomaly and eccentricity', 2)
function eccentricAnomaly(x: Float64Array) {
  const M = x[0]!,
    e = x[1]!
  if (x.length !== 2 || !(Math.abs(M) <= Math.PI && Math.abs(e) < 0.9))
    throw new RangeError('Outside the Kepler study domain')
  let E = M,
    lo = M - 1,
    hi = M + 1
  for (let i = 0; i < 64; i++) {
    const residual = E - e * Math.sin(E) - M
    if (Math.abs(residual) < 1e-15) return E
    if (residual > 0) hi = E
    else lo = E
    const trial = E - residual / (1 - e * Math.cos(E))
    E = trial > lo && trial < hi ? trial : (lo + hi) / 2
  }
  throw new RangeError('Kepler solve failed to converge')
}
// Reuse the specialized solver to select a root. Differentiate the
// residual at that solution for higher orders.
const keplerFamily = implicitFamily(
  solved,
  elements,
  formula(space('E, output e, M, input e', 4), space('Kepler residual', 2), (E, b, M, e) => [
    E.sub(e.mul(E.sin())).sub(M),
    b.sub(e),
  ]),
)
export const kepler: NumericalMap = {
  pushJet(input) {
    const x = input.value
    const root = keplerFamily.branch([eccentricAnomaly(x), x[1]!], x)
    return pushJet(root.lift, input)
  },
  source: elements,
  target: solved,
  run(x, out) {
    if (out.length !== 2) throw new RangeError('Wrong output size')
    out[0] = eccentricAnomaly(x)
    out[1] = x[1]!
  },
  linearize(x) {
    const E = eccentricAnomaly(x),
      e = x[1]!
    const a = 1 / (1 - e * Math.cos(E)),
      b = a * Math.sin(E)
    return {
      value: new Float64Array([E, e]),
      push(v, out) {
        if (v.length !== 2 || out.length !== 2) throw new RangeError('Wrong tangent size')
        out[0] = a * v[0]! + b * v[1]!
        out[1] = v[1]!
      },
      pull(w, out) {
        if (w.length !== 2 || out.length !== 2) throw new RangeError('Wrong covector size')
        const first = w[0]!
        out[0] = a * first
        out[1] = b * first + w[1]!
      },
    }
  },
}
const position = formula(solved, space('orbital plane', 2), (E, e) => [
  E.cos().sub(e),
  e.constant(1).sub(e.square()).sqrt().mul(E.sin()),
])
export const orbit = compose(position, kepler)
