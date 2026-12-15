import { growFrom, tangent, dot, type V, type System } from '../atlas/solve.ts'
import { triangulate } from '../atlas/mesh.ts'
import { principal } from './curvature.ts'
import { cross } from './grid.ts'

const frequency = 7.5,
  R = 8.9
const alpha = (frequency / R) ** 2

// Trigonometric gyroid approximation plus a confining sixth power.
// The origin lies on the surface and has normal parallel to (1,1,1).
export const origin = [0, 0, 0]
export const gyroid: System = (p) => {
  const [x, y, z] = p as [number, number, number]
  const k = frequency,
    q = alpha * dot(p, p),
    d = 6 * alpha * q * q
  const a = Math.sin(k * x),
    b = Math.sin(k * y),
    c = Math.sin(k * z)
  const u = Math.cos(k * x),
    v = Math.cos(k * y),
    w = Math.cos(k * z)
  return [
    [
      a * v + b * w + c * u + q * q * q,
      [k * (u * v - c * a) + d * x, k * (v * w - a * b) + d * y, k * (w * u - b * c) + d * z],
    ],
  ]
}
export function gyroidHessian(p: V) {
  const [x, y, z] = p as [number, number, number]
  const k = frequency,
    q = alpha * dot(p, p),
    d = 6 * alpha * q * q,
    e = 24 * alpha * alpha * q
  const a = Math.sin(k * x),
    b = Math.sin(k * y),
    c = Math.sin(k * z)
  const u = Math.cos(k * x),
    v = Math.cos(k * y),
    w = Math.cos(k * z)
  const xy = e * x * y - k * k * u * b,
    yz = e * y * z - k * k * v * c,
    zx = e * z * x - k * k * w * a
  return [
    [d + e * x * x - k * k * (a * v + c * u), xy, zx],
    [xy, d + e * y * y - k * k * (b * w + a * v), yz],
    [zx, yz, d + e * z * z - k * k * (c * u + b * w)],
  ]
}
export function gyroidCurvature(p: V) {
  const [a, b] = principal(gyroid(p)[0]![1], gyroidHessian(p))
  return Math.max(Math.abs(a), Math.abs(b))
}
export function shell(h: number, adaptive: boolean) {
  const frame = tangent(gyroid, origin)!
  if (dot(cross(...frame), gyroid(origin)[0]![1]) < 0) frame.reverse()
  const sizing = adaptive
    ? {
        max: 1.32 * h,
        at: (p: V) => h * Math.min(1.32, Math.max(0.29, Math.sqrt(6 / gyroidCurvature(p)))),
      }
    : undefined
  const { charts, limited, spacing } = growFrom(
    gyroid,
    [{ p: origin, frame, parent: -1 }],
    h,
    90000,
    undefined,
    sizing,
  )
  if (limited) throw Error('Chart budget exhausted')
  const { faces } = triangulate(gyroid, charts, h, adaptive ? spacing : undefined)
  return { points: charts.map((c) => c.p), faces }
}
