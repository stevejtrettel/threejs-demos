import { backwardEulerHeat, closedSurface, type ClosedSurface, type VertexField } from 'kit/math/discrete'
import { prepare, requireComplete, solve } from 'kit/math/problems'
import { sphere } from '../ddg/mesh.ts'

export function unitSphere(level:number) {
  if (!Number.isInteger(level) || level<0 || level>5) throw new RangeError('Expected sphere level 0–5')
  return closedSurface(sphere(level))
}

/** Normalized lumped L² error on the current polyhedron. */
export function error(u:VertexField,v:VertexField) {
  const S = u.surface
  if (v.surface!==S) throw new TypeError('Different surfaces')
  const d = S.field(u.coefficients().map((x,i)=>x-v.at(i)))
  return Math.sqrt(S.mass(d).pair(d)/S.area)
}

export function evolve(S:ClosedSurface,time:number,steps:number) {
  const initial = S.sample(x=>x)
  const method = prepare(S,backwardEulerHeat({dt:time/steps}))
  const run = solve({initial,steps},method)
  const field = requireComplete(run)
  return {initial,field,time,steps,report:run.report,workspaceBytes:method.workspaceBytes,
    drift:S.integral(field)-S.integral(initial),...compare(field,time,steps)}
}

/** References use the same nodes and mass pairing as the displayed field. */
export function compare(field:VertexField,time:number,steps:number) {
  const S = field.surface
  const exact = S.sample(x=>Math.exp(-2*time)*x)
  const factor = Math.exp(-steps*Math.log1p(2*time/steps))
  const discreteTime = S.sample(x=>factor*x)
  const difference = S.field(field.coefficients().map((x,i)=>x-discreteTime.at(i)))
  return {exact,difference,totalError:error(field,exact),
    spaceError:error(field,discreteTime),timeError:error(discreteTime,exact)}
}
