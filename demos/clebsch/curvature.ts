import { dot, type V } from '../atlas/solve.ts'
import { gradient, radius } from './cubic.ts'
import { cross } from './grid.ts'

// Differentiate the symmetric gradient. Only tangent evaluations enter
// curvature, but keeping the ambient Hessian makes it testable on its own.
export function hessian([x = 0, y = 0, z = 0]: V) {
  const s = x + y + z
  const diagonal = (a: number) => 864 * a - 378 * s - 18
  const off = (a: number) => 432 * a - 378 * s + 126
  return [
    [diagonal(x), off(z), off(y)],
    [off(z), diagonal(y), off(x)],
    [off(y), off(x), diagonal(z)],
  ]
}
export function principal(g: V, H: V[]) {
  const norm = Math.hypot(...g)
  if (!(norm > 0)) throw Error('Critical point has no regular tangent plane')
  const n = g.map((x) => x / norm)
  const u = cross(n, Math.abs(n[0]!) < 0.8 ? [1, 0, 0] : [0, 1, 0])
  const length = Math.hypot(...u)
  const e = u.map((x) => x / length),
    f = cross(n, e)
  const he = H.map((row) => dot(row, e)),
    hf = H.map((row) => dot(row, f))
  const a = dot(e, he),
    b = dot(f, he),
    c = dot(f, hf)
  const mid = (a + c) / 2,
    delta = Math.hypot((a - c) / 2, b)
  return [(mid - delta) / norm, (mid + delta) / norm] as const
}
export function curvature(p: V) {
  const [a, b] = principal(gradient(p[0]!, p[1]!, p[2]!), hessian(p))
  return Math.max(Math.abs(a), Math.abs(b))
}
export function sizing(h: number, reference = 2.23) {
  return {
    max: 1.65 * h,
    at(p: V) {
      const target = h * Math.max(0.43, Math.min(1.65, Math.sqrt(reference / curvature(p))))
      const blend = Math.min(1, Math.max(0, (radius - Math.hypot(...p)) / (3 * h)))
      return h + (target - h) * blend
    },
  }
}
