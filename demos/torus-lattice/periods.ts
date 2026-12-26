import { connectivity, edgeWeights, harmonicForm, meshMetric, type Connectivity } from 'kit/mesh'
import type { TriangleMesh } from 'kit/mesh-fields'
import { requireComplete } from 'kit/math/problems'

// A form gives edge e its integral along halfedge 2e.
type Form = Float64Array
export type Period = [number, number]
export const along = (z: Form, h: number) => (h & 1 ? -1 : 1) * z[h >> 1]!

// A primal tree fixes the gauge. A disjoint dual tree gives one integral
// closed form for each of the two remaining edges.
export function generators(C: Connectivity) {
  if (C.loops().length || C.euler !== 0) throw Error('Expected a closed genus-one surface')
  const used = new Uint8Array(C.edges)
  const reached = new Set([0])
  for (const i of reached)
    for (const h of C.fan(i)) {
      if (reached.has(C.head(h))) continue
      reached.add(C.head(h))
      used[h >> 1] = 1
    }
  // The halfedge of each triangle that leads back to the root of the dual tree.
  const back = new Map<number, number>()
  const faces = [0]
  for (const f of faces)
    for (const h of [0, 1, 2].map(k => C.side(f, k))) {
      const g = C.face(C.twin(h))!
      if (used[h >> 1] || g === 0 || back.has(g)) continue
      used[h >> 1] = 1
      back.set(g, C.twin(h))
      faces.push(g)
    }
  const rest = Array.from(used.keys()).filter(e => !used[e])
  if (rest.length !== 2 || reached.size !== C.vertices || faces.length !== C.triangles)
    throw Error('Incomplete spanning trees')
  const forms = rest.map(e => {
    const z = new Float64Array(C.edges)
    z[e] = 1
    // Eliminate closure defects from leaves up to the dual root.
    for (let j = faces.length - 1; j > 0; j--) {
      const h = back.get(faces[j]!)!
      z[h >> 1] = 0
      const sum = along(z, C.next(h)) + along(z, C.previous(h))
      z[h >> 1] = h & 1 ? sum : -sum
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

// The harmonic form in the class of z, with its potential zero at vertex 0.
export function project(g: ReturnType<typeof meshMetric>, z: Form) {
  const run = harmonicForm(g, z)
  const { form, potential } = requireComplete(run)
  const origin = potential.at(0)
  return {
    form,
    potential: potential.coefficients().map(x => x - origin),
    error: run.report.residual,
  }
}

export function harmonicForms(mesh: TriangleMesh) {
  const C = connectivity(mesh)
  const { forms, rest } = generators(C)
  const g = meshMetric(mesh)
  const weights = edgeWeights(g)
  const first = project(g, forms[0]!),
    second = project(g, forms[1]!)
  const alpha = first.form,
    beta = second.form
  let degree = 0,
    closure = 0
  for (let f = 0; f < C.triangles; f++) {
    const [h, k, l] = [0, 1, 2].map(j => C.side(f, j)) as [number, number, number]
    degree += (along(alpha, h) * along(beta, k) - along(beta, h) * along(alpha, k)) / 2
    for (const z of [alpha, beta])
      closure = Math.max(closure, Math.abs(along(z, h) + along(z, k) + along(z, l)))
  }
  if (Math.abs(Math.abs(degree) - 1) > 1e-7) throw Error('Periods are not primitive')
  const sign = Math.sign(degree)
  const pairing = (u: Form, v: Form) => weights.reduce((sum, w, e) => sum + w * u[e]! * v[e]!, 0)
  const A = pairing(alpha, alpha),
    B = sign * pairing(alpha, beta),
    D = pairing(beta, beta)
  let defect = 0
  for (const z of [alpha, beta])
    for (let i = 0; i < C.vertices; i++)
      defect = Math.max(
        defect,
        Math.abs(C.fan(i).reduce((sum, h) => sum + weights[h >> 1]! * along(z, h), 0)),
      )
  return { C, first, second, sign, A, B, D, closure, defect, rest }
}

export function periods(mesh: TriangleMesh) {
  const { C, first, second, sign, A, B, D, closure, defect, rest } = harmonicForms(mesh)
  const alpha = first.form,
    beta = second.form
  // Minimize energy / area for z=u+τv. det G tends to one under refinement.
  const areaFactor = Math.sqrt(A * D - B * B)
  const reduced = reducePeriod([-B / D, areaFactor / D])
  const { a, b, c, d, tau } = reduced
  const coords = new Float64Array(6 * mesh.triangles)
  let flips = 0
  for (let f = 0; f < C.triangles; f++) {
    const h = C.side(f, 0),
      k = C.side(f, 2),
      i = C.tail(h)
    const u = first.potential[i]!,
      v = second.potential[i]! * sign
    const x = a * u + b * v,
      y = c * u + d * v
    const offset = 6 * f
    coords[offset] = x - Math.floor(x)
    coords[offset + 1] = y - Math.floor(y)
    for (const [j, p, q] of [
      [1, along(alpha, h), sign * along(beta, h)],
      [2, -along(alpha, k), -sign * along(beta, k)],
    ] as const) {
      coords[offset + 2 * j] = coords[offset]! + (a * p + b * q)
      coords[offset + 2 * j + 1] = coords[offset + 1]! + (c * p + d * q)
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
