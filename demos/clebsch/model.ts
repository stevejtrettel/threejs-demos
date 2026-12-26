import { dot, shift, type V } from '../atlas/solve.ts'
import { boundaryFirst, project } from './boundary.ts'
import { curvature, sizing } from './curvature.ts'
import { gyroid, gyroidCurvature, shell } from './gyroid.ts'
import { repair } from './repair.ts'
import type { Pair, V as Point } from '../intersection/trace.ts'
import type { Face } from '../atlas/mesh.ts'
import { connectivity } from 'kit/mesh'
import { triangleMesh } from 'kit/mesh-fields'
import { atlas, radius, field, gradient, equation, type Raw } from './cubic.ts'
import { grid, cross } from './grid.ts'

export const pair: Pair = [
  (p) => [field(...p), gradient(...p)],
  (p) => [(dot(p, p) - radius ** 2) / 2, p],
]
function rim(a: V, b: V, constraints: Pair) {
  const d = shift(b, a, -1)
  if (constraints !== pair) {
    // Bracket one transverse cut on an edge with opposite endpoint signs.
    let lo = 0,
      hi = 1
    for (let i = 0; i < 45; i++) {
      const t = (lo + hi) / 2
      if (constraints[1](shift(a, d, t) as Point)[0] < 0) lo = t
      else hi = t
    }
    return project(constraints, shift(a, d, hi))
  }
  const u = dot(a, d),
    v = dot(d, d)
  return project(pair, shift(a, d, (Math.sqrt(u * u + v * (radius ** 2 - dot(a, a))) - u) / v))
}
export function clip(raw: Raw, constraints: Pair = pair): Raw {
  const points: V[] = [],
    faces: Face[] = [],
    ids = new Map<number, number>()
  const n = raw.points.length
  const values = raw.points.map((p) => constraints[1](p as Point)[0])
  function vertex(i: number, j = i) {
    // All incoming cuts at a level vertex must use the same index.
    if (values[j] === 0) i = j
    const key = i * n + j
    const known = ids.get(key)
    if (known !== undefined) return known
    const p = raw.points[i]!
    ids.set(key, points.length)
    return points.push(i === j ? p : rim(p, raw.points[j]!, constraints)) - 1
  }
  const inside = values.map((v) => v < 0)
  // Reveal triangles only once all their samples have been discovered.
  const ordered = raw.faces.slice().sort((a, b) => Math.max(...a) - Math.max(...b))
  for (const f of ordered) {
    const poly: number[] = []
    for (let k = 0; k < 3; k++) {
      const i = f[k]!,
        j = f[(k + 1) % 3]!
      if (inside[i]) poly.push(vertex(i))
      if (inside[i] !== inside[j]) poly.push(inside[i] ? vertex(i, j) : vertex(j, i))
    }
    if (poly.length === 4 && new Set(poly).size === 3) poly.splice(0, 4, ...new Set(poly))
    if (poly.length >= 3) faces.push([poly[0]!, poly[1]!, poly[2]!])
    if (poly.length === 4) faces.push([poly[0]!, poly[2]!, poly[3]!])
  }
  return { points, faces }
}
export function solve(method: number, res: number) {
  const start = performance.now()
  const closed = method >= 5
  const system = closed ? gyroid : equation
  const raw = closed
    ? shell(res, method === 5)
    : method >= 3
      ? boundaryFirst(pair, [-0.14, -0.155, -1.18], res, method === 4 ? sizing(res) : undefined)
      : clip(method === 1 ? grid(res) : atlas(res))
  const { points, faces } = method === 2 ? repair(pair, raw, res) : raw
  if (method >= 3) faces.sort((a, b) => Math.max(...a) - Math.max(...b))
  const indices = new Uint32Array(faces.flat())
  const x = new Float64Array(points.flat())
  const C = connectivity(triangleMesh({ x, faces: indices }))
  const loops = C.loops()
  let rimError = 0
  for (const loop of loops)
    for (const i of loop) rimError = Math.max(rimError, Math.abs(Math.hypot(...points[i]!) - radius))
  let chordError = 0,
    shortest = Infinity,
    longest = 0
  for (const loop of loops)
    for (const [j, i] of loop.entries()) {
      const a = points[i]!,
        b = points[loop[(j + 1) % loop.length]!]!
      const l = Math.hypot(...shift(a, b, -1))
      shortest = Math.min(shortest, l)
      longest = Math.max(longest, l)
      const mid = shift(a, shift(b, a, -1), 0.5)
      chordError = Math.max(chordError, Math.hypot(...shift(mid, project(pair, mid), -1)))
    }
  let components = 0
  const seen = new Set<number>()
  for (let i = 0; i < C.vertices; i++) {
    if (seen.has(i)) continue
    components++
    const reached = new Set([i])
    for (const j of reached) for (const h of C.fan(j)) reached.add(C.head(h))
    for (const j of reached) seen.add(j)
  }
  const scores = new Float32Array(faces.length)
  const errors = new Float32Array(faces.length)
  // A centroid can sit exactly on a saddle while its edges depart from it.
  const edgeErrors = new Float64Array(C.edges)
  for (let i = 0; i < C.edges; i++) {
    const a = points[C.tail(2 * i)]!,
      b = points[C.head(2 * i)]!
    const [f, g] = system(shift(a, shift(b, a, -1), 0.5))[0]!
    edgeErrors[i] = Math.abs(f) / Math.sqrt(dot(g, g))
  }
  let worst = 0
  let area = 0,
    error = 0,
    negative = 0,
    poor = 0
  for (const [index, [i, j, k]] of faces.entries()) {
    const a = points[i]!,
      b = points[j]!,
      c = points[k]!
    const u = shift(b, a, -1),
      v = shift(c, a, -1),
      w = shift(c, b, -1)
    const normal = cross(u, v),
      weight = Math.hypot(...normal) / 2
    const [f, g] = system(shift(a, shift(u, v), 1 / 3))[0]!
    if (dot(normal, g) < 0) negative++
    const quality = (4 * Math.sqrt(3) * weight) / (dot(u, u) + dot(v, v) + dot(w, w))
    const d = Math.abs(f) / Math.sqrt(dot(g, g))
    const peak = Math.max(d, ...[0, 1, 2].map((k) => edgeErrors[C.side(index, k) >> 1]!))
    worst = Math.max(worst, peak)
    errors[index] = peak
    scores[index] = quality
    if (quality < 0.3) poor++
    area += weight
    error += (weight * f * f) / dot(g, g)
  }
  return {
    x,
    faces: indices,
    scores,
    worst,
    errors,
    curvature: Float32Array.from(points, closed ? gyroidCurvature : curvature),
    loops,
    components,
    chi: C.euler,
    rimError,
    chordError,
    shortest,
    longest,
    area,
    rms: Math.sqrt(error / area),
    poor: poor / C.triangles,
    flipped: negative,
    ms: performance.now() - start,
  }
}
