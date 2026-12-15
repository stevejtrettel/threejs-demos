import { dot, shift, type V } from '../atlas/solve.ts'
import { orthogonal } from '../_shared/equations/rows.ts'
import type { Face } from '../atlas/mesh.ts'
import { Topology } from '../half-edge/topology.ts'
import { atlas, radius, equation, type Raw } from './cubic.ts'
import { grid, cross } from './grid.ts'

function rim(a: V, b: V) {
  const d = shift(b, a, -1)
  const u = dot(a, d),
    v = dot(d, d)
  let p = shift(a, d, (Math.sqrt(u * u + v * (radius ** 2 - dot(a, a))) - u) / v)
  for (let k = 0; k < 10; k++) {
    const rows = orthogonal([...equation(p), [(dot(p, p) - radius ** 2) / 2, p]])
    if (!rows) break
    if (rows.every(([f]) => Math.abs(f) < 1e-13)) return p
    for (const [f, w] of rows) p = shift(p, w, -f)
  }
  throw Error('Rim correction failed')
}
export function clip(raw: Raw): Raw {
  const points: V[] = [],
    faces: Face[] = [],
    ids = new Map<number, number>()
  const n = raw.points.length
  function vertex(i: number, j = i) {
    const key = i * n + j
    const known = ids.get(key)
    if (known !== undefined) return known
    const p = raw.points[i]!
    ids.set(key, points.length)
    return points.push(i === j ? p : rim(p, raw.points[j]!)) - 1
  }
  const inside = raw.points.map((p) => dot(p, p) < radius ** 2)
  // Reveal triangles only once all their samples have been discovered.
  raw.faces.sort((a, b) => Math.max(...a) - Math.max(...b))
  for (const f of raw.faces) {
    const poly: number[] = []
    for (let k = 0; k < 3; k++) {
      const i = f[k]!,
        j = f[(k + 1) % 3]!
      if (inside[i]) poly.push(vertex(i))
      if (inside[i] !== inside[j]) poly.push(inside[i] ? vertex(i, j) : vertex(j, i))
    }
    if (poly.length >= 3) faces.push([poly[0]!, poly[1]!, poly[2]!])
    if (poly.length === 4) faces.push([poly[0]!, poly[2]!, poly[3]!])
  }
  return { points, faces }
}
export function solve(method: number, res: number) {
  const start = performance.now()
  const { points, faces } = clip(method === 0 ? atlas(res) : grid(res))
  const indices = new Uint32Array(faces.flat())
  const mesh = new Topology(points.length, indices)
  const loops = Array.from(mesh.boundary, (h) => Array.from(mesh.cycle(h), (k) => mesh.tail[k]!))
  let rimError = 0
  for (const loop of loops)
    for (const i of loop) rimError = Math.max(rimError, Math.abs(Math.hypot(...points[i]!) - radius))
  let components = 0
  const seen = new Uint8Array(mesh.V)
  for (let i = 0; i < mesh.V; i++)
    if (!seen[i]) {
      components++
      const stack = [i]
      seen[i] = 1
      while (stack.length)
        for (const h of mesh.ring(stack.pop()!)) {
          const j = mesh.head(h)
          if (!seen[j]) {
            seen[j] = 1
            stack.push(j)
          }
        }
    }
  let area = 0,
    error = 0,
    negative = 0,
    poor = 0
  for (const [i, j, k] of faces) {
    const a = points[i]!,
      b = points[j]!,
      c = points[k]!
    const u = shift(b, a, -1),
      v = shift(c, a, -1),
      w = shift(c, b, -1)
    const normal = cross(u, v),
      weight = Math.hypot(...normal) / 2
    const [f, g] = equation(shift(a, shift(u, v), 1 / 3))[0]!
    if (dot(normal, g) < 0) negative++
    const quality = (4 * Math.sqrt(3) * weight) / (dot(u, u) + dot(v, v) + dot(w, w))
    if (quality < 0.3) poor++
    area += weight
    error += (weight * f * f) / dot(g, g)
  }
  return {
    x: new Float64Array(points.flat()),
    faces: indices,
    loops,
    components,
    chi: mesh.chi,
    rimError,
    area,
    rms: Math.sqrt(error / area),
    poor: poor / mesh.F,
    flipped: negative,
    ms: performance.now() - start,
  }
}
