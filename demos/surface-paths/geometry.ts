import { dot, shift, type V } from '../atlas/solve.ts'
import { cross } from '../clebsch/grid.ts'
import { equation, radius } from '../clebsch/cubic.ts'
import { hessian } from '../clebsch/curvature.ts'
import { gyroid, gyroidHessian } from '../clebsch/gyroid.ts'
export { dot, shift, cross, type V }
export const mul = (p: V, t: number) => p.map((x) => x * t)
export const norm = (p: V) => Math.sqrt(dot(p, p))
export const unit = (p: V) => {
  const l = norm(p)
  if (!(l > 1e-12)) throw Error('Degenerate direction')
  return mul(p, 1 / l)
}
export const sub = (a: V, b: V) => shift(a, b, -1)
export const distance = (a: V, b: V) => norm(sub(a, b))
export const tangent = (n: V, v: V) => shift(v, n, -dot(n, v))
export const turn = (e: V, f: V, a: number) => shift(mul(e, Math.cos(a)), f, Math.sin(a))
export const tau = Math.PI * 2
export type Surface = {
  name: string
  jet: (p: V) => [number, V, V[]]
  step: number
  inside?: (p: V) => boolean
}
export const radii = [1.25, 0.93, 0.65]
export function quadric(name: string, r: V): Surface {
  const H = r.map((a, i) => r.map((_, j) => (i === j ? 1 / (a * a) : 0)))
  return {
    name,
    step: 0.018,
    jet: (p) => {
      const g = p.map((x, i) => x * H[i]![i]!)
      return [(dot(p, g) - 1) / 2, g, H]
    },
  }
}
export const surfaces: Surface[] = [
  {
    name: 'Torus',
    step: 0.012,
    jet: ([x = 0, y = 0, z = 0]) => {
      const r = Math.hypot(x, y),
        a = 1 - 0.9 / r,
        b = 0.9 / r ** 3
      return [
        ((r - 0.9) ** 2 + z * z - 0.38 ** 2) / 2,
        [a * x, a * y, z],
        [
          [a + b * x * x, b * x * y, 0],
          [b * x * y, a + b * y * y, 0],
          [0, 0, 1],
        ],
      ]
    },
  },
  quadric('Sphere', [1, 1, 1]),
  quadric('Ellipsoid', radii),
  {
    name: 'Clebsch cubic',
    step: 0.006,
    jet: (p) => [...equation(p)[0]!, hessian(p)],
    inside: (p) => dot(p, p) <= radius ** 2,
  },
  { name: 'Gyroid garden', step: 0.005, jet: (p) => [...gyroid(p)[0]!, gyroidHessian(p)] },
]
export function project(s: Surface, p: V) {
  for (let i = 0; i < 9; i++) {
    const [f, g] = s.jet(p)
    if (Math.abs(f) < 1e-12) return p
    p = shift(p, g, -f / dot(g, g))
  }
  throw Error('Surface correction failed')
}
export function shape(s: Surface, p: V) {
  const [, g, H] = s.jet(p),
    l = norm(g),
    n = unit(g)
  const e = unit(cross(Math.abs(n[2]!) < 0.9 ? [0, 0, 1] : [1, 0, 0], n)),
    f = cross(n, e)
  const form = (v: V, w: V) =>
    dot(
      v,
      H.map((row) => dot(row, w)),
    ) / l
  const a = form(e, e),
    b = form(e, f),
    c = form(f, f)
  const half = (a + c) / 2,
    delta = Math.hypot((a - c) / 2, b)
  return {
    n,
    e,
    f,
    form,
    K: a * c - b * b,
    lo: half - delta,
    hi: half + delta,
    gap: 2 * delta,
    angle: 0.5 * Math.atan2(2 * b, a - c),
  }
}
export type Shape = ReturnType<typeof shape>
export function direction(q: Shape, asym: boolean, branch: number) {
  if (q.gap < 1e-7 || (asym && q.K >= 0)) return null
  const offset = asym
    ? branch * Math.atan2(Math.sqrt(q.hi), Math.sqrt(-q.lo))
    : branch === 1
      ? 0
      : Math.PI / 2
  return turn(q.e, q.f, q.angle + offset)
}
// Lift the unoriented line to a continuous heading, including across frame changes.
export function line(s: Surface, start: V, asym: boolean, branch: number, length: number) {
  const first = direction(shape(s, start), asym, branch)
  if (!first) return []
  function walk(v: V) {
    const points: V[] = []
    let p = start
    for (let t = 0; t < length; t += s.step) {
      const h = Math.min(s.step, length - t)
      const midpoint = project(s, shift(p, v, h / 2))
      let mid = direction(shape(s, midpoint), asym, branch)
      if (!mid || Math.abs(dot(v, mid)) < 0.9) break
      if (dot(mid, v) < 0) mid = mul(mid, -1)
      const next = project(s, shift(p, mid, h))
      if (s.inside && !s.inside(next)) break
      const w = direction(shape(s, next), asym, branch)
      if (!w || Math.abs(dot(mid, w)) < 0.9) break
      points.push(next)
      p = next
      v = dot(w, mid) > 0 ? w : mul(w, -1)
      if (t > 5 * h && distance(p, start) < 0.55 * h) break
    }
    return points
  }
  return [...walk(mul(first, -1)).reverse(), start, ...walk(first)]
}
export function ellipsoidUmbilics() {
  const [a, b, c] = radii as [number, number, number]
  const x = a * Math.sqrt((a * a - b * b) / (a * a - c * c)),
    z = c * Math.sqrt((b * b - c * c) / (a * a - c * c))
  return [
    [x, 0, z],
    [-x, 0, z],
    [x, 0, -z],
    [-x, 0, -z],
  ]
}
// Winding of the doubled line angle in a frame extending over the disk.
export function lineIndex(s: Surface, p: V, r = 0.06) {
  const base = shape(s, p)
  let prev = 0,
    sum = 0
  for (let i = 0; i <= 96; i++) {
    const q = shape(s, project(s, shift(p, turn(base.e, base.f, (i * tau) / 96), r)))
    const d = direction(q, false, 1)
    if (!d) return null
    const u = unit(tangent(q.n, base.e))
    const angle = 2 * Math.atan2(dot(d, cross(q.n, u)), dot(d, u))
    if (i) sum += Math.atan2(Math.sin(angle - prev), Math.cos(angle - prev))
    prev = angle
  }
  return sum / (2 * tau)
}
