import { grow, type System } from '../atlas/solve.ts'
import { triangulate } from '../atlas/mesh.ts'
import { point, type Mesh } from '../ddg/mesh.ts'
import { Topology } from '../half-edge/topology.ts'
import { harmonicProjection } from '../torus-lattice/periods.ts'

const R = 1.35,
  S = 0.84,
  d = 0.62,
  r = 0.31
// F = (z − bend xy)² − k A B C / ((B+s)(C+s)).
// The two positive denominators control thickness without adding sheets.
export function equation(bend: number): System {
  return ([x = 0, y = 0, z = 0]) => {
    const A = 1 - (x / R) ** 2 - (y / S) ** 2,
      B = (x + d) ** 2 + y * y - r * r,
      C = (x - d) ** 2 + y * y - r * r
    const s = 0.34,
      k = 0.32,
      w = z - bend * x * y,
      b = B / (B + s),
      c = C / (C + s)
    const grad = (dx: number, dy: number) =>
      -2 * w * bend * (y * dx + x * dy) -
      k *
        (-2 * ((x * dx) / (R * R) + (y * dy) / (S * S)) * b * c +
          2 *
            A *
            s *
            ((((x + d) * dx + y * dy) * c) / (B + s) ** 2 +
              (((x - d) * dx + y * dy) * b) / (C + s) ** 2))
    return [[w * w - k * A * b * c, [grad(1, 0), grad(0, 1), 2 * w]]]
  }
}
export function surface(h: number, bend: number): Mesh {
  const system = equation(bend)
  const { charts, limited } = grow(system, [R, 0, 0], h, 65000)
  if (limited) throw Error('Mesh budget exhausted')
  const { faces } = triangulate(system, charts, h)
  return { x: Float64Array.from(charts.flatMap((c) => c.p)), faces: Uint32Array.from(faces.flat()) }
}

type Mat = number[][]
const matrix = (n: number, fn: (i: number, j: number) => number) =>
  Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => fn(i, j)))
function mul(a: Mat, b: Mat) {
  return matrix(a.length, (i, j) => a[i]!.reduce((s, v, k) => s + v * b[k]![j]!, 0))
}
function inverse(a: Mat) {
  const n = a.length
  const rows = a.map((v, i) => [...v, ...v.map((_, j) => Number(i === j))])
  for (let i = 0; i < n; i++) {
    // Only positive definite matrices are inverted here.
    const pivot = rows[i]![i]!
    if (!(pivot > 1e-13)) throw Error('Degenerate energy matrix')
    rows[i] = rows[i]!.map((x) => x / pivot)
    for (let j = 0; j < n; j++)
      if (i !== j) {
        const f = rows[j]![i]!
        rows[j] = rows[j]!.map((x, k) => x - f * rows[i]![k]!)
      }
  }
  return rows.map((v) => v.slice(n))
}
export function compatible(G: Mat) {
  const J = matrix(4, (i, j) => Number(j === i + 2) - Number(i === j + 2))
  // Newton iteration for the polar factor of J G. Enforce H J H = J.
  let H = G,
    defect = 0
  for (let k = 0; k < 16; k++) {
    const dual = mul(mul(J, inverse(H)), J)
    const err = Math.max(...H.flatMap((row, i) => row.map((v, j) => Math.abs(v + dual[i]![j]!))))
    if (k === 0) defect = err
    if (err < 1e-12) break
    if (k === 15) throw Error('Incompatible Hodge metric')
    H = matrix(4, (i, j) => (H[i]![j]! - dual[i]![j]!) / 2)
  }
  const Y = inverse(matrix(2, (i, j) => H[i + 2]![j + 2]!))
  const X = mul(
    matrix(2, (i, j) => -H[i]![j + 2]!),
    Y,
  )
  return { X, Y, defect, H }
}
export function compute(mesh: Mesh, bend: number) {
  const top = new Topology(mesh.x.length / 3, mesh.faces)
  if (top.chi !== -2 || top.boundary.length) throw Error('Expected a closed genus-two surface')
  const { weights, project } = harmonicProjection(mesh, top)
  // Integral jumps of four circle-valued functions. Each jump can be
  // changed by an exact cochain without affecting the projected periods.
  const seeds = [0, 1, 2, 3].map((i) => {
    const phase = Float64Array.from({ length: top.V }, (_, j) => {
      const [x, y, z] = point(mesh.x, j),
        u = x + (i % 2 ? -d : d)
      return (
        (i < 2 ? Math.atan2(y, u) : Math.atan2(z - bend * x * y, u * u + y * y - r * r - 0.13)) /
        (2 * Math.PI)
      )
    })
    return Float64Array.from(
      { length: top.H },
      (_, h) => -Math.round(phase[top.head(h)]! - phase[top.tail[h]!]!),
    )
  })
  for (const z of seeds)
    for (let h = 0; h < top.H; h += 2) {
      if (z[h]! !== -z[h + 1]!) throw Error('Ambiguous half-turn. Refine the mesh.')
    }
  for (const z of seeds)
    for (const h of top.first) {
      if (z[h]! + z[top.next[h]!]! + z[top.prev[h]!]! !== 0)
        throw Error('Unresolved marking. Refine the mesh.')
    }
  function pair(i: number, j: number) {
    let area = 0
    const u = seeds[i]!,
      v = seeds[j]!
    for (const h of top.first) {
      const k = top.next[h]!
      area += (u[h]! * v[k]! - v[h]! * u[k]!) / 2
    }
    return area
  }
  for (let i = 0; i < 2; i++) if (pair(i, i + 2) < 0) seeds[i + 2] = seeds[i + 2]!.map((x) => -x)
  const pairing = matrix(4, pair)
  if (pairing.some((row, i) => row.some((v, j) => v !== Number(j === i + 2) - Number(i === j + 2))))
    throw Error('Marking failed symplectic check')
  const forms = seeds.map(project)
  const G = matrix(4, (i, j) =>
    weights.reduce((s, w, e) => s + w * forms[i]!.h[2 * e]! * forms[j]!.h[2 * e]!, 0),
  )
  const { X, Y, defect, H } = compatible(G)
  const coords = new Float64Array(mesh.faces.length * 4)
  let closure = 0
  for (let f = 0; f < top.F; f++) {
    const h = top.first[f]!,
      j = top.next[h]!,
      k = top.prev[h]!
    forms.forEach(({ h: z, x }, i) => {
      const p = x[top.tail[h]!]!,
        o = 12 * f + i
      coords[o] = p - Math.floor(p)
      coords[o + 4] = coords[o]! + z[h]!
      coords[o + 8] = coords[o]! - z[k]!
      closure = Math.max(closure, Math.abs(z[h]! + z[j]! + z[k]!))
    })
  }
  return {
    chi: top.chi,
    genus: 1 - top.chi / 2,
    X,
    Y,
    H,
    G,
    defect,
    pairing,
    coords,
    closure,
    residual: Math.max(...forms.map((f) => f.error)),
  }
}
