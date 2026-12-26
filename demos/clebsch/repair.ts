import { connectivity, meshEdits } from 'kit/mesh'
import { triangleMesh } from 'kit/mesh-fields'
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
  const work = meshEdits(
    connectivity(
      triangleMesh({
        x: Float64Array.from(raw.points.flat()),
        faces: new Uint32Array(raw.faces.flat()),
      }),
    ),
  )
  const { connectivity: C } = work
  const p = (i: number): V => [...work.position(i)]
  const move = (i: number, q: V) => work.move(i, q as [number, number, number])
  const order = raw.points.map((_, i) => i)
  const quality = (a: V, b: V, c: V) => score(pair, a, b, c)
  // Halfedges along the outside of each boundary loop, in order.
  function rims() {
    return C.loops().map(loop => {
      const tails = loop.reverse()
      return tails.map((v, i) => C.find(v, tails[(i + 1) % tails.length]!)!)
    })
  }
  function fan(i: number, q: V, skip = -1) {
    let min = 1
    for (const k of C.fan(i)) {
      const b = C.head(k),
        c = C.opposite(k)
      if (c === undefined || b === skip || c === skip) continue
      min = Math.min(min, quality(q, p(b), p(c)))
    }
    return min
  }
  function shorten(k: number) {
    const a = C.tail(k),
      b = C.head(k)
    if (dist2(p(a), p(b)) >= (0.68 * h) ** 2) return false
    const mid = project(pair, mean([p(a), p(b)]))
    let best = 0,
      choice: V | undefined
    for (const q of [mid, p(a), p(b)]) {
      const s = Math.min(fan(a, q, b), fan(b, q, a))
      if (s > best) {
        best = s
        choice = q
      }
    }
    if (!choice || !C.contractible(k)) return false
    const { vertex, moved } = work.contract(k)
    if (moved) order[moved.to] = order[moved.from]!
    order.pop()
    move(vertex, choice)
    return true
  }
  function relax(i: number) {
    const rim = C.onBoundary(i),
      around = C.fan(i)
    // On the rim the first halfedge runs outside, and so does the twin of the last.
    const ends = rim ? [around[0]!, around.at(-1)!] : around
    const neighbors = ends.map(k => p(C.head(k)))
    const q = project(pair, mean([p(i), mean(neighbors)]), rim)
    if (!rim && pair[1](q as Point)[0] >= 0) return
    if (fan(i, q) >= Math.min(0.55, fan(i, p(i)))) move(i, q)
  }
  for (let pass = 0; pass < 5; pass++) {
    // A contraction can relocate any edge. Revisit skipped slots next pass.
    for (let k = 0; k < 2 * C.edges; k++) if (C.face(k) === undefined) shorten(k)
    for (const loop of rims())
      for (const k of loop) {
        const i = C.head(k),
          j = C.tail(k),
          a = p(i),
          b = p(j),
          c = p(C.opposite(C.twin(k))!)
        if (dist2(a, b) <= (1.4 * h) ** 2) continue
        const q = project(pair, mean([a, b]))
        if (quality(a, q, c) > 0 && quality(q, b, c) > 0) {
          order.push(Math.max(order[i]!, order[j]!))
          move(work.split(k), q)
        }
      }
    const band = new Set<number>()
    for (const loop of rims())
      for (const k of loop) {
        const i = C.tail(k)
        for (const j of C.fan(i)) band.add(C.head(j))
      }
    for (const i of band) relax(i)
    for (const i of band)
      for (const k of C.fan(i)) {
        const u = C.opposite(k),
          v = C.opposite(C.twin(k))
        if (u === undefined || v === undefined || (C.onBoundary(u) && C.onBoundary(v))) continue
        const a = p(C.tail(k)),
          b = p(C.head(k)),
          c = p(u),
          d = p(v)
        const before = Math.min(quality(a, b, c), quality(b, a, d))
        if (Math.min(quality(c, d, b), quality(d, c, a)) > before + 0.01 && C.flippable(k))
          work.flip(k)
      }
  }
  const { faces: f } = work.finish().mesh.geometry(),
    faces: Raw['faces'] = []
  for (let i = 0; i < f.length; i += 3) faces.push([f[i]!, f[i + 1]!, f[i + 2]!])
  const rank = (f: number[]) => Math.max(...f.map(i => order[i]!))
  faces.sort((a, b) => rank(a) - rank(b))
  return { points: order.map((_, i) => p(i)), faces }
}
