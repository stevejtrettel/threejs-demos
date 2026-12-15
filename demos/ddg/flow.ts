import { assemble, curvature, type Surface } from './mesh.ts'
import { cg } from './fields.ts'
import type { Apply } from '../laplacian/grid.ts'

// Semi-implicit mean curvature flow with velocity Δx = -2H n.
// Freeze both operators for one step, solve for displacements, then
// rebuild on the moved mesh. No area rescaling or tangential relaxation.
export function flowStep(s: Surface, dt: number) {
  if (!(dt > 0 && Number.isFinite(dt))) throw Error('Invalid time step')
  const { mesh, mixed, diagonal, stiffness } = s
  const diag = diagonal.map((d, i) => mixed[i]! + dt * d)
  const A: Apply = (x, y) => {
    stiffness(x, y)
    for (let i = 0; i < x.length; i++) y[i] = mixed[i]! * x[i]! + dt * y[i]!
  }
  const x = mesh.x.slice()
  const rhs = new Float64Array(s.n)
  let error = 0
  for (let k = 0; k < 3; k++) {
    stiffness(rhs.map((_, i) => mesh.x[3 * i + k]!), rhs)
    for (let i = 0; i < s.n; i++) rhs[i] = -dt * rhs[i]!
    const step = cg(A, diag, rhs)
    error = Math.max(error, step.error)
    for (let i = 0; i < s.n; i++) x[3 * i + k] = x[3 * i + k]! + step.x[i]!
  }
  if (!(error < 1e-9)) throw Error('Flow solve failed to converge')
  return { surface: assemble({ x, faces: mesh.faces }), error }
}

// Cancel the leading local time error by step doubling. The measured
// linear residual describes the three subsolves, not the extrapolation.
export function extrapolatedStep(s: Surface, dt: number) {
  const full = flowStep(s, dt)
  const half = flowStep(s, dt / 2)
  const twice = flowStep(half.surface, dt / 2)
  const x = twice.surface.mesh.x.map((v, i) => 2 * v - full.surface.mesh.x[i]!)
  return {
    surface: assemble({ x, faces: s.mesh.faces }),
    error: Math.max(full.error, half.error, twice.error),
  }
}

export function flow(s: Surface, duration: number, steps = 24, extrapolate = true) {
  if (!Number.isInteger(steps) || steps < 1) throw Error('Invalid step count')
  const advance = extrapolate ? extrapolatedStep : flowStep
  const frames = []
  let error = 0
  for (let j = 0; j <= steps; j++) {
    frames.push({
      x: s.mesh.x, mean: curvature(s, s.mixed).mean, area: s.area,
      time: j * duration / steps, error,
    })
    if (j === steps) break
    const next = advance(s, duration / steps)
    s = next.surface
    error = next.error
  }
  return frames
}
