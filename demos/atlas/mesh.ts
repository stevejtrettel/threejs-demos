import { dot, shift, dist2, correct, type Chart, type System, type V } from './solve.ts'
export type Face = [number, number, number]
// Restricted Delaunay test. Look for a small empty ambient ball whose
// center lies on the solution surface and touches these three sites.
function center(system: System, p: V, u: V, v: V) {
  const a = dot(u, u),
    b = dot(v, v),
    c = dot(u, v),
    det = a * b - c * c
  if (det < 0.01 * a * b) return null
  const guess = shift(shift(p, u, (b * (a - c)) / (2 * det)), v, (a * (b - c)) / (2 * det))
  return correct(system, guess, [u, v])
}
export function triangulate(system: System, charts: Chart[], h: number) {
  const faces: Face[] = []
  const dual: V[] = []
  const max = 2.25 * h
  for (let i = 0; i < charts.length; i++) {
    const {
      p,
      frame: [e, f],
    } = charts[i]!
    const near: number[] = []
    for (let j = 0; j < charts.length; j++)
      if (i !== j && dist2(p, charts[j]!.p) < max * max) near.push(j)
    for (const j of near) {
      if (j <= i) continue
      const q = charts[j]!.p,
        u = shift(q, p, -1)
      for (const k of near) {
        if (k <= j) continue
        const r = charts[k]!.p
        if (dist2(q, r) > max * max) continue
        const v = shift(r, p, -1)
        // Reject obtuse slivers before evaluating expensive constraints.
        if (dot(u, v) < -0.65 * Math.sqrt(dot(u, u) * dot(v, v))) continue
        const o = center(system, p, u, v)
        if (!o) continue
        const radius = dist2(p, o)
        if (
          radius > (max * max) / 4 ||
          near.some((l) => l !== j && l !== k && dist2(o, charts[l]!.p) < radius - 1e-11)
        )
          continue
        const sign = dot(e, u) * dot(f, v) - dot(e, v) * dot(f, u)
        faces.push(sign > 0 ? [i, j, k] : [i, k, j])
        dual.push(o)
      }
    }
  }
  return { faces, dual }
}
export function topology(n: number, faces: Face[]) {
  const edges = new Map<number, { count: number; sum: number }>()
  const vertices = new Set<number>()
  for (const [a, b, c] of faces) {
    for (const [i, j] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      vertices.add(i)
      const key = Math.min(i, j) * n + Math.max(i, j)
      const entry = edges.get(key) ?? { count: 0, sum: 0 }
      entry.count++
      entry.sum += Math.sign(i - j)
      edges.set(key, entry)
    }
  }
  let open = 0,
    bad = 0
  for (const { count, sum } of edges.values()) {
    if (count === 1) open++
    else if (count !== 2 || sum !== 0) bad++
  }
  return { chi: vertices.size - edges.size + faces.length, open, bad, unused: n - vertices.size }
}
