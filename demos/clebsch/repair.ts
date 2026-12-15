import { Topology, twin } from '../half-edge/topology.ts'
import { dot, shift, dist2, type V } from '../atlas/solve.ts'
import type { Pair, V as Point } from '../intersection/trace.ts'
import type { Raw } from './cubic.ts'
import { project } from './boundary.ts'
import { cross } from './grid.ts'

const mean = (points: V[]) => points.reduce((s, p) => shift(s, p, 1 / points.length), [0, 0, 0])
// Negative scores reject triangles facing against the reference differential.
export function score(pair: Pair, a: V, b: V, c: V) {
  const n = cross(shift(b, a, -1), shift(c, a, -1))
  const g = pair[0](mean([a, b, c]) as Point)[1]
  return dot(g, n) > 0
    ? (2 * Math.sqrt(3) * Math.hypot(...n)) / (dist2(a, b) + dist2(a, c) + dist2(b, c))
    : -1
}
export function repair(pair: Pair, raw: Raw, h: number): Raw {
  const p = raw.points.slice(),
    m = new Topology(p.length, new Uint32Array(raw.faces.flat()))
  const order = p.map((_, i) => i)
  const quality = (a: V, b: V, c: V) => score(pair, a, b, c)
  const opposite = (k: number) => m.tail[m.prev[k]!]!
  function fan(i: number, q: V, skip = -1) {
    let min = 1
    for (const k of m.ring(i)) {
      if (m.exterior(k)) continue
      const b = m.head(k),
        c = opposite(k)
      if (b !== skip && c !== skip) min = Math.min(min, quality(q, p[b]!, p[c]!))
    }
    return min
  }
  function shorten(k: number) {
    const a = m.tail[k]!,
      b = m.head(k)
    if (dist2(p[a]!, p[b]!) >= (0.68 * h) ** 2) return false
    const mid = project(pair, mean([p[a]!, p[b]!]))
    let best = 0,
      choice: V | undefined
    for (const q of [mid, p[a]!, p[b]!]) {
      const s = Math.min(fan(a, q, b), fan(b, q, a))
      if (s > best) {
        best = s
        choice = q
      }
    }
    if (!choice) return false
    try {
      const change = m.contract(k)
      if (change.vertex) {
        p[change.vertex.to] = p[change.vertex.from]!
        order[change.vertex.to] = order[change.vertex.from]!
      }
      order.pop()
      p.pop()
      p[change.survivor] = choice
      return true
    } catch (e) {
      if (e instanceof Error && e.message.startsWith('Link')) return false
      throw e
    }
  }
  function relax(i: number) {
    const rim = m.onBoundary(i),
      k = m.outgoing[i]!
    const neighbors = rim
      ? [p[m.head(k)]!, p[opposite(k)]!]
      : Array.from(m.ring(i), (j) => p[m.head(j)]!)
    const q = project(pair, mean([p[i]!, mean(neighbors)]), rim)
    if (!rim && pair[1](q as Point)[0] >= 0) return
    if (fan(i, q) >= Math.min(0.55, fan(i, p[i]!))) p[i] = q
  }
  for (let pass = 0; pass < 5; pass++) {
    // A contraction can relocate any edge. Revisit skipped slots next pass.
    for (let k = 0; k < m.H; k++) if (m.exterior(k)) shorten(k)
    for (const start of m.boundary)
      for (const k of Array.from(m.cycle(start))) {
        const a = p[m.head(k)]!,
          b = p[m.tail[k]!]!,
          c = p[opposite(twin(k))]!
        if (dist2(a, b) <= (1.4 * h) ** 2) continue
        const q = project(pair, mean([a, b]))
        if (quality(a, q, c) > 0 && quality(q, b, c) > 0) {
          order.push(Math.max(order[m.head(k)]!, order[m.tail[k]!]!))
          m.split(k)
          p.push(q)
        }
      }
    const band = new Set<number>()
    for (const start of m.boundary)
      for (const k of m.cycle(start)) {
        const i = m.tail[k]!
        for (const j of m.ring(i)) band.add(m.head(j))
      }
    for (const i of band) relax(i)
    for (const i of band)
      for (const k of Array.from(m.ring(i))) {
        const t = twin(k)
        if (m.exterior(k) || m.exterior(t)) continue
        const a = p[m.tail[k]!]!,
          b = p[m.head(k)]!,
          u = opposite(k),
          v = opposite(t)
        if (m.onBoundary(u) && m.onBoundary(v)) continue
        const c = p[u]!,
          d = p[v]!
        const before = Math.min(quality(a, b, c), quality(b, a, d))
        if (Math.min(quality(c, d, b), quality(d, c, a)) > before + 0.01 && m.find(u, v) < 0) m.flip(k)
      }
  }
  m.validate()
  const f = m.indices(),
    faces: Raw['faces'] = []
  for (let i = 0; i < f.length; i += 3) faces.push([f[i]!, f[i + 1]!, f[i + 2]!])
  const rank = (f: number[]) => Math.max(...f.map((i) => order[i]!))
  faces.sort((a, b) => rank(a) - rank(b))
  return { points: p, faces }
}
