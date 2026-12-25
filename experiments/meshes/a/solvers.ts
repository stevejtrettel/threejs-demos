import type { MeshField, TriangleMesh } from 'kit/mesh-fields'
import type { Apply } from 'kit/math/discrete'
import { iteration } from '../../../kit/math/discrete/iteration.ts'
import { onBoundary } from '../common/halfedges.ts'
import { extendHarmonically, heatDistance, type ArrayRun } from '../common/solvers.ts'
import { assembly, values, type MeshMetric } from './metric.ts'

/** Solve ∂u/∂t = Δu by backward Euler, with no heat crossing the boundary.
 * Each step solves (M + dt K) u' = Mu. */
export function backwardEulerHeat(options: { dt: number, tolerance?: number, maxIterations?: number }) {
  const { dt, tolerance = 1e-12, maxIterations = 1000 } = options
  if (!(dt > 0 && Number.isFinite(dt))) throw new RangeError('Invalid time step')
  return {
    prepare(g: MeshMetric) {
      const { mass, diagonal, stiffness } = assembly(g)
      const n = mass.length
      const scale = diagonal.map((k, i) => mass[i]! + dt * k)
      const apply: Apply = (u, out) => {
        stiffness(u, out)
        for (let i = 0; i < n; i++) out[i] = mass[i]! * u[i]! + dt * out[i]!
      }
      const inverse: Apply = (u, out) => {
        for (let i = 0; i < n; i++) out[i] = u[i]! / scale[i]!
      }
      const plan = iteration(n, apply, { apply: inverse, bytes: scale.byteLength }, { verify: apply })

      function solve({ initial, steps }: { initial: MeshField, steps: number }) {
        if (!Number.isSafeInteger(steps) || steps < 1) throw new RangeError('Invalid step count')
        let u = values(g, initial)
        const report = { dt, steps, completed: 0, iterations: 0, maxResidual: 0 }
        for (let step = 0; step < steps; step++) {
          const { x, status, iterations, residual } = plan.solve(u.map((v, i) => mass[i]! * v), tolerance, maxIterations)
          report.iterations += iterations
          report.maxResidual = Math.max(report.maxResidual, residual)
          if (status !== 'converged') return { kind: 'failed' as const, reason: status, report }
          u = x.slice()
          report.completed++
        }
        return { kind: 'complete' as const, solution: g.mesh.field(u), report }
      }
      return { solve }
    },
  }
}

/** Distance along the surface from a vertex. */
export function distance(g: MeshMetric, source: number) {
  return onMesh(g.mesh, heatDistance(assembly(g), source))
}

/** The harmonic function that agrees with u on the boundary. */
export function harmonicExtension(g: MeshMetric, u: MeshField) {
  const H = g.connectivity
  return onMesh(g.mesh, extendHarmonically(assembly(g), v => onBoundary(H, v), values(g, u)))
}

function onMesh(mesh: TriangleMesh, run: ArrayRun) {
  if (run.kind === 'failed') return run
  return { ...run, solution: mesh.field(run.solution) }
}
