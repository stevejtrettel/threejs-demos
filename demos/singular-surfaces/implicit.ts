import { add, dot, norm, type Surface, type V } from '../intersection/trace.ts'
import type { Face } from '../atlas/mesh.ts'

// Six compatible tetrahedra about the long diagonal of every grid cube.
// Cache the scalar samples so a level sweep reuses the same field calls.
export function sampled(field: Surface, bound: number, n: number) {
  const w = n + 1,
    stride = w * w,
    step = (2 * bound) / n
  const points: V[] = [],
    values = new Float64Array(w ** 3)
  for (let k = 0; k < w; k++)
    for (let j = 0; j < w; j++)
      for (let i = 0; i < w; i++) {
        const p: V = [i * step - bound, j * step - bound, k * step - bound]
        values[points.length] = field(p)[0]
        points.push(p)
      }
  const offsets = [0, 1, w, w + 1, stride, stride + 1, stride + w, stride + w + 1]
  const belt = [1, 3, 2, 6, 4, 5, 1]
  function extract(level: number) {
    const vertices: V[] = [],
      faces: Face[] = []
    const cache = new Map<number, number>()
    function edge(i: number, j: number) {
      if (i > j) [i, j] = [j, i]
      const fi = values[i]! - level,
        fj = values[j]! - level
      const key = fi === 0 ? i : fj === 0 ? j : (i + 1) * points.length + j
      const prior = cache.get(key)
      if (prior !== undefined) return prior
      const p = points[i]!,
        d = add(points[j]!, p, -1)
      let t = fi === 0 ? 0 : fj === 0 ? 1 : fi / (fi - fj)
      // Safeguard each directional Newton step with the sign bracket.
      let lo = 0,
        hi = 1
      for (let k = 0; k < 8 && t > 0 && t < 1; k++) {
        const [value, g] = field(add(p, d, t))
        const f = value - level
        if (Math.abs(f) < 1e-12) break
        if (f < 0 === fi < 0) lo = t
        else hi = t
        const guess = t - f / dot(g, d)
        t = guess > lo && guess < hi ? guess : (lo + hi) / 2
      }
      const id = vertices.push(add(p, d, t)) - 1
      cache.set(key, id)
      return id
    }
    function face(a: number, b: number, c: number) {
      if (a !== b && b !== c && a !== c) faces.push([a, b, c])
    }
    // Oriented boundary of the part of a tetrahedron below the level.
    function tet(a: number, b: number, c: number, d: number) {
      const mask =
        +(values[a]! < level) +
        2 * +(values[b]! < level) +
        4 * +(values[c]! < level) +
        8 * +(values[d]! < level)
      const tri = (i: number, j: number, k: number, l: number) =>
        face(edge(i, j), edge(i, k), edge(i, l))
      const quad = (i: number, j: number, k: number, l: number) => {
        const x = edge(i, k),
          y = edge(i, l),
          z = edge(j, k),
          t = edge(j, l)
        face(x, y, t)
        face(x, t, z)
      }
      switch (mask) {
        case 1:
          tri(a, b, c, d)
          break
        case 2:
          tri(b, a, d, c)
          break
        case 4:
          tri(c, d, a, b)
          break
        case 8:
          tri(d, c, b, a)
          break
        case 14:
          tri(a, b, d, c)
          break
        case 13:
          tri(b, a, c, d)
          break
        case 11:
          tri(c, d, b, a)
          break
        case 7:
          tri(d, c, a, b)
          break
        case 3:
          quad(a, b, c, d)
          break
        case 5:
          quad(a, c, d, b)
          break
        case 9:
          quad(a, d, b, c)
          break
        case 12:
          quad(c, d, a, b)
          break
        case 10:
          quad(b, d, c, a)
          break
        case 6:
          quad(b, c, a, d)
          break
      }
    }
    for (let k = 0; k < n; k++)
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const base = i + j * w + k * stride
          let low = false,
            high = false
          for (const offset of offsets) {
            if (values[base + offset]! < level) low = true
            else high = true
          }
          if (!low || !high) continue
          for (let m = 0; m < 6; m++)
            tet(base, base + offsets[belt[m]!]!, base + offsets[belt[m + 1]!]!, base + offsets[7]!)
        }
    return { points: vertices, faces }
  }
  return extract
}

// Numerical stationary-point survey. Newton solves ∇F=0 using differences
// of gradient rows. Deduplicate basins reached from the seed grid.
export function survey(field: Surface, bound: number, n = 6) {
  const roots: { p: V; value: number; hessian: V[] }[] = []
  function hessian(p: V) {
    return ([0, 1, 2] as const).map((i) => {
      const e: V = [0, 0, 0]
      e[i] = 1e-5
      const a = field(add(p, e))[1],
        b = field(add(p, e, -1))[1]
      return a.map((x, k) => (x - b[k]!) / 2e-5) as V
    })
  }
  const cross = (a: V, b: V): V => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ]
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++)
      for (let k = 0; k <= n; k++) {
        let p = [i, j, k].map((x) => bound * ((2 * x) / n - 1)) as V
        for (let it = 0; it < 24; it++) {
          const [value, g] = field(p)
          if (norm(g) < 1e-10) {
            if (p.every((x) => Math.abs(x) <= bound) && !roots.some((q) => norm(add(q.p, p, -1)) < 1e-6))
              roots.push({ p, value, hessian: hessian(p) })
            break
          }
          const rows = hessian(p),
            a = rows[0]!,
            b = rows[1]!,
            c = rows[2]!
          const det = dot(a, cross(b, c))
          if (Math.abs(det) < 1e-12) break
          p = add(
            add(add(p, cross(b, c), -g[0] / det), cross(c, a), -g[1] / det),
            cross(a, b),
            -g[2] / det,
          )
        }
      }
  return roots
}

// Centered quadratic model of the critical level. Symmetrize the numerical
// Hessian so the gradient agrees with the quadratic form.
export function tangentCone(root: ReturnType<typeof survey>[number]): Surface {
  const rows = root.hessian.map((row, i) => row.map((x, j) => (x + root.hessian[j]![i]!) / 2) as V)
  return (p) => {
    const d = add(p, root.p, -1)
    const g = rows.map((row) => dot(row, d)) as V
    return [dot(d, g) / 2, g]
  }
}
