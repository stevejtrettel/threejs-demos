// Metrics are separate from both the coordinate chart and the display map.
import {
  apply,
  differential,
  formula,
  partial,
  prepare,
  real,
  space,
  taylor,
  makeJet,
  pushJet,
  type MathMap,
  type Expr,
  type Formula,
} from 'kit/math/functions'
import { checkBase, pairing, type Chart, type Point, type Tangent, type Covector } from './chart.ts'

export const symmetric = space('uu, uv, vv', 3)

export function induced(U: Chart, X: Formula) {
  if (X.source !== U.coords) throw new TypeError('Wrong immersion chart')
  const Xu = partial(X, 0),
    Xv = partial(X, 1)
  function dot(a: Expr[], b: Expr[]) {
    return a.map((x, i) => x.mul(b[i]!)).reduce((sum, x) => sum.add(x))
  }
  return metric(
    U,
    formula(U.coords, symmetric, (u, v) => {
      const a = apply(Xu, u, v),
        b = apply(Xv, u, v)
      return [dot(a, a), dot(a, b), dot(b, b)]
    }),
  )
}

// Connection coefficients with the upper index lowered, in pairs for uu, uv, vv.
function firstKind(g: Formula) {
  const du = partial(g, 0),
    dv = partial(g, 1)
  return formula(g.source, space('lowered connection coefficients', 6), (...q) => {
    const a = apply(du, ...q),
      b = apply(dv, ...q)
    return [
      a[0]!.mul(0.5),
      a[1]!.sub(b[0]!.mul(0.5)),
      b[0]!.mul(0.5),
      a[2]!.mul(0.5),
      b[1]!.sub(a[2]!.mul(0.5)),
      b[2]!.mul(0.5),
    ]
  })
}

export function metric(U: Chart, g: Formula) {
  if (g.source !== U.coords || g.target !== symmetric) throw new TypeError('Wrong metric spaces')
  const read = prepare(g)
  const state = space('chart position and velocity', 4)
  const rate = space('chart velocity and acceleration', 4)
  let connection: Formula | undefined
  const coefficients = () => (connection ??= firstKind(g))

  function at(p: Point) {
    U.space.check(p)
    const m = new Float64Array(3)
    read(Float64Array.from(p.xy), m)
    const E = m[0]!,
      F = m[1]!,
      G = m[2]!
    const ratio = F / E,
      pivot = G - F * ratio
    const floor = 64 * Number.EPSILON * Math.max(E, G)
    if (!(
      E > floor &&
      pivot > floor &&
      Number.isFinite(pivot) &&
      Number.isFinite(1 / E) &&
      Number.isFinite(1 / pivot)
    ))
      throw new RangeError('Singular, indefinite or poorly scaled metric')
    return {
      lower(v: Tangent) {
        checkBase(p, v, 'tangent')
        const [x, y] = v.xy
        return p.covector(E * x + F * y, F * x + G * y)
      },
      raise(a: Covector) {
        checkBase(p, a, 'covector')
        const [x, y] = a.xy
        const b = (y - ratio * x) / pivot
        return p.tangent(x / E - ratio * b, b)
      },
    }
  }

  // A symmetric bilinear form used as v -> Hess(v, -) in the dual space.
  function hessian(f: Formula) {
    if (f.source !== U.coords || f.target !== real) throw new TypeError('Wrong field spaces')
    const plan = taylor(f, 2),
      gamma = prepare(coefficients())
    return (p: Point) => {
      const M = at(p)
      const j = plan.at(p.xy)
      const grad = M.raise(p.covector(j.partial(1, 0)[0]!, j.partial(0, 1)[0]!))
      const c = new Float64Array(6)
      gamma(Float64Array.from(p.xy), c)
      const correction = (i: number) => pairing(p.covector(c[i]!, c[i + 1]!), grad)
      const a = j.partial(2, 0)[0]! - correction(0)
      const b = j.partial(1, 1)[0]! - correction(2)
      const d = j.partial(0, 2)[0]! - correction(4)
      return (v: Tangent) => {
        checkBase(p, v, 'tangent')
        const [x, y] = v.xy
        return p.covector(a * x + b * y, b * x + d * y)
      }
    }
  }

  function checkPotential(potential?: Formula) {
    if (potential && (potential.source !== U.coords || potential.target !== real))
      throw new TypeError('Wrong potential spaces')
  }

  // Raw formula for integration or further AD on a known regular patch.
  // Without potential this is the geodesic equation in affine time.
  function flow(potential?: Formula) {
    checkPotential(potential)
    const dV = potential && differential(potential)
    const gamma = coefficients()
    return formula(state, rate, (u, v, x, y) => {
      const [E, F, G] = apply(g, u, v) as [Expr, Expr, Expr]
      const c = apply(gamma, u, v)
      const force = dV && apply(dV, u, v)
      function rhs(i: number) {
        return c[i]!.mul(x.square())
          .add(c[i + 2]!.mul(x).mul(y).mul(2))
          .add(c[i + 4]!.mul(y.square()))
          .add(force?.[i] ?? 0)
          .mul(-1)
      }
      const r = F.div(E),
        a = rhs(0),
        b = rhs(1)
      const y2 = b.sub(r.mul(a)).div(G.sub(F.mul(r)))
      return [x, y, a.div(E).sub(r.mul(y2)), y2]
    })
  }

  // Formal solution of z'=flow(z). At each degree all right hand side
  // coefficients depend only on the already known prefix of z.
  function series(k: number, potential?: Formula) {
    if (!Number.isSafeInteger(k) || k < 1) throw new RangeError('Expected positive order')
    checkPotential(potential)
    // q'' determines q through degree k using the RHS only through k-2.
    const stride = k - 1
    const rhs = k > 1 ? taylor(flow(potential), k - 2, 'path') : undefined
    return (v: Tangent) => {
      const p = v.at
      checkBase(p, v, 'tangent')
      at(p)
      const q = new Float64Array(2 * (k + 1))
      q[0] = p.xy[0]
      q[1] = v.xy[0]
      q[k + 1] = p.xy[1]
      q[k + 2] = v.xy[1]
      if (rhs) {
        const data = new Float64Array(4 * stride),
          rates = new Float64Array(4 * stride)
        for (let j = 0; j < stride; j++) {
          for (let i = 0; i < 2; i++) {
            const a = i * (k + 1) + j
            data[i * stride + j] = q[a]!
            data[(i + 2) * stride + j] = (j + 1) * q[a + 1]!
          }
          rhs.run(data, rates)
          for (let i = 0; i < 2; i++)
            q[i * (k + 1) + j + 2] = rates[(i + 2) * stride + j]! / ((j + 1) * (j + 2))
        }
      }
      const path = makeJet(real, U.coords, [0], k, (j) => [q[j]!, q[k + 1 + j]!])
      return {
        path,
        observe(f: MathMap) {
          if (f.source !== U.coords) throw new TypeError('Wrong observation chart')
          return pushJet(f, path)
        },
      }
    }
  }
  return { at, hessian, flow, series, components: g }
}
