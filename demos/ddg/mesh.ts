import type { Vector, Apply } from '../laplacian/grid.ts'
export type Mesh = { x: Vector; faces: Uint32Array }
type V = [number, number, number]
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const inner = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const unit = (a: V): V => {
  const l = Math.hypot(...a)
  return [a[0] / l, a[1] / l, a[2] / l]
}
export function sphere(level: number): Mesh {
  const p: V[] = [],
    phi = (1 + Math.sqrt(5)) / 2
  for (const a of [-1, 1])
    for (const b of [-phi, phi]) p.push(unit([0, a, b]), unit([a, b, 0]), unit([b, 0, a]))
  let f: V[] = []
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < i; j++)
      for (let k = 0; k < j; k++) {
        const a = p[i]!,
          b = p[j]!,
          c = p[k]!
        if (Math.min(inner(a, b), inner(b, c), inner(c, a)) > 0)
          f.push(inner(a, cross(b, c)) > 0 ? [i, j, k] : [i, k, j])
      }
  for (let l = 0; l < level; l++) {
    const mids = new Map<string, number>()
    function mid(i: number, j: number) {
      const key = i < j ? i + ',' + j : j + ',' + i
      if (!mids.has(key)) {
        const a = p[i]!,
          b = p[j]!
        mids.set(key, p.length)
        p.push(unit([a[0] + b[0], a[1] + b[1], a[2] + b[2]]))
      }
      return mids.get(key)!
    }
    const next: V[] = []
    for (const [i, j, k] of f) {
      const a = mid(i, j),
        b = mid(j, k),
        c = mid(k, i)
      next.push([i, a, c], [a, j, b], [c, b, k], [a, b, c])
    }
    f = next
  }
  return { x: Float64Array.from(p.flat()), faces: Uint32Array.from(f.flat()) }
}
export function torus(n: number): Mesh {
  const points: number[] = [],
    faces: number[] = []
  const id = (i: number, j: number) => (j % n) * 2 * n + (i % (2 * n))
  for (let j = 0; j < n; j++)
    for (let i = 0; i < 2 * n; i++) {
      const u = (Math.PI * i) / n,
        v = (2 * Math.PI * j) / n,
        r = 0.9 + 0.38 * Math.cos(v)
      points.push(r * Math.cos(u), r * Math.sin(u), 0.38 * Math.sin(v))
      const a = id(i, j),
        b = id(i + 1, j),
        c = id(i + 1, j + 1),
        d = id(i, j + 1)
      faces.push(a, b, c, a, c, d)
    }
  return { x: Float64Array.from(points), faces: Uint32Array.from(faces) }
}
export function point(x: Vector, i: number): V {
  return [x[3 * i]!, x[3 * i + 1]!, x[3 * i + 2]!]
}
export function length(x: Vector, i: number, j: number) {
  return Math.hypot(...sub(point(x, i), point(x, j)))
}

// Closed, oriented, connected triangle meshes. Face gradients live in R³.
// The weak adjoint includes face areas but no inverse vertex mass.
export function assemble(mesh: Mesh) {
  const { x, faces: f } = mesh,
    n = x.length / 3
  if (n < 4 || !Number.isInteger(n) || !f.length || f.length % 3 || !x.every(Number.isFinite))
    throw Error('Invalid mesh buffers')
  const mass = new Float64Array(n),
    mixed = new Float64Array(n),
    defect = new Float64Array(n).fill(2 * Math.PI)
  const areas = new Float64Array(f.length / 3),
    grad = new Float64Array(3 * f.length)
  const diagonal = new Float64Array(n)
  const edges = new Map<number, { i: number; j: number; w: number; count: number }>()
  const links = Array.from({ length: n }, () => new Map<number, number>())
  const parent = Array.from({ length: n }, (_, i) => i)
  function root(i: number): number {
    while (i !== parent[i]) {
      parent[i] = parent[parent[i]!]!
      i = parent[i]!
    }
    return i
  }
  for (let t = 0; t < f.length; t += 3) {
    const ids = [f[t]!, f[t + 1]!, f[t + 2]!]
    if (ids.some((i) => i >= n)) throw Error('Invalid index')
    const p = ids.map((i) => point(x, i))
    const normal = cross(sub(p[1]!, p[0]!), sub(p[2]!, p[0]!)),
      twice = Math.hypot(...normal)
    if (
      !(
        twice >
        1e-13 * Math.max(...p.map((a, i) => inner(sub(a, p[(i + 1) % 3]!), sub(a, p[(i + 1) % 3]!))))
      )
    )
      throw Error('Degenerate face')
    areas[t / 3] = twice / 2
    // Mixed Voronoi areas (Meyer et al.). Each edge contributes a
    // circumcentric wedge to both endpoints unless the face is obtuse.
    const dots = p.map((a, r) => inner(sub(p[(r + 1) % 3]!, a), sub(p[(r + 2) % 3]!, a)))
    const obtuse = dots.findIndex((d) => d < 0)
    for (let r = 0; r < 3; r++) {
      const s = (r + 1) % 3,
        u = (r + 2) % 3,
        k = ids[r]!,
        i = ids[s]!,
        j = ids[u]!
      links[k]!.set(i, j)
      const b = p[s]!,
        c = p[u]!,
        d = dots[r]!
      if (obtuse >= 0) mixed[k] = mixed[k]! + twice / (r === obtuse ? 4 : 8)
      else {
        const edge = sub(c, b)
        const wedge = (inner(edge, edge) * d) / (8 * twice)
        mixed[i] = mixed[i]! + wedge
        mixed[j] = mixed[j]! + wedge
      }
      mass[k] = mass[k]! + twice / 6
      defect[k] = defect[k]! - Math.atan2(twice, d)
      const g = cross(normal, sub(c, b))
      for (let l = 0; l < 3; l++) grad[3 * (t + r) + l] = g[l]! / (twice * twice)
      const key = Math.min(i, j) * n + Math.max(i, j),
        w = d / (2 * twice)
      const old = edges.get(key)
      if (old) {
        if (old.count !== 1 || old.i !== j) throw Error('Inconsistent winding or non-manifold edge')
        old.count++
        old.w += w
      } else edges.set(key, { i, j, w, count: 1 })
      parent[root(i)] = root(j)
    }
  }
  if (parent.some((_, i) => root(i) !== root(0))) throw Error('Expected one connected component')
  const ends = new Uint32Array(2 * edges.size),
    weights = new Float64Array(edges.size)
  let e = 0,
    total = 0
  for (const { i, j, w, count } of edges.values()) {
    if (count !== 2) throw Error('Boundary edge on closed surface')
    ends[2 * e] = i
    ends[2 * e + 1] = j
    weights[e++] = w
    diagonal[i] = diagonal[i]! + w
    diagonal[j] = diagonal[j]! + w
    total += length(x, i, j)
  }
  // Edge pairing alone misses two sheets joined only at a pinched vertex.
  for (const ring of links) {
    const start = ring.keys().next().value
    if (start === undefined) throw Error('Unused vertex')
    let i = start,
      count = 0
    do {
      i = ring.get(i)!
      count++
    } while (i !== start && count <= ring.size)
    if (count !== ring.size) throw Error('Disconnected vertex link')
  }
  const stiffness: Apply = (v, y) => {
    y.fill(0)
    for (let k = 0; k < weights.length; k++) {
      const i = ends[2 * k]!,
        j = ends[2 * k + 1]!,
        d = weights[k]! * (v[i]! - v[j]!)
      y[i] = y[i]! + d
      y[j] = y[j]! - d
    }
  }
  const consistent: Apply = (v, y) => {
    y.fill(0)
    for (let k = 0; k < f.length; k += 3) {
      const s = v[f[k]!]! + v[f[k + 1]!]! + v[f[k + 2]!]!,
        a = areas[k / 3]! / 12
      for (let l = k; l < k + 3; l++) {
        const i = f[l]!
        y[i] = y[i]! + a * (s + v[i]!)
      }
    }
  }
  function gradient(v: Vector) {
    const y = new Float64Array(f.length)
    for (let k = 0; k < f.length; k++) {
      const base = k - (k % 3)
      for (let l = 0; l < 3; l++) y[base + l] = y[base + l]! + v[f[k]!]! * grad[3 * k + l]!
    }
    return y
  }
  function adjoint(v: Vector) {
    const y = new Float64Array(n)
    for (let k = 0; k < f.length; k++) {
      const i = f[k]!,
        base = k - (k % 3)
      let d = 0
      for (let l = 0; l < 3; l++) d += v[base + l]! * grad[3 * k + l]!
      y[i] = y[i]! + areas[base / 3]! * d
    }
    return y
  }
  const area = mass.reduce((a, b) => a + b)
  return {
    mesh,
    n,
    ends,
    weights,
    areas,
    area,
    mass,
    mixed,
    diagonal,
    defect,
    h: total / e,
    chi: n - e + areas.length,
    stiffness,
    consistent,
    gradient,
    adjoint,
  }
}
export type Surface = ReturnType<typeof assemble>
export function curvature(s: Surface, area = s.mass) {
  const mean = new Float64Array(s.n),
    v = new Float64Array(s.n)
  for (let j = 0; j < 3; j++) {
    s.stiffness(
      v.map((_, i) => s.mesh.x[3 * i + j]!),
      v,
    )
    for (let i = 0; i < v.length; i++) mean[i] = mean[i]! + v[i]! ** 2
  }
  return {
    gaussian: s.defect.map((d, i) => d / area[i]!),
    mean: mean.map((d, i) => Math.sqrt(d) / (2 * area[i]!)),
  }
}
