import test from 'node:test'
import assert from 'node:assert/strict'
import { closedSurface, backwardEulerHeat, piecewiseLinear, reconstruct } from 'kit/math/discrete'
import { prepare, solve, requireComplete } from 'kit/math/problems'
import { assemble, sphere } from '../../demos/ddg/mesh.ts'
import { diffuse, harmonics } from '../../demos/ddg/fields.ts'
import { unitSphere, evolve, error } from '../../demos/sphere-heat/model.ts'
import { patch, flip } from '../../demos/sphere-heat/edit.ts'

function near(x,y,tol=1e-11) { assert.ok(Math.abs(x-y)<tol, x+' vs '+y) }
const data = (x,y,z)=>1+x+.4*y*z

test('closed surface owns incidence, embedding, primal values and dual actions',()=>{
  const mesh = sphere(1), S = closedSurface(mesh)
  mesh.x.fill(NaN)
  mesh.faces.fill(0)
  S.mesh().x.fill(0)
  const u = S.sample(data), v = S.sample((x,y,z)=>x*z+y*y)
  const coefficients = u.coefficients(), copy = S.field(coefficients)
  coefficients.fill(0)
  assert.deepEqual(copy.coefficients(),u.coefficients())
  const one = S.sample(()=>1)
  near(S.integral(one),S.area)
  near(S.mass(u).pair(one),S.integral(u))
  near(S.stiffness(u).pair(one),0)
  near(S.stiffness(u).pair(v),S.stiffness(v).pair(u))
  assert.ok(S.stiffness(u).pair(u)>0)
  assert.throws(()=>S.mass(S.stiffness(u)),/field/)
  assert.throws(()=>S.mass(u).pair(unitSphere(1).sample(data)),/field/)
  assert.throws(()=>S.field(new Float64Array(1)),/vertex/)
  assert.throws(()=>S.sample(()=>Infinity),/vertex/)
  assert.throws(()=>closedSurface({...S.mesh(),faces:S.mesh().faces.slice(3)}),/Boundary/)
})

test('heat preserves constants, total heat and retained answers across repeated solves',()=>{
  const S = unitSphere(2), B = prepare(S,backwardEulerHeat({dt:.025}))
  const initial = S.sample(data), one = S.sample(()=>1)
  const run = solve({initial,steps:16},B), u = requireComplete(run)
  const saved = u.coefficients()
  const constant = requireComplete(solve({initial:one,steps:16},B))
  near(error(constant,one),0)
  near(S.integral(u),S.integral(initial))
  assert.ok(S.mass(u).pair(u)<S.mass(initial).pair(initial))
  assert.deepEqual(saved,u.coefficients())
  assert.ok(run.report.maxResidual<=1e-12)
  assert.equal(run.report.completed,16)
  assert.equal(B.workspaceBytes,7*8*S.vertices)
  const reference = diffuse(assemble(S.mesh()),S.mass(initial).coefficients(),.4,16)
  near(error(u,S.field(reference.u)),0)
  assert.throws(()=>solve({initial:unitSphere(2).sample(data),steps:2},B),/field/)
  assert.throws(()=>solve({initial,steps:0},B),/step/)
  const limited = prepare(S,backwardEulerHeat({dt:.025,maxIterations:1}))
  const failed = solve({initial,steps:1},limited)
  assert.equal(failed.kind,'failed')
  assert.equal(failed.reason,'limit')
  assert.throws(()=>requireComplete(failed),/Incomplete/)
  const tiny = S.sample(()=>Number.MIN_VALUE)
  assert.equal(solve({initial:tiny,steps:1},B).kind,'failed')
})

test('spatial convergence at fixed time step and independent temporal refinement',()=>{
  // The regular icosahedron is exceptional: Kx=2Mx already holds.
  near(evolve(unitSphere(0),.4,16).spaceError,0)
  let last = Infinity
  for (const level of [1,2,3,4]) {
    const {spaceError,timeError,report} = evolve(unitSphere(level),.4,16)
    assert.ok(spaceError<.27*last && spaceError>1e-6)
    assert.ok(report.maxResidual<=1e-12)
    near(timeError,((1+.8/16)**(-16)-Math.exp(-.8))/Math.sqrt(3))
    last = spaceError
  }
  assert.ok(last<2.1e-5)
  const S = unitSphere(2)
  let previous = evolve(S,.4,4), change = Infinity
  for (const steps of [8,16,32,64,128]) {
    const next = evolve(S,.4,steps)
    const delta = error(previous.field,next.field)
    assert.ok(delta<.55*change && next.totalError<previous.totalError)
    change = delta
    previous = next
  }
  assert.ok(previous.totalError<.00076)
})

test('a flip changes the measure, invalidates picks and rejects a missing edit',()=>{
  const S = unitSphere(2), first = flip(S,patch(S)), A = first.after
  const second = flip(A,first.faces[0])
  const u = evolve(S,.4,16).field
  const v = first.transfer(u,'interpolate'), w = first.transfer(u,'conserve')
  assert.equal(S.vertices,A.vertices)
  assert.notDeepEqual(S.mesh().faces,A.mesh().faces)
  assert.deepEqual(u.coefficients(),v.coefficients())
  assert.ok(Math.abs(A.integral(v)-S.integral(u))>1e-4)
  near(A.integral(w),S.integral(u))
  assert.ok(error(w,v)>1e-5)
  assert.ok(first.oldQuality>first.newQuality)
  assert.throws(()=>second.transfer(u,'conserve'),/predecessor/)
  const chained = second.transfer(w,'conserve')
  near(chained.surface.integral(chained),S.integral(u))
  const B = prepare(S,backwardEulerHeat({dt:.1}))
  assert.throws(()=>solve({initial:v,steps:1},B),/field/)
  const next = requireComplete(solve({initial:w,steps:2},prepare(A,backwardEulerHeat({dt:.1}))))
  near(A.integral(next),S.integral(u))
  const p = {surface:S,face:0,weights:[.2,.3,.5]}
  const read = field=>reconstruct(field,piecewiseLinear()).evaluate
  assert.equal(first.transport({...p,face:first.faces[0]}),undefined)
  assert.throws(()=>read(v)(p),/surface/)
  assert.throws(()=>read(u)({...p,weights:[1,1,1]}),/point/)
  near(read(v)(first.transport(p)),read(u)(p))
  const [a,b,c] = S.mesh().faces
  near(read(u)(p),.2*u.at(a)+.3*u.at(b)+.5*u.at(c))
})

test('rotating the first spherical triplet leaves its mass projector invariant',()=>{
  const S = unitSphere(2)
  const modes = harmonics(assemble(S.mesh()),4)
  for (const m of modes.slice(0,3)) {
    assert.ok(m.error<1e-6)
    near(m.lambda,modes[0].lambda,1e-9)
  }
  assert.ok(modes[3].lambda>5)
  const [a,b,c] = modes.map(m=>m.u)
  const basis = [a,b,c].map(v=>S.field(v))
  const rotated = [a.map((v,i)=>.6*v+.8*b[i]),a.map((v,i)=>-.8*v+.6*b[i]),c].map(v=>S.field(v))
  const u = S.sample(data)
  function project(frame) {
    const weights = frame.map(v=>S.mass(v).pair(u))
    return S.field(u.coefficients().map((_,i)=>frame.reduce((sum,v,k)=>sum+weights[k]*v.at(i),0)))
  }
  near(error(project(basis),project(rotated)),0,1e-14)
  near(error(project(basis),project(basis.map(v=>S.field(v.coefficients().map(x=>-x))))),0)
  assert.ok(error(project([basis[0]]),project([rotated[0]]))>.001)
})
