import { Topology } from '../half-edge/topology.ts'
import { assemble, type Mesh } from '../ddg/mesh.ts'
import { cg } from '../ddg/fields.ts'

type Form = Float64Array
export type Period = [number, number]
// A primal tree fixes the gauge. A disjoint dual tree gives one integral
// face-closed cochain for each of the two remaining edges.
export function generators(m: Topology) {
  if (m.boundary.length || m.chi !== 0) throw Error('Expected a closed genus-one surface')
  const used = new Uint8Array(m.E),
    parent = new Int32Array(m.V).fill(-1),
    vertices = [0]
  parent[0] = -2
  for (const i of vertices) {
    let h = m.outgoing[i]!
    do {
      const j = m.head(h)
      if (parent[j] === -1) {
        parent[j] = h
        used[h >> 1] = 1
        vertices.push(j)
      }
      h = m.rotate(h)
    } while (h !== m.outgoing[i])
  }
  const back = new Int32Array(m.F).fill(-1),
    faces = [0]
  back[0] = -2
  for (const f of faces) {
    let h = m.first[f]!
    do {
      const g = m.face[h ^ 1]!
      if (!used[h >> 1] && back[g] === -1) {
        used[h >> 1] = 1
        back[g] = h ^ 1
        faces.push(g)
      }
      h = m.next[h]!
    } while (h !== m.first[f])
  }
  const rest: number[] = []
  used.forEach((v, i) => {
    if (!v) rest.push(i)
  })
  if (rest.length !== 2 || vertices.length !== m.V || faces.length !== m.F)
    throw Error('Incomplete spanning trees')
  const forms = rest.map((e) => {
    const z = new Float64Array(m.H)
    z[2 * e] = 1
    z[2 * e + 1] = -1
    // Eliminate closure defects from leaves up to the dual root.
    for (let j = faces.length - 1; j > 0; j--) {
      const h = back[faces[j]!]!
      z[h] = -z[m.next[h]!]! - z[m.prev[h]!]!
      z[h ^ 1] = -z[h]!
    }
    return z
  })
  return { forms, rest }
}

// Reduce to the modular domain while tracking the inverse integer basis
// change on the coordinates. For τ' = τ − k use u' = u + k v.
export function reducePeriod([re, im]: readonly [number, number]) {
  if (!(im > 0 && Number.isFinite(re + im))) throw Error('Degenerate period')
  let a = 1,
    b = 0,
    c = 0,
    d = 1
  for (let j = 0; j < 64; j++) {
    const k = Math.floor(re + 0.5)
    re -= k
    a += k * c
    b += k * d
    const r = re * re + im * im
    if (r >= 1 - 1e-13) return { tau: [re, im] as Period, a, b, c, d }
    ;[re, im] = [-re / r, im / r]
    ;[a, b, c, d] = [c, d, -a, -b]
  }
  throw Error('Lattice reduction failed')
}

export function harmonicProjection(mesh: Mesh, m: Topology) {
  const s = assemble(mesh)
  // Accumulate cotangents in half-edge order. The two mesh builders
  // enumerate edges differently.
  const weights = new Float64Array(m.E)
  const edgeIndex = new Map<number, number>()
  const key = (a: number, b: number) => Math.min(a, b) * m.V + Math.max(a, b)
  for (let h = 0; h < m.H; h += 2) edgeIndex.set(key(m.tail[h]!, m.head(h)), h >> 1)
  s.weights.forEach((w, i) => (weights[edgeIndex.get(key(s.ends[2 * i]!, s.ends[2 * i + 1]!))!] = w))
  function project(z: Form) {
    const rhs = new Float64Array(m.V)
    weights.forEach((w, e) => {
      const h = 2 * e,
        t = w * z[h]!
      rhs[m.tail[h]!]! += t
      rhs[m.head(h)]! -= t
    })
    // Add a single pin. Summing all rows forces x[0]=0.
    const diag = s.diagonal.slice()
    diag[0]! += 1
    const { x, error } = cg(
      (v, out) => {
        s.stiffness(v, out)
        out[0]! += v[0]!
      },
      diag,
      rhs,
      1e-11,
      3000,
    )
    if (!(error < 1e-8)) throw Error('Unresolved harmonic solve')
    const h = z.map((v, i) => v + x[m.head(i)]! - x[m.tail[i]!]!)
    return { x, h, error }
  }
  return { weights, project }
}

export function harmonicForms(mesh: Mesh) {
  const m = new Topology(mesh.x.length / 3, mesh.faces)
  const { forms, rest } = generators(m)
  const { weights, project } = harmonicProjection(mesh, m)
  const first = project(forms[0]!),
    second = project(forms[1]!)
  const alpha = first.h,
    beta = second.h
  let degree = 0,
    closure = 0
  for (const h of m.first) {
    const k = m.next[h]!,
      l = m.prev[h]!
    degree += (alpha[h]! * beta[k]! - beta[h]! * alpha[k]!) / 2
    for (const z of [alpha, beta]) closure = Math.max(closure, Math.abs(z[h]! + z[k]! + z[l]!))
  }
  if (Math.abs(Math.abs(degree) - 1) > 1e-7) throw Error('Periods are not primitive')
  const sign = Math.sign(degree)
  let A = 0,
    B = 0,
    C = 0
  weights.forEach((w, e) => {
    const u = alpha[2 * e]!,
      v = sign * beta[2 * e]!
    A += w * u * u
    B += w * u * v
    C += w * v * v
  })
  const divergence = (z: Form) => {
    const r = new Float64Array(m.V)
    for (let h = 0; h < m.H; h++) r[m.tail[h]!]! += weights[h >> 1]! * z[h]!
    return r.reduce((max, x) => Math.max(max, Math.abs(x)), 0)
  }
  const defect = Math.max(divergence(alpha), divergence(beta))
  return { m, first, second, sign, A, B, C, closure, defect, rest }
}

export function periods(mesh: Mesh) {
  const { m, first, second, sign, A, B, C, closure, defect, rest } = harmonicForms(mesh)
  const alpha = first.h,
    beta = second.h
  // Minimize energy / area for z=u+τv. det G tends to one under refinement.
  const areaFactor = Math.sqrt(A * C - B * B)
  const reduced = reducePeriod([-B / C, areaFactor / C])
  const { a, b, c, d, tau } = reduced
  const coords = new Float64Array(2 * mesh.faces.length)
  let flips = 0
  for (let f = 0; f < m.F; f++) {
    const h = m.first[f]!,
      k = m.prev[h]!,
      i = m.tail[h]!
    const u = first.x[i]!,
      v = second.x[i]! * sign
    const x = a * u + b * v,
      y = c * u + d * v
    const offset = 6 * f
    coords[offset] = x - Math.floor(x)
    coords[offset + 1] = y - Math.floor(y)
    for (const [j, t, dir] of [
      [1, h, 1],
      [2, k, -1],
    ] as const) {
      coords[offset + 2 * j] = coords[offset]! + dir * (a * alpha[t]! + b * sign * beta[t]!)
      coords[offset + 2 * j + 1] = coords[offset + 1]! + dir * (c * alpha[t]! + d * sign * beta[t]!)
    }
    const du = coords[offset + 2]! - coords[offset]!,
      dv = coords[offset + 3]! - coords[offset + 1]!
    const eu = coords[offset + 4]! - coords[offset]!,
      ev = coords[offset + 5]! - coords[offset + 1]!
    if (du * ev - dv * eu <= 0) flips++
  }
  return {
    coords,
    tau,
    flips,
    closure,
    defect,
    areaFactor,
    residual: Math.max(first.error, second.error),
    rest,
  }
}
