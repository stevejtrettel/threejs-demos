import { compile, type Box, type Expr, type Point } from './field.ts'
import { distance } from './search.ts'

// Recognize y² = x^(2k) (b + c x) by expanding small polynomials only.
// After j blow-ups the coordinate is v = y/x^j and the strict transform is
// v² = x^(2k-2j) (b + c x). Retain x=0 on that transform.
export type Lift = { k: number; b: number; c: number }
type Poly = Map<number, number>
const stride = 16
function add(p: Poly, q: Poly, scale = 1) {
  const out = new Map(p)
  for (const [i, v] of q) out.set(i, (out.get(i) ?? 0) + scale * v)
  return out
}
function product(p: Poly, q: Poly) {
  const out: Poly = new Map()
  for (const [i, a] of p)
    for (const [j, b] of q) {
      if ((i % stride) + (j % stride) >= stride || i + j >= stride ** 2)
        throw Error('Degree outside supported chart')
      out.set(i + j, (out.get(i + j) ?? 0) + a * b)
    }
  return out
}
export function resolve(expr: Expr, a: number): Lift | null {
  const unsupported = (): never => {
    throw Error('Non-polynomial')
  }
  let poly: Poly
  try {
    poly = compile<Poly>(expr, {
      x: new Map([[1, 1]]),
      y: new Map([[stride, 1]]),
      a: new Map([[0, a]]),
      num: (n) => new Map([[0, n]]),
      sin: unsupported,
      cos: unsupported,
      sq: (p) => product(p, p),
      '+': add,
      '-': (p, q) => add(p, q, -1),
      '*': product,
    })
  } catch {
    return null
  }
  const scale = poly.get(2 * stride)
  if (!scale || !Number.isFinite(scale)) return null
  poly.delete(2 * stride)
  const indices = [...poly].filter(([, v]) => v !== 0).map(([i]) => i)
  const k = Math.floor(Math.min(...indices) / 2)
  if (!indices.length || k < 1 || indices.some((i) => i >= stride || i > 2 * k + 1)) return null
  const b = -(poly.get(2 * k) ?? 0) / scale,
    c = -(poly.get(2 * k + 1) ?? 0) / scale
  if (b < 0 || !Number.isFinite(b + c) || (!b && !c)) return null
  return { k, b, c }
}
export function strictTransform({ k, b, c }: Lift, j: number): Expr {
  let power: Expr = { op: 'num', n: 1 }
  for (let i = j; i < k; i++) power = { op: '*', l: power, r: { op: 'sq', l: { op: 'x' } } }
  const linear: Expr = {
    op: '+',
    l: { op: 'num', n: b },
    r: { op: '*', l: { op: 'num', n: c }, r: { op: 'x' } },
  }
  return { op: '-', l: { op: 'sq', l: { op: 'y' } }, r: { op: '*', l: power, r: linear } }
}
// Store a single lifted path. Every intermediate chart and the original
// plane read the same ordered samples, including the exact exceptional hits.
export function project(p: Point, lift: Lift, j = 0): Point {
  return { x: p.x, y: p.y * p.x ** (lift.k - j) }
}
export function follow(lift: Lift, seed: Point, view: Box, maxStep: number, budget = 2500) {
  const { k, b, c } = lift
  if (Math.abs(seed.x) < 1e-8) return null
  const v = seed.y / seed.x ** k
  // On a parabola use v as local parameter, even at the vertical tangent.
  // On a pair of lines the sign of v labels the analytic branch.
  const branch = Math.sign(v) * Math.sqrt(b)
  if (!c && !branch) return null
  const t0 = c ? v : seed.x
  const events = c ? (b ? [-Math.sqrt(b), Math.sqrt(b)] : [0]) : [0]
  const at = (t: number): Point =>
    c ? { x: events.includes(t) ? 0 : (t * t - b) / c, y: t } : { x: t, y: branch }
  const start = at(t0)
  const outside = (p: Point) => Math.max(Math.abs(p.x - view.x), Math.abs(p.y - view.y)) > view.h + 1e-11
  if (
    !Number.isFinite(t0) ||
    distance(project(start, lift), seed) > 1e-5 * view.h ||
    outside(project(start, lift))
  )
    return null
  function walk(sign: number) {
    let t = t0,
      h = maxStep
    const points: Point[] = [start]
    for (let i = 0; i < budget; i++) {
      const prev = points.at(-1)!,
        p = project(prev, lift)
      let next = t + sign * h
      for (const e of events) if ((e - t) * sign > 0 && (next - e) * sign > 0) next = e
      // Refine in every chart, so the blow-down near a cusp is sampled
      // even when its first derivative vanishes.
      let accept = true
      for (let j = 0; j <= k; j++) {
        const u = project(prev, lift, j),
          w = project(at(next), lift, j)
        const mid = project(at((next + t) / 2), lift, j)
        if (
          distance(u, w) > maxStep ||
          distance(mid, { x: (u.x + w.x) / 2, y: (u.y + w.y) / 2 }) > maxStep * 0.012
        )
          accept = false
      }
      if (!accept) {
        if (h < 1e-12) break
        h /= 2
        continue
      }
      if (outside(project(at(next), lift))) {
        let lo = t,
          hi = next
        for (let r = 0; r < 45; r++) {
          const m = (lo + hi) / 2
          if (outside(project(at(m), lift))) hi = m
          else lo = m
        }
        if (distance(project(at(lo), lift), p) > 1e-10) points.push(at(lo))
        return { points, status: 'edge' }
      }
      points.push(at(next))
      t = next
      h = Math.min(maxStep, h * 1.3)
    }
    return { points, status: 'step limit' }
  }
  return { left: walk(-1), right: walk(1) }
}
