import { kernels, type Apply } from 'kit/math/discrete'
import { triangleMesh, type TriangleMesh } from 'kit/mesh-fields'
import { anglesAndAreas } from './curvature.ts'
import { assembly, meshMetric, type MeshMetric } from './metric.ts'
import { dot } from 'kit/math'
import { measure } from './triangle.ts'

/** Move a surface without boundary by its mean curvature vector for a time dt.
 *
 * A round sphere of radius r shrinks as r² − 4t. Each step freezes the
 * stiffness K and the vertex areas A, and solves (A + dt K)x' = Ax. By default
 * it takes one whole step and two halves and combines them, so that the error
 * is of second order in dt. If combining them turns an edge around, dt was too
 * large and the step fails. A sphere would come out inside out.
 *
 * Triangles are never improved. The flow throws once one becomes too thin. */
export function meanCurvatureStep(g: MeshMetric, dt: number, { extrapolate = true } = {}) {
  if (!(dt > 0 && Number.isFinite(dt))) throw new RangeError('Invalid time step')
  if (assembly(g).connectivity.loops.length)
    throw new RangeError('The flow needs a surface without boundary')
  const whole = step(g, dt)
  if (!extrapolate || whole.kind === 'failed') return whole
  const half = step(g, dt / 2)
  if (half.kind === 'failed') return half
  const twice = step(meshMetric(half.solution), dt / 2)
  if (twice.kind === 'failed') return twice
  const { x: once } = whole.solution.geometry()
  const { x, faces } = twice.solution.geometry()
  const combined = x.map((v, i) => 2 * v - once[i]!)
  const report = {
    residual: Math.max(whole.report.residual, half.report.residual, twice.report.residual),
    iterations: whole.report.iterations + half.report.iterations + twice.report.iterations,
  }
  for (let f = 0; f < g.mesh.triangles; f++) {
    const { sides } = measure(x, faces, f)
    const { sides: turned } = measure(combined, faces, f)
    if (sides.some((side, k) => dot(side, turned[k]!) < 0))
      return { kind: 'failed' as const, reason: 'time step too large', report }
  }
  return { kind: 'complete' as const, solution: triangleMesh({ x: combined, faces }), report }
}

type Run =
  | { kind: 'complete'; solution: TriangleMesh; report: { residual: number; iterations: number } }
  | { kind: 'failed'; reason: string; report: { residual: number; iterations: number } }

/** Solve for the displacement, which is small, and not for the position. */
function step(g: MeshMetric, dt: number): Run {
  const { x, faces, diagonal, stiffness } = assembly(g)
  const n = g.mesh.vertices
  const { near } = anglesAndAreas(x, faces, n)
  const implicit: Apply = (u, out) => {
    stiffness(u, out)
    for (let i = 0; i < n; i++) out[i] = near[i]! * u[i]! + dt * out[i]!
  }
  const plan = kernels.jacobi(
    implicit,
    diagonal.map((k, i) => near[i]! + dt * k),
  )
  const next = x.slice()
  const load = new Float64Array(n)
  const report = { residual: 0, iterations: 0 }
  for (let axis = 0; axis < 3; axis++) {
    stiffness(
      load.map((_, i) => x[3 * i + axis]!),
      load,
    )
    for (let i = 0; i < n; i++) load[i] = -dt * load[i]!
    const { x: moved, status, residual, iterations } = plan.solve(load, 1e-11)
    report.residual = Math.max(report.residual, residual)
    report.iterations += iterations
    if (status !== 'converged') return { kind: 'failed', reason: status, report }
    for (let i = 0; i < n; i++) next[3 * i + axis]! += moved[i]!
  }
  return { kind: 'complete', solution: triangleMesh({ x: next, faces }), report }
}
