import { bilinear, conjugateGradient, poisson, reconstruct, sineTransform, squareGrid } from 'kit/math/discrete'
import { prepare, requireComplete, solve } from 'kit/math/problems'
import type { Pair } from 'kit/math'

export const mode = (x:number,y:number) => Math.sin(Math.PI*x)*Math.sin(Math.PI*y)
export const source = (x:number,y:number) => 2*Math.PI**2*mode(x,y)
export const amplitude = (n:number) => (Math.PI/(2*n*Math.sin(Math.PI/(2*n))))**2

/** Hold the grid and material fixed. Vary the forcing without rebuilding the inverse. */
export function medium(n:number, contrast:number) {
  const grid = squareGrid({intervals:n})
  const A = poisson(grid,contrast === 0 ? undefined : x=>1+contrast*x)
  const method = contrast === 0 ? sineTransform() : conjugateGradient({preconditioner:'sine'})
  const inverse = prepare(A,method)

  function field(strength:number) {
    const run = solve(A.load((x,y)=>strength*source(x,y)),inverse)
    const u = requireComplete(run)
    const read = reconstruct(u,bilinear())

    // One change in contrast, at fixed strength. Solve once for the
    // entire variation, or once for the adjoint at a chosen sensor.
    function sensitivity(point:Pair) {
      const rhs = A.variation(u,{conductivity:x=>x})
      const sensor = A.sensor(point)
      const forward = solve(rhs,inverse)
      const du = requireComplete(forward)
      // The edge flux stencil is symmetric in the coefficient pairing.
      const transpose = solve(sensor,inverse)
      const lambda = requireComplete(transpose)
      return {forward:sensor.pair(du), adjoint:rhs.pair(lambda),
        forwardReport:forward.report, adjointReport:transpose.report}
    }

    return { u,read,report:run.report,sensitivity,strength }
  }

  return { grid,A,inverse,field,contrast }
}
