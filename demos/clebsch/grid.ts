import { dot, shift, dist2, type V } from '../atlas/solve.ts'
import type { Face } from '../atlas/mesh.ts'
import { field, radius, type Raw } from './cubic.ts'

export function cross([x = 0, y = 0, z = 0]: V, [u = 0, v = 0, w = 0]: V) {
  return [y * w - z * v, z * u - x * w, x * v - y * u]
}
// Each permutation of coordinate steps gives one tetrahedron along
// the body diagonal. Adjacent cubes induce identical face diagonals.
export function grid(n: number): Raw {
  const m = n + 1,
    size = m ** 3,
    step = (2 * radius) / (n - 2)
  const coord = (i: number) => (i - n / 2) * step
  const point = (i: number) => [
    coord(i % m),
    coord(Math.floor(i / m) % m),
    coord(Math.floor(i / (m * m))),
  ]
  const values = new Float64Array(size)
  for (let i = 0; i < size; i++)
    values[i] = field(coord(i % m), coord(Math.floor(i / m) % m), coord(Math.floor(i / (m * m))))
  const points: V[] = [],
    faces: Face[] = [],
    cache = new Map<number, number>()
  function root(i: number, j: number) {
    const key = values[j] === 0 ? j * size + j : Math.min(i, j) * size + Math.max(i, j)
    const known = cache.get(key)
    if (known !== undefined) return known
    const a = point(i),
      b = point(j),
      d = shift(b, a, -1)
    let lo = 0,
      hi = 1
    if (values[j] !== 0)
      for (let k = 0; k < 44; k++) {
        const t = (lo + hi) / 2
        if (field(a[0]! + t * d[0]!, a[1]! + t * d[1]!, a[2]! + t * d[2]!) < 0) lo = t
        else hi = t
      }
    cache.set(key, points.length)
    return points.push(shift(a, d, hi)) - 1
  }
  function cut(ids: number[]) {
    const neg = ids.filter((i) => values[i]! < 0)
    if (!neg.length || neg.length === 4) return
    const pos = ids.filter((i) => values[i]! >= 0)
    const towards = shift(point(pos[0]!), point(neg[0]!), -1)
    function emit(a: number, b: number, c: number) {
      if (a === b || a === c || b === c) return
      const u = shift(points[b]!, points[a]!, -1),
        v = shift(points[c]!, points[a]!, -1)
      faces.push(dot(cross(u, v), towards) > 0 ? [a, b, c] : [a, c, b])
    }
    if (neg.length === 2) {
      const [a, b, c, d] = [
        root(neg[0]!, pos[0]!),
        root(neg[0]!, pos[1]!),
        root(neg[1]!, pos[1]!),
        root(neg[1]!, pos[0]!),
      ] as const
      if (dist2(points[a]!, points[c]!) < dist2(points[b]!, points[d]!)) {
        emit(a, b, c)
        emit(a, c, d)
      } else {
        emit(a, b, d)
        emit(b, c, d)
      }
    } else {
      const tri = neg.flatMap((i) => pos.map((j) => root(i, j)))
      emit(tri[0]!, tri[1]!, tri[2]!)
    }
  }
  const axes = [1, m, m * m],
    diagonal = 1 + m + m * m
  for (let z = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = x + m * (y + m * z)
        const sign = values[i]! < 0
        if (
          values[i + diagonal]! < 0 === sign &&
          axes.every((a) => values[i + a]! < 0 === sign && values[i + diagonal - a]! < 0 === sign)
        )
          continue
        for (const a of axes)
          for (const b of axes) if (a !== b) cut([i, i + a, i + diagonal - b, i + diagonal])
      }
  return { points, faces }
}
