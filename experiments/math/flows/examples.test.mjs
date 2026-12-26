import test from 'node:test'
import assert from 'node:assert/strict'
import { correct, torusMetric } from '../surface-curves/closed.ts'
import { D } from '../surface-curves/study.ts'
import { fifthMaximum } from '../operators/maximum.ts'
import { systemFromFormula } from 'kit/math/functions'
import { family, shoot } from '../../../demos/periodic-orbits/model.ts'
import { kepler, torusReturn, vanDerPol, vanDerPolReturn, henonHeiles } from './examples.ts'

const near = (a,b,tol) => assert.ok(Math.abs(a-b)<tol, `${a} vs ${b}`)

test('AD geodesic return map reproduces the handwritten variational ODE', () => {
  for (const epsilon of [0,.03]) {
    const ref = correct(torusMetric(D,epsilon),[0,0])
    const {orbit,end} = torusReturn(epsilon)
    assert.equal(orbit.status,'converged')
    near(orbit.x.sub(ref.initial).norm(),0,1e-11)
    const DP = orbit.evaluation.DP
    near(DP.det(),1,1e-8)
    ref.derivative.forEach((x,i)=>near(DP.data[i],x,1e-8))
    const path = end.record(orbit.x.data).trajectory
    for (const t of [0,.5,3,6,2*Math.PI]) {
      const z = path.evaluate(t), w = ref.trajectory.evaluate(t)
      for (let j=0;j<3;j++) near(z[j],w[j],1e-9)
    }
  }
})

test('fifth Kepler apocenter matches the exact orbit and the custom event derivative', () => {
  const speed = 1.1, a = 1/(2-speed**2)
  const old = fifthMaximum().orbit.linearize(speed).push(1)
  for (const h of [.12,.06]) {
    const { orbit, peak } = kepler(h)
    const shot = peak.shoot([speed], { record: true })
    assert.equal(shot.crossing.occurrence, 5)
    assert.equal(shot.crossing.direction, -1)
    assert.deepEqual(shot.trajectory.evaluate(shot.t), shot.value)
    near(shot.trajectory.evaluate(shot.t / 9)[0], 1-2*a, 1e-9)
    const fixed = orbit.atTime(shot.t).shoot([speed])
    const dy = fixed.jacobian.get(1,0)
    assert.ok(dy > 120)
    near(dy + shot.value[3]*shot.timeGradient[0],0,1e-8)
    near(shot.t,9*Math.PI*a**1.5,1e-9)
    near(shot.timeGradient[0],27*Math.PI*speed*a**2.5,1e-8)
    near(shot.timeGradient[0],old.time,1e-8)
    near(shot.value[0],1-2*a,1e-9)
    near(shot.jacobian.get(0,0),-4*speed*a*a,1e-8)
    near(shot.jacobian.get(1,0),0,1e-8)
    near(shot.jacobian.get(2,0),0,1e-8)
    for (let i=0;i<4;i++) near(shot.jacobian.get(i,0),old(1)[i],1e-8)
  }
})

test('the fifth apocenter and its variation share one recording of the selected crossing', () => {
  const s = 1.1, a = 1/(2-s*s), T = 9*Math.PI*a**1.5
  const x = [1,0,0,s], seed = [0,0,0,1]
  for (const [tol,subdivisions] of [[2e-12,1],[2e-12,4],[2e-13,4]]) {
    const {phasePeak,peak,orbit,radial} = kepler(.12,tol,subdivisions)
    const shot = phasePeak.shootDirection(x,seed,{record:true})
    const full = phasePeak.shoot(x,{record:true})
    assert.equal(shot.integratedDimension,8)
    assert.equal(full.integratedDimension,20)
    assert.ok(shot.trajectory.byteLength < full.trajectory.byteLength/2)
    const {trajectory,variationTrajectory,value:y,endpointVariation:z} = shot
    assert.deepEqual(trajectory.evaluate(shot.t),y)
    assert.deepEqual(variationTrajectory.evaluate(shot.t),shot.fixedVariation)
    assert.equal(shot.crossing.occurrence,5)
    assert.equal(shot.crossing.direction,-1)
    const [lo,hi] = shot.crossing.bracket
    assert.ok(lo<=shot.t && shot.t<=hi && hi-lo<=.12/subdivisions+1e-13)
    near(shot.t,T,1e-9)
    near(shot.timeVariation,27*Math.PI*s*a**2.5,1e-8)
    near(shot.timeVariation,full.timeGradient[3],2e-8)
    for (let i=0;i<4;i++) near(z[i],full.jacobian.get(i,3),1e-8)
    near(z[0],-4*s*a*a,1e-8)
    near(z[1],0,1e-8)
    near(y[2]*z[0]+y[3]*z[1]+y[0]*z[2]+y[1]*z[3],0,1e-10)
    assert.ok(shot.fixedVariation[1]>120)
    near(shot.fixedVariation[1]+y[3]*shot.timeVariation,0,1e-8)
    // At the first apocenter the clock variation is one ninth as large.
    const first = variationTrajectory.evaluate(shot.t/9)
    near(first[1]+trajectory.evaluate(shot.t/9)[3]*shot.timeVariation/9,0,1e-8)
    assert.throws(()=>orbit.atEvent(radial,{to:T-.01,direction:-1,occurrence:5,subdivisions})
      .shootDirection([s],[1]),/not found/)
    const h = 2e-6
    const plus = peak.record([s+h]), minus = peak.record([s-h])
    near((plus.t-minus.t)/(2*h),shot.timeVariation,2e-7)
    for (let i=0;i<4;i++) near((plus.y[i]-minus.y[i])/(2*h),z[i],5e-8)
  }
})

test('shoot a van der Pol cycle and check its multiplier via integrated divergence', () => {
  const {orbit,end} = vanDerPol()
  assert.equal(orbit.status,'converged')
  const {shot,multiplier} = orbit.evaluation
  near(shot.value[0],0,1e-11)
  near(shot.value[1],orbit.x.get(0),1e-11)
  near(shot.endpointVariation[0],0,1e-12)
  assert.equal(shot.integratedDimension,6)
  assert.equal(orbit.evaluations,1+orbit.iterations+orbit.rejected)
  assert.deepEqual(shot.trajectory.evaluate(shot.t),shot.value)
  assert.deepEqual(shot.variationTrajectory.evaluate(shot.t),shot.fixedVariation)
  near(multiplier,Math.exp(shot.value[2]),1e-10)
  assert.ok(multiplier>0 && multiplier<.001)
  const refined = vanDerPol(.05).orbit.evaluation
  near(shot.t,refined.shot.t,1e-10)
  near(multiplier,refined.multiplier,1e-10)
  // Replay the accepted launch independently, without any variation.
  const replay = vanDerPolReturn(.04,1e-13).record(orbit.x.data)
  near(replay.t,shot.t,1e-10)
  near(replay.y[1],orbit.x.get(0),1e-10)
  near(Math.exp(replay.y[2]),multiplier,1e-10)
  for (let i=0;i<=20;i++) {
    const y = replay.trajectory.evaluate(replay.t*(i/20))
    const z = shot.trajectory.evaluate(shot.t*(i/20))
    near(y[0],z[0],1e-9)
    near(y[1],z[1],1e-9)
  }
  for (const h of [1e-4,1e-5]) {
    const v = orbit.x.get(0)
    const p = end.record([v+h]), m = end.record([v-h])
    near((p.t-m.t)/(2*h),shot.timeVariation,1e-8)
    near((p.y[1]-m.y[1])/(2*h),multiplier,1e-8)
  }
})

test('Hénon–Heiles return derivatives across all three archived families, including energy', () => {
  const at = systemFromFormula(henonHeiles())
  for (const index of [0,1,2]) {
    const orbits = family(index)
    assert.ok(orbits.length >= 75)
    for (const {z} of orbits) {
      const {residual: image, jacobian: J} = at(Float64Array.from(z))
      near(Math.hypot(image[0]-z[0],image[1]-z[1]),0,1e-9)
      // Only the first two columns hold energy fixed.
      near(J.get(0,0)*J.get(1,1)-J.get(0,1)*J.get(1,0),1,1e-8)
      const ref = shoot(z).matrix.flat()
      J.data.forEach((v,j)=>near(v,ref[j],1e-9))
    }
  }
})
