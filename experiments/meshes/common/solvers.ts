import { iteration } from '../../../kit/math/discrete/iteration.ts'
import type { Apply, Vector } from 'kit/math/discrete'

/** What the solvers need from a mesh. The kit's `assemble` supplies this for
 * a closed surface. */
export interface MeshOperators {
  readonly mass: Vector
  readonly area: number
  /** The mean edge length. */
  readonly h: number
  readonly diagonal: Vector
  readonly stiffness: Apply
  /** One vector in R³ per triangle, from one number per vertex. */
  gradient(u: Vector): Vector
  /** The adjoint of the gradient, weighted by triangle areas. */
  adjoint(X: Vector): Vector
}

type Report = { residual: number, iterations: number }
export type ArrayRun =
  | { kind: 'complete', solution: Vector, report: Report }
  | { kind: 'failed', reason: string, report: Report }

function jacobi(n: number, apply: Apply, diagonal: Vector) {
  const inverse: Apply = (x, y) => {
    for (let i = 0; i < n; i++) y[i] = x[i]! / diagonal[i]!
  }
  return { apply, inverse: { apply: inverse, bytes: diagonal.byteLength } }
}

/** Solve Ku = 0 away from the fixed vertices, where u keeps its given values.
 * Values supplied at the other vertices are ignored. */
export function extendHarmonically(
  { stiffness, diagonal }: { stiffness: Apply, diagonal: Vector },
  fixed: (vertex: number) => boolean,
  values: Vector,
  tolerance = 1e-11,
): ArrayRun {
  const n = values.length
  const held = diagonal.map((_, i) => Number(fixed(i)))
  if (!held.includes(1)) throw new RangeError('Fix at least one vertex')
  function release(u: Vector) {
    for (let i = 0; i < n; i++) if (held[i]) u[i] = 0
  }
  const given = values.map((v, i) => held[i] ? v : 0)
  const load = new Float64Array(n)
  stiffness(given, load)
  for (let i = 0; i < n; i++) load[i] = -load[i]!
  release(load)

  const free: Apply = (x, y) => {
    stiffness(x, y)
    release(y)
  }
  const { apply, inverse } = jacobi(n, free, diagonal)
  const { x, status, ...report } = iteration(n, apply, inverse, { verify: apply }).solve(load, tolerance)
  if (status !== 'converged') return { kind: 'failed', reason: status, report }
  return { kind: 'complete', solution: given.map((v, i) => v + x[i]!), report }
}

/** Distance along the surface from one vertex, by the heat method of Crane,
 * Weischedel and Wardetzky (2013). Let heat spread briefly from the source,
 * normalize its gradient to a field X of unit vectors, then find the function
 * whose gradient is closest to X. */
export function heatDistance(S: MeshOperators, source: number): ArrayRun {
  const n = S.mass.length
  if (!Number.isInteger(source) || source < 0 || source >= n) throw new RangeError('Invalid source vertex')
  const heat = shortHeat(S, source, 2 * S.h ** 2)
  if (heat.kind === 'failed') return heat

  const X = S.gradient(heat.solution)
  for (let k = 0; k < X.length; k += 3) {
    const size = Math.hypot(X[k]!, X[k + 1]!, X[k + 2]!)
    if (size === 0) continue
    for (let j = k; j < k + 3; j++) X[j] = -X[j]! / size
  }

  // K vanishes on constants. Adding the mean makes it invertible without
  // changing the gradient of the answer.
  const { apply, inverse } = jacobi(n, (u, out) => {
    S.stiffness(u, out)
    let mean = 0
    for (let i = 0; i < n; i++) mean += u[i]! * S.mass[i]! / S.area
    for (let i = 0; i < n; i++) out[i] = out[i]! + mean * S.mass[i]!
  }, S.diagonal)
  const { x, status, ...report } = iteration(n, apply, inverse, { verify: apply }).solve(S.adjoint(X), 1e-10)
  if (status !== 'converged') return { kind: 'failed', reason: status, report }
  const offset = x[source]!
  return { kind: 'complete', solution: x.map(u => u - offset), report }
}

/** One backward Euler step from a unit of heat at the source.
 *
 * Far from the source the heat is exponentially small, but its direction still
 * matters after normalizing. A small residual for the whole system says
 * nothing about those vertices, so solve again for what remains until the
 * equation holds to 1e-8 relative to the size of its own terms at every
 * vertex. */
function shortHeat(S: MeshOperators, source: number, time: number): ArrayRun {
  const n = S.mass.length
  const diagonal = S.diagonal.map((k, i) => S.mass[i]! + time * k)
  const { apply, inverse } = jacobi(n, (u, out) => {
    S.stiffness(u, out)
    for (let i = 0; i < n; i++) out[i] = S.mass[i]! * u[i]! + time * out[i]!
  }, diagonal)
  const plan = iteration(n, apply, inverse, { verify: apply })
  const u = new Float64Array(n)
  const remaining = new Float64Array(n)
  remaining[source] = 1
  const report = { residual: 1, iterations: 0 }
  for (let round = 0; round < 40; round++) {
    const { x, status, iterations } = plan.solve(remaining, 1e-10)
    report.iterations += iterations
    if (status !== 'converged') return { kind: 'failed', reason: status, report }
    for (let i = 0; i < n; i++) u[i] = u[i]! + x[i]!
    apply(u, remaining)
    report.residual = 0
    for (let i = 0; i < n; i++) {
      remaining[i] = Number(i === source) - remaining[i]!
      const size = Math.abs(diagonal[i]! * u[i]!)
      report.residual = Math.max(report.residual, size ? Math.abs(remaining[i]!) / size : Infinity)
    }
    if (report.residual <= 1e-8) return { kind: 'complete', solution: u, report }
  }
  return { kind: 'failed', reason: 'heat too small far from the source', report }
}
