import { matrix } from '../linear/matrix.ts'
import { jacobian, prepare, type Formula } from '../functions/index.ts'
import { dot, type Vector } from '../continuation/rows.ts'
import { along, orthonormal, shortestStep, type Equations, type Row } from './equations.ts'

/** An oriented orthonormal basis of a tangent plane. */
export interface Frame {
  readonly e: Vector
  readonly f: Vector
}

/** A tangent frame on F = 0, with (∇F₁, …, ∇Fₘ, e, f) positively oriented.
 * For one equation in space, e × f points along ∇F. This rule is the same at
 * every regular point, so charts grown from different seeds agree. */
export function tangentFrame(rows: readonly Row[]): Frame | undefined {
  const normals = orthonormal(rows)?.map(row => row.gradient)
  if (!normals) return undefined
  const e = furthestAxis(normals)
  const f = furthestAxis([...normals, e])
  const positive =
    matrix([...normals, e, f])
      .lu()
      .det() > 0
  return positive ? { e, f } : { e: f, f: e }
}

/** The coordinate axis furthest from the span of `basis`, made perpendicular to it. */
function furthestAxis(basis: readonly Vector[]) {
  const n = basis[0]!.length
  let best = new Float64Array(n)
  let length = 0
  for (let i = 0; i < n; i++) {
    let v: Vector = new Float64Array(n)
    v[i] = 1
    for (const b of basis) v = along(v, b, -dot(v, b))
    const size = Math.sqrt(dot(v, v))
    if (size > length) {
      best = v.map(x => x / size)
      length = size
    }
  }
  return best
}

/** Cosine of the angle between two oriented tangent planes. In space this is
 * the inner product of the unit normals. */
export function agreement(a: Frame, b: Frame) {
  return dot(a.e, b.e) * dot(a.f, b.f) - dot(a.e, b.f) * dot(a.f, b.e)
}

export interface Curvature {
  /** Gaussian curvature. */
  readonly gauss: number
  /** Length of the mean curvature vector. */
  readonly mean: number
  /** Largest normal curvature. An upper bound when there are several equations. */
  readonly largest: number
}

/** Curvature of F = 0 from exact second derivatives. A curve on the surface
 * with velocity v satisfies DF(a) = −D²F(v,v), and the shortest such a is the
 * second fundamental form II(v,v). */
export function curvatureOf(F: Formula) {
  const n = F.source.size
  const m = F.target.size
  const run = prepare(jacobian(jacobian(F, 'pull'), 'push'))
  const second = new Float64Array(m * n * n)

  return (p: Vector, rows: ReturnType<Equations>, { e, f }: Frame): Curvature => {
    run(p, second)
    function form(u: Vector, v: Vector) {
      const bent = rows.map(({ gradient }, i) => {
        let value = 0
        for (let j = 0; j < n; j++) {
          for (let k = 0; k < n; k++) value += second[(i * n + j) * n + k]! * u[j]! * v[k]!
        }
        return { value, gradient }
      })
      return shortestStep(bent)!
    }
    const ee = form(e, e)
    const ef = form(e, f)
    const ff = form(f, f)
    // II(u,u) = H + cos 2θ A + sin 2θ B in the direction u = cos θ e + sin θ f.
    const H = ee.map((x, i) => (x + ff[i]!) / 2)
    const A = ee.map((x, i) => (x - ff[i]!) / 2)
    const mean = Math.sqrt(dot(H, H))
    return {
      gauss: dot(ee, ff) - dot(ef, ef),
      mean,
      largest: mean + Math.sqrt(dot(A, A) + dot(ef, ef)),
    }
  }
}
