import { curvature, meanCurvatureStep, meshMetric } from 'kit/mesh'
import { triangleMesh } from 'kit/mesh-fields'
import { requireComplete } from 'kit/math/problems'
import type { Mesh } from './mesh.ts'

// Mean curvature flow with velocity Δx = -2H n. No area rescaling or
// tangential relaxation. The residual describes the linear solves alone.
export function flow(mesh: Mesh, duration: number, steps = 24, extrapolate = true) {
  if (!Number.isInteger(steps) || steps < 1) throw Error('Invalid step count')
  let g = meshMetric(triangleMesh(mesh)),
    error = 0
  const frames = []
  for (let j = 0; j <= steps; j++) {
    frames.push({
      x: g.mesh.geometry().x,
      mean: curvature(g).mean.coefficients(),
      area: g.area,
      time: (j * duration) / steps,
      error,
    })
    if (j === steps) break
    const run = meanCurvatureStep(g, duration / steps, { extrapolate })
    g = meshMetric(requireComplete(run))
    error = run.report.residual
  }
  return frames
}
