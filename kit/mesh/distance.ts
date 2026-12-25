import type { Apply } from 'kit/math/discrete'
import type { Assembly } from './assembly.ts'
import { reaches } from './halfedges.ts'
import { jacobi } from './jacobi.ts'
import { assembly, type MeshMetric } from './metric.ts'

/** Distance along the surface from one vertex, by the heat method of Crane,
 * Weischedel and Wardetzky (2013). Let heat spread briefly from the source,
 * normalize its gradient to a field X of unit vectors, then find the function
 * whose gradient is closest to X. */
export function distance(g: MeshMetric, source: number) {
  const S = assembly(g)
  const n = g.mesh.vertices
  if (!Number.isInteger(source) || source < 0 || source >= n) throw new RangeError('Invalid source vertex')
  if (!reaches(S.connectivity, [source])) throw new RangeError('Some vertices cannot be reached from the source')
  const heat = shortHeat(S, source)
  if (heat.kind === 'failed') return heat

  const X = S.gradient(heat.solution)
  for (let k = 0; k < X.length; k += 3) {
    const size = Math.hypot(X[k]!, X[k + 1]!, X[k + 2]!)
    if (size === 0) continue
    for (let j = k; j < k + 3; j++) X[j] = -X[j]! / size
  }

  // K vanishes on constants. Adding the mean makes it invertible without
  // changing the gradient of the answer. K does not depend on the size of the
  // surface, so measure each vertex by its share of the area.
  const pinned: Apply = (u, out) => {
    S.stiffness(u, out)
    let mean = 0
    for (let i = 0; i < n; i++) mean += u[i]! * S.mass[i]! / S.area
    for (let i = 0; i < n; i++) out[i]! += mean * S.mass[i]! / S.area
  }
  const { x, status, ...report } = jacobi(pinned, S.diagonal).solve(S.adjoint(X), 1e-10)
  if (status !== 'converged') return { kind: 'failed' as const, reason: status, report }
  const offset = x[source]!
  return { kind: 'complete' as const, solution: g.mesh.field(x.map(u => u - offset)), report }
}

/** One backward Euler step from a unit of heat at the source, for a time of
 * twice the squared mean edge length.
 *
 * Far from the source the heat is exponentially small, but its direction still
 * matters after normalizing. A small residual for the whole system says
 * nothing about those vertices, so solve again for what remains until the
 * equation holds to 1e-8 relative to the size of its own terms at every
 * vertex. */
function shortHeat(S: Assembly, source: number) {
  const n = S.mass.length
  const time = 2 * meanEdge(S) ** 2
  const diagonal = S.diagonal.map((k, i) => S.mass[i]! + time * k)
  const step: Apply = (u, out) => {
    S.stiffness(u, out)
    for (let i = 0; i < n; i++) out[i] = S.mass[i]! * u[i]! + time * out[i]!
  }
  const plan = jacobi(step, diagonal)
  const solution = new Float64Array(n)
  const remaining = new Float64Array(n)
  remaining[source] = 1
  const report = { residual: 1, iterations: 0 }
  for (let round = 0; round < 40; round++) {
    const { x, status, iterations } = plan.solve(remaining, 1e-10)
    report.iterations += iterations
    if (status !== 'converged') return { kind: 'failed' as const, reason: status, report }
    for (let i = 0; i < n; i++) solution[i]! += x[i]!
    step(solution, remaining)
    report.residual = 0
    for (let i = 0; i < n; i++) {
      remaining[i] = Number(i === source) - remaining[i]!
      const size = Math.abs(diagonal[i]! * solution[i]!)
      report.residual = Math.max(report.residual, size ? Math.abs(remaining[i]!) / size : Infinity)
    }
    if (report.residual <= 1e-8) return { kind: 'complete' as const, solution, report }
  }
  return { kind: 'failed' as const, reason: 'heat too small far from the source' as const, report }
}

function meanEdge({ connectivity: H, x }: Assembly) {
  let total = 0
  for (let e = 0; e < H.edges; e++) {
    const i = 3 * H.tail[2 * e]!
    const j = 3 * H.tail[2 * e + 1]!
    total += Math.hypot(x[i]! - x[j]!, x[i + 1]! - x[j + 1]!, x[i + 2]! - x[j + 2]!)
  }
  return total / H.edges
}
