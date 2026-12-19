// Shared numerics for the three authoring experiments. The formula spaces
// below describe AD input/output slots. They never identify a surface.
import {
  chartCurve, curve, geodesic, parallelGuide, surfaceGeometry,
  type Chart, type Interval, type Pair,
} from 'kit/math'
import {
  evaluate, formula, jet, real, space, surfaceFromFormula,
  type Expr, type FormulaSurface,
} from 'kit/math/functions'

const uv = space('two coordinates', 2)
const xyz = space('ambient coordinates', 3)
type Arg = Expr | number
export type Immersion = (u: Expr, v: Expr) => readonly [Arg, Arg, Arg]
export type Rule = (t: Expr) => readonly [Arg, Arg]

export function immersion(D: Chart, X: Immersion) {
  return surfaceFromFormula(D, formula(uv, xyz, X))
}

function pair(a: Float64Array): Pair {
  return [a[0]!, a[1]!]
}

export function path(I: Interval, rule: Rule, D?: Chart) {
  const f = formula(real, uv, rule)
  const value = (t: number) => pair(evaluate(f, [t]))
  const c = D ? chartCurve(I, D, value) : curve(I, value)
  function point(t: number): Pair {
    const p = c.evaluate(t)
    return [p.x, p.y]
  }
  function derivatives(t: number, order: 1 | 2) {
    if (!I.contains(t)) throw new RangeError('Outside curve interval')
    return jet(f, [t], order)
  }
  return { ...c, point, derivatives }
}
export type Path = ReturnType<typeof path>

export function geometry(X: FormulaSurface) {
  const field = (u: number, v: number) => surfaceGeometry(X.partials(u, v))

  function transport(c: Path) {
    return parallelGuide(field, c.domain, t => {
      const J = c.derivatives(t, 1)
      return { point: pair(J.value), velocity: pair(J.partial(1)) }
    })
  }

  // Signed curvature for the orientation X_u × X_v.
  // det_g(velocity, covariant acceleration) / speed³.
  function geodesicCurvature(c: Path, t: number) {
    const J = c.derivatives(t, 2)
    const { A, B, C, area, christoffel: [uu, uv, vv] } = field(...pair(J.value))
    const [u, v] = pair(J.partial(1))
    const acc = pair(J.partial(2))
    const a = (i: 0 | 1) => acc[i] + uu[i]*u*u + 2*uv[i]*u*v + vv[i]*v*v
    const speed = Math.hypot(A*u + B*v, C*v)
    if (!(speed > 0)) throw new RangeError('Expected regular curve')
    return area * (u*a(1) - v*a(0)) / speed**3
  }

  // Angle measured from the unit vector along X_u. The test stays inside D.
  function shoot(point: Pair, angle: number, distance: number) {
    return geodesic(field, point, angle, distance)
  }

  return { transport, geodesicCurvature, geodesic: shoot }
}
