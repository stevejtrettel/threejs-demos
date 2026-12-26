import { Matrix, newton, Vector } from 'kit/math'
import { compose, flow, formula, systemFromFormula, real, scalar, space } from 'kit/math/functions'

// The same longitude-parametrized geodesic as surface-curves/closed.ts.
// Only the state equations are supplied. The initial length is fixed.
export function torusReturn(epsilon: number) {
  const section = space('latitude and frame angle',2)
  const state = space('latitude, angle and length',3)
  const field = formula(space('longitude and state',4),state,(u,v,theta) => {
    const h = u.mul(3).cos().mul(epsilon)
    const a = v.cos().mul(-1).add(2).add(h.mul(v.sin()))
    const av = v.sin().add(h.mul(v.cos()))
    return [a.mul(theta.sin()).div(theta.cos()), av, a.div(theta.cos())]
  })
  const initial = formula(section,state,(v,theta) => [v,theta,0])
  const end = flow(field,{timeDependent:true, initial, rtol:1e-13, atol:1e-13}).atTime(2*Math.PI)
  const read = formula(state,section,(v,theta) => [v,theta])
  const P = compose(read,end)
  const at = systemFromFormula(P)
  const identity = Matrix.identity(2)
  const orbit = newton(x => {
    const {residual: image, jacobian: DP} = at(x)
    return { residual: Vector.from(image).sub(x), jacobian: DP.sub(identity), DP }
  }, [0,0], { tolerance:1e-11, backtracking:true })
  return { P, end, orbit }
}

// Kepler with gravitational parameter 1. Start at (1,0) with velocity
// (0,s) and differentiate the fifth apocenter with respect to speed.
export function kepler(hmax = 0.12, tolerance = 2e-12, subdivisions = 1) {
  const phase = space('planar Kepler phase',4)
  const field = formula(phase,phase,(x,y,v,w) => {
    const r2 = x.square().add(y.square())
    const scale = r2.mul(r2.sqrt()).reciprocal().mul(-1)
    return [v,w,x.mul(scale),y.mul(scale)]
  })
  const initial = formula(real,phase,s => [1,0,0,s])
  const radial = scalar(phase,(x,y,v,w) => x.mul(v).add(y.mul(w)))
  const settings = {hmax, rtol:tolerance, atol:tolerance}
  const orbit = flow(field,{initial,...settings})
  const search = {to:120, direction:-1 as const, occurrence:5, minSlope:1e-7, subdivisions}
  const peak = orbit.atEvent(radial,search)
  // The speed-only map has just one column. Use the entire initial phase
  // space as the source to measure the cost of computing all four.
  const phasePeak = flow(field,settings).atEvent(radial,search)
  return { orbit, peak, phasePeak, radial }
}

// Van der Pol with μ = 1. Lift speed to the positive crossing of x = 0.
// Accumulated divergence independently predicts the transverse multiplier.
export function vanDerPolReturn(hmax = 0.15, tolerance = 1e-12) {
  const state = space('position, velocity, integrated divergence',3)
  const field = formula(state,state,(x,v) => {
    const div = x.square().mul(-1).add(1)
    return [v,div.mul(v).sub(x),div]
  })
  const initial = formula(real,state,v => [0,v,0])
  const section = scalar(state,x => x)
  return flow(field,{initial,hmax,rtol:tolerance,atol:tolerance})
    .atEvent(section,{to:10,direction:1,minSlope:1e-6})
}

export function vanDerPol(hmax = 0.15) {
  const end = vanDerPolReturn(hmax)
  const orbit = newton(([v]) => {
    const shot = end.shootDirection([v!],[1],{record:true})
    const multiplier = shot.endpointVariation[1]!
    return {
      residual: [shot.value[1]!-v!],
      jacobian: new Matrix(1,1).set(0,0,multiplier-1),
      shot, multiplier,
    }
  }, [1.5], { tolerance:1e-11, backtracking:true })
  return { orbit, end }
}

// At x = 0 the energy equation determines the positive x velocity.
// Vary q, p and energy together, then read q and p at the first return.
export function henonHeiles() {
  const phase = space('Hénon–Heiles phase',4)
  const launch = space('q, p, energy',3)
  const section = space('q, p',2)
  const initial = formula(launch,phase,(q,p,E) => {
    const v2 = E.mul(2).sub(p.square()).sub(q.square()).add(q.square().mul(q).mul(2/3))
    return [0,q,v2.sqrt(),p]
  })
  const field = formula(phase,phase,(x,q,v,p) => [
    v,p,x.mul(q.mul(2).add(1)).mul(-1),q.square().sub(q).sub(x.square()),
  ])
  const end = flow(field,{initial, hmax:.19, rtol:2e-12, atol:2e-12})
    .atEvent(scalar(phase,x => x),{to:30,direction:1,minSlope:1e-6})
  const read = formula(phase,section,(_x,q,_v,p) => [q,p])
  return compose(read,end)
}
