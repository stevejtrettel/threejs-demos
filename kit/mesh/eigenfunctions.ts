import { kernels, type Apply, type Vector } from 'kit/math/discrete'
import type { MeshField } from 'kit/mesh-fields'
import { fan, head, onBoundary, type Halfedges } from './halfedges.ts'
import { assembly, type MeshMetric } from './metric.ts'

export interface EigenOptions {
  /** How many positive eigenvalues to find. */
  count: number
  /** Whether functions are free at the boundary (Neumann) or held at zero
   * there (Dirichlet). A closed surface has no boundary to ask about. */
  boundary?: 'free' | 'zero'
  /** Largest residual ‖Ku − λMu‖ / ‖λMu‖ to accept. */
  tolerance?: number
  maxIterations?: number
}

export interface Eigenfunction {
  readonly eigenvalue: number
  readonly field: MeshField
}

/** The lowest positive eigenvalues of −Δ and their eigenfunctions, solving
 * Ku = λMu for the stiffness K and mass M.
 *
 * The functions are orthonormal for `g.inner`. The constants, with eigenvalue
 * 0, are left out. For a repeated eigenvalue the functions are some
 * orthonormal basis of its space, which the mesh chooses. */
export function eigenfunctions(g: MeshMetric, options: EigenOptions) {
  const { count, boundary = 'free', tolerance = 1e-7, maxIterations = 60 } = options
  const { connectivity: H, area, mass, diagonal, stiffness } = assembly(g)
  const n = g.mesh.vertices
  if (boundary !== 'free' && boundary !== 'zero')
    throw new RangeError("Expected 'free' or 'zero' at the boundary")
  if (!Number.isInteger(count) || count < 1) throw new RangeError('Invalid eigenvalue count')
  const held = Uint8Array.from({ length: n }, (_, v) =>
    Number(boundary === 'zero' && onBoundary(H, v)),
  )
  const constants = freePieces(H, held, mass)
  const unknowns = held.reduce((sum, h) => sum + 1 - h, 0) - constants.length
  // A few extra vectors keep a cluster of nearby eigenvalues from stalling.
  const block = Math.min(count + Math.max(3, Math.ceil(count / 4)), unknowns)
  if (count > unknowns) throw new RangeError('Too few vertices for ' + count + ' eigenvalues')

  // With v = √M u the problem becomes symmetric: M^(−1/2) K M^(−1/2) v = λv.
  const root = mass.map(Math.sqrt)
  const scaled = new Float64Array(n)
  /** Keep v zero where it is held, and orthogonal to the constants. */
  function restrict(v: Vector) {
    for (let i = 0; i < n; i++) if (held[i]) v[i] = 0
    for (const { vertices, area } of constants) {
      let mean = 0
      for (const i of vertices) mean += (root[i]! * v[i]!) / area
      for (const i of vertices) v[i]! -= mean * root[i]!
    }
  }
  const symmetric: Apply = (v, out) => {
    for (let i = 0; i < n; i++) scaled[i] = v[i]! / root[i]!
    stiffness(scaled, out)
    for (let i = 0; i < n; i++) out[i] = out[i]! / root[i]!
    restrict(out)
  }

  // Correct residuals by a rough solve with K + σM. This σ is half the first
  // eigenvalue of a round sphere of the same area, so units do not matter.
  const shift = (4 * Math.PI) / area
  const shifted: Apply = (u, out) => {
    stiffness(u, out)
    for (let i = 0; i < n; i++) out[i] = held[i] ? 0 : out[i]! + shift * mass[i]! * u[i]!
  }
  const rough = kernels.jacobi(
    shifted,
    diagonal.map((k, i) => k + shift * mass[i]!),
  )
  const correct: Apply = (r, out) => {
    for (let i = 0; i < n; i++) scaled[i] = held[i] ? 0 : root[i]! * r[i]!
    const { x } = rough.solve(scaled, 0.05, 1000)
    for (let i = 0; i < n; i++) out[i] = root[i]! * x[i]!
  }
  /** ‖Ku − λMu‖ / ‖Mu‖, in terms of the residual r and v = √M u. */
  function measure(r: Vector, v: Vector) {
    let above = 0
    let below = 0
    for (let i = 0; i < n; i++) {
      above += mass[i]! * r[i]! ** 2
      below += mass[i]! * v[i]! ** 2
    }
    return Math.sqrt(above / below)
  }

  const { vectors, history, status, next } = kernels.lowest(
    symmetric,
    correct,
    startingBlock(block, n),
    {
      count,
      tolerance,
      limit: maxIterations,
      measure,
      project: restrict,
    },
  )
  const last = history.at(-1)
  const report = {
    iterations: history.length - 1,
    /** The largest residual among the functions. */
    residual: last ? Math.max(...last.errors) : Infinity,
    /** Roughly the next eigenvalue. If it equals the last one found, then a
     * repeated eigenvalue has been cut in the middle. */
    next,
  }
  if (status !== 'converged') return { kind: 'failed' as const, reason: status, report }
  const solution: Eigenfunction[] = vectors.map((v, k) => ({
    eigenvalue: last!.values[k]!,
    field: g.mesh.field(v.map((value, i) => value / root[i]!)),
  }))
  return { kind: 'complete' as const, solution, report }
}

/** The pieces of the surface where nothing is held, so that a constant on the
 * piece costs no energy. */
function freePieces(H: Halfedges, held: Uint8Array, mass: Vector) {
  const seen = new Uint8Array(H.vertices)
  const pieces: { vertices: number[]; area: number }[] = []
  for (let start = 0; start < H.vertices; start++) {
    if (seen[start]) continue
    seen[start] = 1
    const vertices = [start]
    for (const v of vertices) {
      for (const h of fan(H, v)) {
        const w = head(H, h)
        if (!seen[w]) vertices.push(w)
        seen[w] = 1
      }
    }
    if (vertices.some(v => held[v])) continue
    pieces.push({ vertices, area: vertices.reduce((sum, v) => sum + mass[v]!, 0) })
  }
  return pieces
}

/** Arbitrary vectors, the same on every run. */
function startingBlock(size: number, n: number) {
  let state = 173
  return Array.from({ length: size }, () =>
    Float64Array.from({ length: n }, () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      return state / 2 ** 32 - 0.5
    }),
  )
}
