import type { Point, Box, Field } from './field.ts'
export const distance = (p: Point, q: Point) => Math.hypot(q.x - p.x, q.y - p.y)
const midpoint = (p: Point, q: Point) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 })
export type Cell = Box & { level: number; kind: 'empty' | 'crossing' | 'unknown' }
export function survey(f: Field, view: Box, depth: number, budget = 45000) {
  const leaves: Cell[] = [],
    hits: Point[] = []
  const queue = [{ ...view, level: 0 }]
  let empty = 0,
    unknown = 0,
    crossing = 0,
    limited = false
  for (let i = 0; i < queue.length; i++) {
    const b = queue[i]!,
      { x, y, h, level } = b
    const { lo, hi } = f.range(b)
    if (lo > 0 || hi < 0) {
      empty++
      leaves.push({ ...b, kind: 'empty' })
      continue
    }
    if (level < depth && queue.length + 4 <= budget) {
      for (const dx of [-h / 2, h / 2])
        for (const dy of [-h / 2, h / 2])
          queue.push({ x: x + dx, y: y + dy, h: h / 2, level: level + 1 })
      continue
    }
    if (level < depth) limited = true
    const corners = [
      { x: x - h, y: y - h },
      { x: x + h, y: y - h },
      { x: x + h, y: y + h },
      { x: x - h, y: y + h },
    ]
    const values = corners.map(f.at)
    let changes = 0
    for (let j = 0; j < 4; j++) {
      const next = (j + 1) % 4
      let p = corners[j]!,
        q = corners[next]!
      const v = values[j]!,
        w = values[next]!
      if (v === 0) hits.push(p)
      if (!Number.isFinite(v) || !Number.isFinite(w) || !((v < 0 && w > 0) || (v > 0 && w < 0)))
        continue
      for (let k = 0; k < 15; k++) {
        const m = midpoint(p, q)
        if (f.at(m) < 0 === v < 0) p = m
        else q = m
      }
      hits.push(midpoint(p, q))
      changes++
    }
    if (changes === 2 && level === depth && !values.includes(0)) {
      crossing++
      leaves.push({ ...b, kind: 'crossing' })
    } else {
      unknown++
      leaves.push({ ...b, kind: 'unknown' })
    }
  }
  return { leaves, hits, empty, unknown, crossing, limited }
}

const shift = (p: Point, d: Point, h: number) => ({ x: p.x + h * d.x, y: p.y + h * d.y })
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y
type Differentiable = Pick<Field, 'at' | 'gradient'>
function normal(f: Differentiable, p: Point) {
  const g = f.gradient(p),
    length = Math.hypot(g.x, g.y)
  return length > 0 && Number.isFinite(length) ? { x: g.x / length, y: g.y / length } : null
}
// The seed uses a free normal. During tracing, keep the predictor's
// normal fixed so that correction cannot undo the tangential advance.
export function correct(f: Differentiable, seed: Point, limit: number, axis?: Point) {
  let p = seed
  const points = [p]
  for (let i = 0; i < 28; i++) {
    const g = f.gradient(p),
      v = f.at(p),
      dir = axis ?? normal(f, p)
    if (!dir || !Number.isFinite(v)) break
    const slope = dot(g, dir)
    if (Math.abs(slope) < 0.2 * Math.hypot(g.x, g.y) || !slope) break
    const step = -v / slope
    if (Math.abs(step) < 1e-10) return { p, points }
    const next = shift(p, dir, step)
    if (!(distance(seed, next) <= limit)) break
    p = next
    points.push(p)
  }
  return null
}
export type Step = { from: Point; predict: Point; points: Point[]; p: Point }
type Front = { steps: Step[]; sign: number; h: number; status: string }
export function trace(f: Differentiable, seed: Point, view: Box, maxStep: number, budget = 2500) {
  const start = correct(f, seed, view.h * 0.6)
  if (!start) return null
  const front = (sign: number): Front => ({ steps: [], sign, h: maxStep, status: '' })
  const left = front(-1),
    right = front(1)
  const tip = (s: Front) => s.steps.at(-1)?.p ?? start.p
  const outside = (p: Point) => Math.max(Math.abs(p.x - view.x), Math.abs(p.y - view.y)) > view.h
  if (outside(start.p)) return null
  const floor = view.h * 1e-6
  function advance(s: Front) {
    const from = tip(s),
      n = normal(f, from)
    if (!n) {
      s.status = 'singular'
      return
    }
    const tangent = { x: -s.sign * n.y, y: s.sign * n.x }
    while (s.h >= floor) {
      const predict = shift(from, tangent, s.h)
      const result = correct(f, predict, s.h * 0.16, n)
      const end = result && normal(f, result.p)
      // Probe a neighborhood so a step cannot simply jump across a node
      // with nearly aligned normals on the two sides.
      const g = f.gradient(from),
        length = Math.hypot(g.x, g.y)
      const stable = [n, tangent].every(dir => {
        const z = f.gradient(shift(from, dir, s.h))
        return distance(g, z) < 0.6 * length
      })
      if (!result || !end || dot(n, end) < 0.965 || !stable) {
        s.h /= 2
        continue
      }
      if (outside(result.p)) {
        // Bisect the predictor distance and reproject each trial. Clipping
        // the chord alone would leave the endpoint off the implicit curve.
        let lo = 0,
          hi = s.h
        for (let i = 0; i < 36; i++) {
          const t = (lo + hi) / 2
          const trial = correct(f, shift(from, tangent, t), s.h * 0.16, n)
          if (!trial || outside(trial.p)) hi = t
          else lo = t
        }
        const last = shift(from, tangent, lo)
        const endpoint = correct(f, last, s.h * 0.16, n)
        if (endpoint && lo > 1e-10) s.steps.push({ from, predict: last, ...endpoint })
        s.status = 'edge'
        return
      }
      s.steps.push({ from, predict, ...result })
      s.h = Math.min(maxStep, s.h * 1.35)
      return
    }
    s.status = 'singular or unresolved'
  }
  for (let i = 0; i < budget; i++) {
    for (const s of [left, right]) {
      if (s.status) continue
      advance(s)
      if (s.status || left.status || right.status || left.steps.length + right.steps.length < 5)
        continue
      const p = tip(left),
        q = tip(right),
        np = normal(f, p),
        nq = normal(f, q)
      if (np && nq && dot(np, nq) > 0.96 && distance(p, q) < Math.min(left.h, right.h) * 1.1) {
        const bridge = midpoint(p, q)
        const m = correct(f, bridge, Math.max(floor, distance(p, q) * 0.1))
        if (m) {
          left.status = right.status = 'closed'
          break
        }
      }
    }
    if (left.status && right.status) break
  }
  for (const s of [left, right]) if (!s.status) s.status = 'step limit'
  return { start, left, right }
}
