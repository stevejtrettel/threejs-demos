import { linearize } from 'kit/math/functions'
import { torusReturn, kepler, vanDerPol, vanDerPolReturn, henonHeiles } from './examples.ts'

const torus = torusReturn(0.03)
const closed = torus.orbit
console.log('Torus', { outcome:closed.reason ?? closed.kind, initial:[...closed.x], closure:closed.error,
  determinant:closed.evaluation.DP.det(), length:torus.end.record(closed.x.data).y[2] })

const speed = 1.1, a = 1/(2-speed**2)
const x = [1,0,0,speed], seed = [0,0,0,1]
const { phasePeak } = kepler()
const peak = phasePeak.shootDirection(x,seed,{record:true})
const all = phasePeak.shoot(x,{record:true})
function work(shot) {
  return {dimension:shot.integratedDimension, steps:shot.stats.accepted,
    rhs:shot.stats.evaluations, bytes:shot.trajectory.byteLength}
}
console.table({one:work(peak),all:work(all)})
console.log('Fifth apocenter', { time:peak.t, dt:peak.timeVariation,
  timeError:peak.t-9*Math.PI*a**1.5, derivativeError:peak.timeVariation-27*Math.PI*speed*a**2.5,
  fixed:peak.fixedVariation[1], motion:peak.value[3]*peak.timeVariation, dy:peak.endpointVariation[1] })

const { orbit } = vanDerPol()
const { shot, multiplier } = orbit.evaluation
const replay = vanDerPolReturn(.04,1e-13).record(orbit.x.data)
console.log('Van der Pol', { outcome:orbit.reason ?? orbit.kind, speed:orbit.x.get(0), period:shot.t,
  integrations:orbit.evaluations, rejectedTrials:orbit.rejected, acceptedShot:work(shot),
  closure:orbit.error, multiplier, fromDivergence:Math.exp(shot.value[2]),
  replayPeriodDifference:replay.t-shot.t, replayClosure:replay.y[1]-orbit.x.get(0),
  replayMultiplier:Math.exp(replay.y[2]) })

const L = linearize(henonHeiles(),[-.234,0,.05])
console.log('Hénon–Heiles', { image:L.value, energyDerivative:L.push([0,0,1]) })
