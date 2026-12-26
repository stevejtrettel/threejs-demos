import type { Pair, Triple } from './domain.ts'

/** First and second derivatives of an oriented immersion X(u,v) in R³. */
export interface SurfaceJet {
  u: Triple
  v: Triple
  uu: Triple
  uv: Triple
  vv: Triple
}

/** Upper triangular factor of g, the frame connection and Gaussian curvature.
 * A chart velocity (a,b) has orthonormal components (A a + B b, C b).
 * The positive frame starts along X_u. */
export interface SurfaceFrame {
  A: number
  B: number
  C: number
  omegaU: number
  omegaV: number
  K: number
}
export type FrameField = (u: number, v: number) => SurfaceFrame

function dot(x: Triple, y: Triple) {
  return x[0] * y[0] + x[1] * y[1] + x[2] * y[2]
}
function cross(x: Triple, y: Triple): Triple {
  return [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]
}
function unit(x: Triple, n: number): Triple {
  return [x[0] / n, x[1] / n, x[2] / n]
}

/** Convert an orthonormal-frame vector to chart components by triangular solve. */
export function components(g: SurfaceFrame, x: number, y: number): Pair {
  const b = y / g.C
  return [(x - g.B * b) / g.A, b]
}

/** Symmetric forms and Christoffel vectors are ordered uu, uv, vv.
 * Use the cross product for area to avoid subtracting E G - F² in a skew chart. */
export function surfaceGeometry({ u, v, uu, uv, vv }: SurfaceJet) {
  const A = Math.hypot(...u),
    D = Math.hypot(...v)
  const e1 = unit(u, A),
    perp = cross(e1, v),
    C = Math.hypot(...perp)
  if (!(A > 0 && C > 32 * Number.EPSILON * D)) throw new RangeError('Singular surface chart')
  const normal = unit(perp, C),
    e2 = cross(normal, e1),
    B = dot(e1, v)
  const L = dot(normal, uu),
    M = dot(normal, uv),
    N = dot(normal, vv)
  const area = A * C
  const K = (L * N - M * M) / (area * area)
  const frame = { A, B, C, K, omegaU: dot(e2, uu) / A, omegaV: dot(e2, uv) / A }
  const first: Triple = [A * A, A * B, dot(v, v)]
  const second: Triple = [L, M, N]
  const mean = (first[2] * L - 2 * first[1] * M + first[0] * N) / (2 * area * area)
  const project = (w: Triple) => components(frame, dot(e1, w), dot(e2, w))
  const christoffel = [project(uu), project(uv), project(vv)] as const
  if (
    ![...first, ...second, area, K, mean, frame.omegaU, frame.omegaV, ...christoffel.flat()].every(
      Number.isFinite,
    )
  )
    throw new RangeError('Nonfinite surface geometry')
  return { ...frame, e1, e2, normal, area, first, second, mean, christoffel }
}

/** Fast path for X=(u,v,f). Supply f_u, f_v, f_uu, f_uv, f_vv.
 * omega_i = <partial_i e1,e2> = f_v f_ui / ((1+f_u²) |X_u × X_v|). */
export function graphFrame(
  fu: number,
  fv: number,
  fuu: number,
  fuv: number,
  fvv: number,
): SurfaceFrame {
  const A = Math.sqrt(1 + fu * fu),
    w2 = 1 + fu * fu + fv * fv,
    w = Math.sqrt(w2)
  const k = fv / ((1 + fu * fu) * w)
  const K = (fuu * fvv - fuv * fuv) / (w2 * w2)
  if (!Number.isFinite(K) || !Number.isFinite(w2 * w2))
    throw new RangeError('Nonfinite graph geometry')
  return { A, B: (fu * fv) / A, C: w / A, omegaU: k * fuu, omegaV: k * fuv, K }
}
