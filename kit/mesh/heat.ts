import { kernels, type Apply } from 'kit/math/discrete'
import type { MeshField } from 'kit/mesh-fields'
import { assembly, values, type MeshMetric } from './metric.ts'

/** Solve ∂u/∂t = Δu by backward Euler, with no heat crossing the boundary.
 * Each step solves (M + dt K)u' = Mu, for the mass M and stiffness K.
 * Preparing sets up that operator once, for any initial field.
 * Only completed steps can become initial data for another run. */
export function backwardEulerHeat(options: {
  dt: number
  tolerance?: number
  maxIterations?: number
}) {
  const { dt, tolerance = 1e-12, maxIterations = 1000 } = options
  if (!(
    dt > 0 &&
    Number.isFinite(dt) &&
    tolerance > 0 &&
    tolerance < 1 &&
    Number.isSafeInteger(maxIterations) &&
    maxIterations >= 0
  ))
    throw new RangeError('Invalid heat solver settings')
  return {
    prepare(metric: MeshMetric) {
      const { mesh } = metric
      const { mass, diagonal, stiffness } = assembly(metric)
      const n = mesh.vertices
      const shifted: Apply = (v, out) => {
        stiffness(v, out)
        for (let i = 0; i < n; i++) out[i] = mass[i]! * v[i]! + dt * out[i]!
      }
      const plan = kernels.jacobi(
        shifted,
        diagonal.map((k, i) => mass[i]! + dt * k),
      )
      const load = new Float64Array(n)

      function solve({ initial, steps }: { initial: MeshField; steps: number }) {
        if (!Number.isSafeInteger(steps) || steps < 1 || !Number.isFinite(dt * steps))
          throw new RangeError('Invalid heat step count')
        let u = values(mesh, initial)
        const report = {
          dt,
          steps,
          tolerance,
          maxIterations,
          completed: 0,
          iterations: 0,
          maxResidual: 0,
        }
        for (let step = 0; step < steps; step++) {
          for (let i = 0; i < n; i++) {
            load[i] = mass[i]! * u[i]!
            if (!Number.isFinite(load[i]) || (load[i] === 0 && u[i] !== 0))
              return { kind: 'failed' as const, reason: 'unrepresentable mass load', report }
          }
          const { x, status, iterations, residual } = plan.solve(load, tolerance, maxIterations)
          report.iterations += iterations
          report.maxResidual = Math.max(report.maxResidual, residual)
          if (status !== 'converged') return { kind: 'failed' as const, reason: status, report }
          u = x
          report.completed++
        }
        return { kind: 'complete' as const, solution: mesh.field(u), report }
      }
      return { metric, dt, workspaceBytes: plan.bytes + load.byteLength, solve }
    },
  }
}
