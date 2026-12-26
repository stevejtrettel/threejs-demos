import { kernels } from 'kit/math/discrete'
import { length, sphere, torus, type Mesh } from '../ddg/mesh.ts'
import type { Vector } from '../laplacian/grid.ts'

type Triple = [number, number, number]
type Point = [number, number]
type Corner = { old: Triple; now: Triple }
type Piece = { source: number; polygon: Corner[] }
type Face = { ids: Triple; pieces: Piece[] }
const basis: Triple[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
]
const mix = (a: Triple, b: Triple, t: number): Triple => [
  a[0] + t * (b[0] - a[0]),
  a[1] + t * (b[1] - a[1]),
  a[2] + t * (b[2] - a[2]),
]
const orient = (a: Point, b: Point, c: Point) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
const blend = (w: Triple, ids: Triple, v: Vector) =>
  w[0] * v[ids[0]]! + w[1] * v[ids[1]]! + w[2] * v[ids[2]]!
const sum = (v: Triple) => v[0] + v[1] + v[2]
function determinant(a: Triple, b: Triple, c: Triple) {
  return (b[1] - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (b[2] - a[2])
}

// Clip a convex piece against the new diagonal. Both barycentric charts
// are affine on each piece, including on edges produced by previous flips.
function repartition(old: Face[], ids: Triple, pos: Map<number, Point>): Face {
  const [a, b, c] = ids.map(i => pos.get(i)!) as [Point, Point, Point]
  const twice = orient(a, b, c)
  const pieces: Piece[] = []
  for (const f of old) {
    const coords = f.ids.map(i => pos.get(i)!)
    for (const piece of f.pieces) {
      const mapped = piece.polygon.map(({ old, now }) => {
        const xy: Point = [0, 0]
        for (let k = 0; k < 3; k++)
          for (let j = 0; j < 2; j++) xy[j] = xy[j]! + now[k]! * coords[k]![j]!
        const w: Triple = [
          orient(b, c, xy) / twice,
          orient(c, a, xy) / twice,
          orient(a, b, xy) / twice,
        ]
        if (Math.abs(w[2]) < 1e-13) w[2] = 0
        return { old, now: w }
      })
      const polygon: Corner[] = []
      for (let i = 0; i < mapped.length; i++) {
        const p = mapped[i]!,
          q = mapped[(i + 1) % mapped.length]!
        const u = p.now[2],
          v = q.now[2]
        if (u >= 0) polygon.push(p)
        if (u * v < 0) {
          const t = u / (u - v)
          polygon.push({ old: mix(p.old, q.old, t), now: mix(p.now, q.now, t) })
        }
      }
      if (polygon.length >= 3) pieces.push({ source: piece.source, polygon })
    }
  }
  return { ids, pieces }
}

export function example(shape: number, fold = Math.atan2(0.4, 0.42)) {
  if (shape === 0) {
    const y = 0.58 * Math.cos(fold),
      z = 0.29 * Math.sin(fold)
    return {
      x: new Float64Array([0, -1, -z, 0, 1, -z, -y, 0, z, y, 0, z]),
      faces: new Uint32Array([0, 1, 2, 1, 0, 3]),
    }
  }
  const mesh = shape === 1 ? torus(12) : sphere(2)
  for (let i = 0; i < mesh.x.length; i += 3) {
    const x = mesh.x[i]!,
      y = mesh.x[i + 1]!,
      z = mesh.x[i + 2]!
    if (shape === 1) {
      const angle = 0.58 * z + 0.09 * Math.sin(4 * Math.atan2(y, x))
      mesh.x[i] = x * Math.cos(angle) - y * Math.sin(angle)
      mesh.x[i + 1] = x * Math.sin(angle) + y * Math.cos(angle)
    } else {
      mesh.x[i] = 1.24 * x + 0.32 * y
      mesh.x[i + 1] = 0.85 * y + 0.2 * z
      mesh.x[i + 2] = 0.63 * z
    }
  }
  return mesh
}

export function field(mesh: Mesh) {
  const x = mesh.x
  if (x.length === 12) return new Float64Array([0.15, 0.35, 0.8, 0.95])
  return Float64Array.from(
    { length: x.length / 3 },
    (_, i) =>
      0.5 + 0.45 * Math.cos(5 * x[3 * i]! + 2 * x[3 * i + 1]!) * Math.cos(7 * x[3 * i + 2]!),
  )
}

export class Intrinsic {
  mesh: Mesh
  n: number
  faces: Face[] = []
  source: Triple[] = []
  lengths = new Map<number, number>()
  private directed = new Map<number, number>()
  constructor(mesh: Mesh) {
    this.mesh = mesh
    this.n = mesh.x.length / 3
    if (!Number.isInteger(this.n) || !mesh.faces.length || mesh.faces.length % 3)
      throw Error('Invalid mesh')
    for (let i = 0; i < mesh.faces.length; i += 3) {
      const ids = Array.from(mesh.faces.subarray(i, i + 3)) as Triple
      if (new Set(ids).size !== 3 || Math.max(...ids) >= this.n) throw Error('Invalid face')
      this.source.push(ids)
      for (let j = 0; j < 3; j++) {
        const a = ids[j]!,
          b = ids[(j + 1) % 3]!
        this.lengths.set(this.key(a, b), length(mesh.x, a, b))
      }
      this.triangle(...ids)
      this.install(i / 3, {
        ids,
        pieces: [{ source: i / 3, polygon: basis.map(w => ({ old: w, now: w })) }],
      })
    }
  }
  key(i: number, j: number) {
    return Math.min(i, j) * this.n + Math.max(i, j)
  }
  edge(i: number, j: number) {
    return this.lengths.get(this.key(i, j))!
  }
  private install(index: number, f: Face) {
    this.faces[index] = f
    for (let k = 0; k < 3; k++) {
      const key = f.ids[k]! * this.n + f.ids[(k + 1) % 3]!
      if (this.directed.has(key)) throw Error('Duplicate oriented edge')
      this.directed.set(key, index)
    }
  }
  // Unfold (i,j,k) onto the upper half plane, using only lengths.
  triangle(i: number, j: number, k: number) {
    const base = this.edge(i, j),
      u = this.edge(i, k),
      v = this.edge(j, k)
    const x = (base * base + u * u - v * v) / (2 * base)
    const y = Math.sqrt((u - x) * (u + x))
    if (!(y > 1e-12 * Math.max(base, u, v))) throw Error('Degenerate intrinsic triangle')
    return { x, y, area: 0.5 * base * y, cot: (y * y + x * (x - base)) / (base * y) }
  }
  inspect(key: number) {
    const a = Math.floor(key / this.n),
      b = key % this.n
    const i = this.directed.get(a * this.n + b),
      j = this.directed.get(b * this.n + a)
    if (i === undefined || j === undefined) return
    const left = this.faces[i]!,
      right = this.faces[j]!
    const opposite = (f: Face) => f.ids.find(k => k !== a && k !== b)!
    const c = opposite(left),
      d = opposite(right)
    const L = this.triangle(a, b, c),
      D = this.triangle(a, b, d)
    const base = this.edge(a, b)
    const cross = (L.x * D.y + D.x * L.y) / (L.y + D.y)
    const diagonal = Math.hypot(L.x - D.x, L.y + D.y)
    const legal =
      cross > 1e-12 * base && cross < base * (1 - 1e-12) && !this.lengths.has(this.key(c, d))
    return { a, b, c, d, i, j, L, D, base, diagonal, cross, legal, weight: (L.cot + D.cot) / 2 }
  }
  flip(key: number) {
    const e = this.inspect(key)
    if (!e?.legal) throw Error('Boundary, nonconvex or duplicate diagonal')
    const { a, b, c, d, i, j, L, D, base, diagonal } = e
    const pos = new Map<number, Point>([
      [a, [0, 0]],
      [b, [base, 0]],
      [c, [L.x, L.y]],
      [d, [D.x, -D.y]],
    ])
    const pair = [this.faces[i]!, this.faces[j]!]
    const left = repartition(pair, [c, d, b], pos),
      right = repartition(pair, [d, c, a], pos)
    for (const f of pair)
      for (let k = 0; k < 3; k++) this.directed.delete(f.ids[k]! * this.n + f.ids[(k + 1) % 3]!)
    this.lengths.delete(key)
    this.lengths.set(this.key(c, d), diagonal)
    this.install(i, left)
    this.install(j, right)
    return e
  }
  // A changed pair invalidates only the four adjacent edge tests.
  delaunay(limit = Infinity) {
    const queue = new Set(this.lengths.keys())
    let flips = 0
    while (queue.size && flips < limit) {
      const key = queue.values().next().value!
      queue.delete(key)
      const e = this.inspect(key)
      if (!e?.legal || e.weight >= -1e-12) continue
      this.flip(key)
      for (const u of [e.a, e.b]) for (const v of [e.c, e.d]) queue.add(this.key(u, v))
      if (++flips > 100 * this.faces.length) throw Error('Flip budget exhausted')
    }
    return flips
  }
  stats(values: Vector) {
    let area = 0,
      minAngle = 180,
      energy = 0,
      negative = 0,
      blocked = 0
    const angles = new Float64Array(this.n)
    for (const { ids } of this.faces) {
      for (let k = 0; k < 3; k++) {
        const a = ids[k]!,
          b = ids[(k + 1) % 3]!,
          c = ids[(k + 2) % 3]!
        const t = this.triangle(a, b, c)
        const angle = Math.atan2(1, t.cot)
        angles[c] = angles[c]! + angle
        minAngle = Math.min(minAngle, (angle * 180) / Math.PI)
        energy += 0.5 * t.cot * (values[a]! - values[b]!) ** 2
        if (!k) area += t.area
      }
    }
    for (const key of this.lengths.keys()) {
      const e = this.inspect(key)
      if (e && e.weight < -1e-12) {
        negative++
        if (!e.legal) blocked++
      }
    }
    return { area, minAngle, negative, blocked, angles, energy }
  }
  // Fan-triangulate the common subdivision. Its integration measure is
  // the intrinsic area scaled by the barycentric Jacobian.
  *overlay() {
    for (const { ids, pieces } of this.faces) {
      const area = this.triangle(...ids).area
      for (const { polygon, source } of pieces) {
        for (let k = 1; k + 1 < polygon.length; k++) {
          const corners = [polygon[0]!, polygon[k]!, polygon[k + 1]!]
          const fraction = determinant(corners[0]!.now, corners[1]!.now, corners[2]!.now)
          if (fraction > 1e-14)
            yield { ids, source: this.source[source]!, corners, area: area * fraction }
        }
      }
    }
  }
}

export function transfer(mesh: Intrinsic, values: Vector) {
  const parts = Array.from(mesh.overlay())
  const rhs = new Float64Array(mesh.n),
    diag = rhs.slice()
  const faces = mesh.faces.map(({ ids }) => ({ ids, area: mesh.triangle(...ids).area }))
  for (const { ids, area } of faces) for (const i of ids) diag[i] = diag[i]! + area / 6
  // Exact integral of two affine functions on a subtriangle.
  for (const { corners, source, ids, area } of parts) {
    const f = corners.map(p => blend(p.old, source, values)) as Triple
    for (let k = 0; k < 3; k++) {
      const i = ids[k]!
      for (let j = 0; j < 3; j++)
        rhs[i] = rhs[i]! + (area / 12) * corners[j]!.now[k]! * (sum(f) + f[j]!)
    }
  }
  function mass(x: Vector, y: Vector) {
    y.fill(0)
    for (const { ids, area } of faces) {
      const s = x[ids[0]]! + x[ids[1]]! + x[ids[2]]!
      for (const i of ids) y[i] = y[i]! + (area / 12) * (s + x[i]!)
    }
  }
  const { x: projected, status } = kernels.jacobi(mass, diag).solve(rhs, 1e-12)
  if (status !== 'converged') throw Error('Projection failed')
  function compare(target: Vector) {
    let squared = 0,
      drift = 0
    for (const { corners, source, ids, area } of parts) {
      const d = corners.map(p => blend(p.now, ids, target) - blend(p.old, source, values)) as Triple
      drift += (area * sum(d)) / 3
      squared += (area / 12) * (sum(d) ** 2 + d[0] ** 2 + d[1] ** 2 + d[2] ** 2)
    }
    return { error: Math.sqrt(squared), drift }
  }
  return { projected, compare, parts }
}
