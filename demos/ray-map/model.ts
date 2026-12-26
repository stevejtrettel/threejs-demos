import { roots } from '../_shared/equations/roots.ts'
export type Point = { x: number; y: number }
export function land({ x, y }: Point, a: number): Point {
  return { x: x * x - y * y + 2 * a * x, y: 2 * (a - x) * y }
}
export const det = ({ x, y }: Point, a: number) => 4 * (a * a - x * x - y * y)
export const distance = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y)
export function critical(t: number, a: number) {
  return { x: a * Math.cos(t), y: a * Math.sin(t) }
}
function rotate({ x, y }: Point, i: number) {
  if (i === 0) return { x, y }
  const s = (i * Math.sqrt(3)) / 2
  return { x: -x / 2 - s * y, y: s * x - y / 2 }
}

// The map commutes with rotations by 120°. Work in coordinates scaled
// by a and use s = 1 - x to avoid subtractive cancellation near s = 0.
export function inverse(target: Point, a: number): Point[] {
  const q = { x: target.x / (a * a), y: target.y / (a * a) }
  if (q.x === 0 && q.y === 0)
    return [{ x: 0, y: 0 }, ...[-1, 0, 1].map(i => rotate({ x: -2 * a, y: 0 }, i))]
  const turn = [-1, 0, 1].reduce((i, j) =>
    Math.abs(rotate(q, i).y) > Math.abs(rotate(q, j).y) ? i : j,
  )
  const { x: u, y: v } = rotate(q, turn)
  // s²(s² - 4s + 3 - u) - v²/4 = 0. |F| >= |z|² - 2|z|.
  const radius = 3 + Math.sqrt(1 + Math.hypot(u, v))
  return roots([1, -4, 3 - u, 0, (-v * v) / 4], radius)
    .map(s => rotate({ x: a * (1 - s), y: (a * v) / (2 * s) }, -turn))
    .filter(p => distance(land(p, a), target) < 1e-8 * (1 + Math.hypot(target.x, target.y)))
}
export function newton(seed: Point, target: Point, a: number, damped: boolean) {
  const path = [seed]
  let p = seed
  for (let i = 0; i <= 32; i++) {
    const f = land(p, a),
      err = distance(f, target)
    if (err < 1e-11) return { path, status: 'converged', err }
    const d = det(p, a)
    if (Math.abs(d) < 1e-13) return { path, status: 'singular', err }
    if (i === 32) break
    const du = f.x - target.x,
      dv = f.y - target.y
    const dx = (2 * ((a - p.x) * du + p.y * dv)) / d,
      dy = (2 * (p.y * du + (a + p.x) * dv)) / d
    let scale = 1
    const trial = () => ({ x: p.x - scale * dx, y: p.y - scale * dy })
    if (damped) {
      while (distance(land(trial(), a), target) >= err) {
        scale /= 2
        if (scale < 1e-8) return { path, status: 'stalled', err }
      }
    }
    p = trial()
    path.push(p)
  }
  return { path, status: 'step limit', err: distance(land(p, a), target) }
}

// Evaluate the caustic independently of the inverse solve. Rotate the
// nearest cusp onto +x and expand about it to retain small transverse terms:
// (x-3)^3 (x+1) + y² (2x² + 24x + 18 + y²).
export function region(target: Point, a: number) {
  const q = { x: target.x / (a * a), y: target.y / (a * a) }
  const { x, y } = [q, rotate(q, 1), rotate(q, -1)].reduce((p, r) => (p.x > r.x ? p : r))
  if (Math.hypot(x - 3, y) < 1e-12) return 'Cusp'
  const u = (x - 3) ** 3 * (x + 1)
  const v = y * y * (2 * x * x + 24 * x + 18 + y * y)
  const uncertainty =
    128 * Number.EPSILON * (Math.abs(u) + Math.abs(v) + (x - 3) ** 2 + 32 * Math.abs(y))
  if (Math.abs(u + v) <= uncertainty) return 'Fold'
  return u + v < 0 ? 'Inside' : 'Outside'
}

// Do not let the last marker painted hide an earlier root at a fold.
export function markerRadius(p: Point, rays: Point[], scale: number) {
  let radius = 14
  for (const other of rays)
    if (other !== p) radius = Math.min(radius, 0.42 * distance(p, other) * scale)
  return radius
}
