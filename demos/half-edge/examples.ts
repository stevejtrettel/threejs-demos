import { sphere, torus, type Mesh } from '../ddg/mesh.ts'
import { Topology, twin } from './topology.ts'

export function example(shape: number): Mesh {
  if (shape === 1) return torus(8)
  if (shape === 2) return sphere(1)
  const x: number[] = [],
    faces: number[] = []
  const n = 16,
    k = 8
  const id = (i: number, j: number) => i * k + (j % k)
  for (let i = 0; i <= n; i++)
    for (let j = 0; j < k; j++) {
      const u = -0.56 + (5.25 * i) / n,
        v = (2 * Math.PI * j) / k
      const a = 0.9 + 0.38 * Math.cos(v)
      if (shape === 0) x.push(a * Math.cos(u), a * Math.sin(u), 0.38 * Math.sin(v))
      else x.push((i / n - 0.5) * 2.25, 0.53 * Math.cos(v), 0.53 * Math.sin(v))
      if (i < n) {
        const p = id(i, j),
          q = id(i + 1, j),
          r = id(i + 1, j + 1),
          s = id(i, j + 1)
        if (shape === 0) faces.push(p, q, r, p, r, s)
        else faces.push(p, r, q, p, s, r)
      }
    }
  return { x: Float64Array.from(x), faces: Uint32Array.from(faces) }
}

// A local embedding policy, separate from the combinatorial operations.
// Reject a flattened or reversed replacement. No global collision test.
export function edit(data: Mesh, m: Topology, h: number, op: string) {
  const { x } = data
  const a = m.tail[h]!,
    b = m.head(h)
  function normal(i: number, j: number, k: number) {
    const u = x[3 * j]! - x[3 * i]!,
      v = x[3 * j + 1]! - x[3 * i + 1]!,
      w = x[3 * j + 2]! - x[3 * i + 2]!
    const p = x[3 * k]! - x[3 * i]!,
      q = x[3 * k + 1]! - x[3 * i + 1]!,
      r = x[3 * k + 2]! - x[3 * i + 2]!
    return [v * r - w * q, w * p - u * r, u * q - v * p]
  }
  function guard(u: number[], v: number[]) {
    if (!(u.reduce((s, x, i) => s + x * v[i]!, 0) > 1e-10 * Math.hypot(...u) ** 2))
      throw Error('Would flatten or reverse a nearby face.')
  }
  if (op === 'flip') {
    if (!m.exterior(h) && !m.exterior(twin(h))) {
      const c = m.tail[m.prev[h]!]!,
        d = m.tail[m.prev[twin(h)]!]!
      const left = normal(a, b, c),
        right = normal(b, a, d)
      for (const n of [normal(c, d, b), normal(d, c, a)]) {
        guard(left, n)
        guard(right, n)
      }
    }
    m.flip(h)
    return { m, x, h }
  }
  if (op === 'split') {
    const y = new Float64Array(x.length + 3)
    y.set(x)
    for (let k = 0; k < 3; k++) y[x.length + k] = 0.5 * (x[3 * a + k]! + x[3 * b + k]!)
    const { vertex } = m.split(h)
    return { m, x: y, h: m.find(a, vertex) }
  }
  if (op !== 'collapse') throw Error('Unknown edit')
  for (const k of m.ring(a)) {
    if (m.exterior(k)) continue
    const i = m.head(k),
      j = m.tail[m.prev[k]!]!
    if (i !== b && j !== b) guard(normal(a, i, j), normal(b, i, j))
  }
  const change = m.contract(h)
  const y = x.slice(0, 3 * m.V)
  if (change.vertex)
    y.set(x.subarray(3 * change.vertex.from, 3 * change.vertex.from + 3), 3 * change.vertex.to)
  return { m, x: y, h: m.outgoing[change.survivor]! }
}
