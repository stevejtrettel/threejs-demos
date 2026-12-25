import { frame } from '../harmonic-map/model.ts'
import { connectivity } from 'kit/mesh'
import type { TriangleMesh } from 'kit/mesh-fields'
import { point } from '../ddg/mesh.ts'
import type { compute } from '../genus-two/model.ts'
import { type P, add, mul, abs, scale, neg } from './hyperbolic.ts'
type V = [number, number, number]
const cross = (a: P, b: P) => a[0] * b[1] - b[0] * a[1]
const sub = (a: P, b: P) => add(a, neg(b))
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const normal = (a: V) => a.map((x) => x / Math.sqrt(dot(a, a))) as V
const I: P = [0, 1]
function sphere(a: P, b: P): V {
  const c = mul(a, [b[0], -b[1]]),
    d = abs(a) ** 2,
    e = abs(b) ** 2
  return [(2 * c[0]) / (d + e), (2 * c[1]) / (d + e), (d - e) / (d + e)]
}
export const affine = (v: V): P => [v[0] / (1 - v[2]), v[1] / (1 - v[2])]
export const fixed = [-1.35, -0.93, -0.31, 0.31, 0.93, 1.35]
type Periods = Pick<ReturnType<typeof compute>, 'X' | 'Y' | 'coords'>
export function basis({ mesh: surface, X, Y, coords }: Periods & { mesh: TriangleMesh }) {
  const top = connectivity(surface)
  const mesh = surface.geometry()
  const N: P[] = [],
    D: P[] = [],
    values: V[] = Array.from({ length: top.vertices }, () => [0, 0, 0])
  let anti = 0,
    energy = 0
  for (let f = 0; f < top.triangles; f++) {
    const { l, d, h } = frame(mesh, f)
    const index = top.side(f, 0),
      edges = [index, top.next(index), top.previous(index)]
    function omega(i: number, k: number): P {
      const j = 12 * f + 4 * k
      const a = coords[j + 2]!,
        b = coords[j + 3]!
      return [coords[j + i]! + a * X[i]![0]! + b * X[i]![1]!, a * Y[i]![0]! + b * Y[i]![1]!]
    }
    const coeff: P[] = []
    for (const sign of [1, -1]) {
      const z = edges.map((_, k) => add(omega(0, k), scale(mul(I, omega(1, k)), sign)))
      const dx = scale(sub(z[1]!, z[0]!), 1 / l),
        dy = scale(sub(sub(z[2]!, z[0]!), scale(dx, d)), 1 / h)
      const c = scale(sub(dx, mul(I, dy)), 0.5)
      coeff.push(c)
      anti += (l * h * abs(add(dx, mul(I, dy))) ** 2) / 4
      energy += l * h * abs(c) ** 2
      edges.forEach((e, k) => ((sign === 1 ? N : D)[e] = sub(z[(k + 1) % 3]!, z[k]!)))
    }
    // The common phase from rotating the tangent frame cancels on CP¹.
    const v = sphere(coeff[0]!, coeff[1]!)
    for (const e of edges) {
      const a = values[top.tail(e)]!
      for (let k = 0; k < 3; k++) a[k]! += l * h * v[k]!
    }
  }
  const map = values.map(normal)
  const branch = fixed.map((x) => {
    let best = Infinity,
      id = 0
    for (let i = 0; i < top.vertices; i++) {
      const [a, b, c] = point(mesh.x, i),
        r = Math.hypot(x - a, b, c)
      if (r < best) {
        best = r
        id = i
      }
    }
    return affine(map[id]!)
  })
  return { top, N, D, map, branch, cr: Math.sqrt(anti / energy), mesh, surface }
}
export type Basis = ReturnType<typeof basis>
export function fiber({ top, map, mesh }: Basis, t: P) {
  const axis = sphere(t, [1, 0])
  const e = normal(Math.abs(axis[0]) < 0.8 ? [0, axis[2], -axis[1]] : [-axis[2], 0, axis[0]])
  const b: V = [
    axis[1] * e[2] - axis[2] * e[1],
    axis[2] * e[0] - axis[0] * e[2],
    axis[0] * e[1] - axis[1] * e[0],
  ]
  const p = map.map((v): P => [dot(v, e), dot(v, b)])
  const hits: { position: V; sign: number }[] = []
  for (let f = 0; f < top.triangles; f++) {
    const h = top.side(f, 0)
    const ids = [top.tail(h), top.head(h), top.tail(top.previous(h))]
    const [a, c, d] = ids.map((i) => p[i]!) as [P, P, P]
    const w = [cross(c, d), cross(d, a), cross(a, c)]
    const sum = w[0]! + w[1]! + w[2]!
    if (!sum || w.some((x) => x / sum < 0)) continue
    if (ids.reduce((s, i, k) => s + (w[k]! / sum) * dot(axis, map[i]!), 0) <= 0) continue
    const position = [0, 1, 2].map((j) =>
      ids.reduce((s, i, k) => s + (w[k]! / sum) * mesh.x[3 * i + j]!, 0),
    ) as V
    // Our stereographic convention reverses the outward sphere orientation.
    hits.push({ position, sign: -Math.sign(sum) })
  }
  return hits
}
export function developFlat({ top: t, N, D, mesh }: Basis, target: P) {
  const step = N.map((n, h) => scale(sub(n, mul(target, D[h]!)), 1 / Math.sqrt(1 + abs(target) ** 2)))
  const z: P[] = [],
    seen = new Set([0]),
    queue = [t.side(0, 0)]
  z[queue[0]!] = [0, 0]
  const density = new Float64Array(t.vertices),
    mass = new Float64Array(t.vertices)
  let flipped = 0
  const angles = new Float64Array(t.vertices),
    bad = new Set<number>()
  for (const h of queue) {
    const j = t.next(h),
      k = t.previous(h)
    z[j] = add(z[h]!, step[h]!)
    z[k] = sub(z[h]!, step[k]!)
    const area = cross(step[h]!, step[j]!)
    const frame0 = frame(mesh, t.face(h)!)
    if (area <= 0) flipped++
    for (const e of [h, j, k]) {
      const i = t.tail(e),
        a = step[e]!,
        b = neg(step[t.previous(e)]!)
      if (area <= 0) bad.add(i)
      angles[i]! += Math.atan2(cross(a, b), a[0] * b[0] + a[1] * b[1])
      density[i]! += Math.abs(area)
      mass[i]! += frame0.h * frame0.l
      const f = t.face(e ^ 1)!
      if (seen.has(f)) continue
      seen.add(f)
      queue.push(e ^ 1)
      z[e ^ 1] = z[t.next(e)]!
    }
  }
  const cones: number[] = []
  angles.forEach((x, i) => {
    if (!bad.has(i) && x > 3 * Math.PI) cones.push(i)
  })
  return { z, step, flipped, cones, scale: density.map((x, i) => Math.sqrt(x / mass[i]!)) }
}
export type Flat = ReturnType<typeof developFlat>
export function trace(
  { top: t, mesh }: Basis,
  { z, step }: Flat,
  h: number,
  start: P,
  theta: number,
  limit: number,
) {
  const dir: P = [Math.cos(theta), Math.sin(theta)]
  const points: V[] = [],
    segments: [P, P][] = [],
    faces: number[] = []
  let travel = 0,
    p = start,
    stop = 'step limit'
  for (let n = 0; n < 3000; n++) {
    const j = t.next(h),
      k = t.previous(h)
    if (cross(step[h]!, step[j]!) <= 0) {
      stop = 'fold'
      break
    }
    let dist = Infinity,
      exit = -1
    for (const e of [h, j, k]) {
      if (n && e === h) continue
      const det = cross(dir, step[e]!)
      if (det <= 1e-14) continue
      const d = cross(sub(z[e]!, p), step[e]!) / det
      if (d > 1e-12 && d < dist) {
        dist = d
        exit = e
      }
    }
    if (exit < 0) {
      stop = 'singularity'
      break
    }
    const q = add(p, scale(dir, Math.min(dist, limit - travel)))
    const embed = (v: P): V => {
      const a = sub(v, z[h]!),
        b = step[h]!,
        c = neg(step[k]!),
        w = cross(a, c) / cross(b, c),
        u = cross(b, a) / cross(b, c)
      return [0, 1, 2].map(
        (i) =>
          (1 - w - u) * mesh.x[3 * t.tail(h) + i]! +
          w * mesh.x[3 * t.tail(j) + i]! +
          u * mesh.x[3 * t.tail(k) + i]!,
      ) as V
    }
    if (!points.length) points.push(embed(p))
    points.push(embed(q))
    segments.push([p, q])
    faces.push(t.face(h)!)
    travel += abs(sub(p, q))
    if (travel >= limit - 1e-10) {
      stop = 'length'
      break
    }
    if (Math.min(abs(sub(q, z[exit]!)), abs(sub(q, z[t.next(exit)]!))) < 1e-10) {
      stop = 'vertex'
      break
    }
    h = exit ^ 1
    p = add(z[h]!, sub(q, z[t.next(exit)]!))
  }
  return { points, segments, faces, travel, stop }
}
// Search a finite set of lifts obtained along a dual spanning tree.
// Accept a candidate only after tracing it back to the intended endpoint.
export function connection(b: Basis, flat: Flat) {
  const { top: t } = b,
    { step, z, cones } = flat
  if (cones.length !== 2 || flat.flipped) return
  const source = cones[0]!,
    target = cones[1]!
  const offsets: P[] = [],
    queue: number[] = [],
    ends: P[] = []
  for (let h = 0; h < 2 * t.edges; h++)
    if (t.tail(h) === source) {
      offsets[t.face(h)!] = neg(z[h]!)
      queue.push(h)
    }
  const starts = queue.slice()
  for (const h of queue) {
    const offset = offsets[t.face(h)!]!
    for (const e of [h, t.next(h), t.previous(h)]) {
      if (t.tail(e) === target) ends.push(add(offset, z[e]!))
      const f = t.face(e ^ 1)!
      if (offsets[f]) continue
      offsets[f] = add(offset, sub(z[t.next(e)]!, z[e ^ 1]!))
      queue.push(e ^ 1)
    }
  }
  for (const d of ends.sort((a, b) => abs(a) - abs(b)))
    for (const h of starts) {
      if (cross(step[h]!, d) <= 0 || cross(d, neg(step[t.previous(h)]!)) <= 0) continue
      const path = trace(b, flat, h, z[h]!, Math.atan2(d[1], d[0]), abs(d))
      const end = path.points.at(-1),
        goal = point(b.mesh.x, target)
      if (path.stop === 'length' && end && Math.hypot(...end.map((x, i) => x - goal[i]!)) < 1e-7)
        return path
    }
}
