// Optional comparison with sibling checkouts. Run with node scripts/compare-dop853.mjs.
// See docs/library/ode.md for the revisions, methodology and scope.
import {RegularizedStepper} from '../../choreographies/src/regularize/switching.ts'
import {signedArea, signedAreaRate, SyzygyDetector} from '../../choreographies/src/coords/syzygy.ts'
import {SIMO, startState, system} from '../../choreographies/src/sections/figure-eight.ts'
import assert from 'node:assert/strict'
import {Dop853 as Old} from '../../charged-blackholes/src/integrate/dop853.ts'
import {Dop853 as Fast} from '../../choreographies/src/integrate/dop853.ts'
import {Dop853 as Static, solve} from 'kit/math'
import {NBodySystem} from '../../choreographies/src/model/nbody.ts'
import {harmonicOscillator,kepler} from '../../choreographies/test/helpers/ode-problems.ts'

// Burrau's Pythagorean problem
const burrau = {
  system:new NBodySystem({masses:[3,4,5]}),
  y0:Float64Array.of(1,3,-2,-1,1,-1,0,0,0,0,0,0),
}
const cases=[
 ['oscillator',harmonicOscillator(),20,1e-12,160],
 ['kepler',kepler(.9),2*Math.PI,1e-12,100],
 ['burrau',burrau,20,1e-13,6]
]
console.log('Node',process.version,'· columns: charged-blackholes, choreographies, kit')
let checksum=0
for (const [name,{system,y0},end,tol,repeat] of cases){
  const solvers = [Old,Fast,Static].map(S=>new S(system,{rtol:tol,atol:tol}))
  const out = new Float64Array(y0.length)
  function run(s,trace){
    s.reset(0,y0)
    while(s.t<end) {
      if(s.step(end)!=='ok') throw new Error(name+' failed at '+s.t)
      s.interpolate((s.tPrev+s.t)/2,out)
      if(trace)trace.push(s.t,...s.y,...out)
      checksum+=out[0]
    }
  }
  const ref=[]
  run(solvers[1],ref)
  for(const s of solvers){
    const trace=[]
    run(s,trace)
    assert.deepEqual(trace,ref)
  }
  const times=solvers.map(()=>[])
  for(let i=0;i<16;i++)for(let j=0;j<3;j++){
    const k=(j+i)%3
    const start=performance.now()
    for(let r=0;r<repeat;++r)run(solvers[k])
    if(i>=3) times[k].push((performance.now()-start)*1000/repeat)
  }
  console.log(name,solvers[1].stats.accepted,'median us per solve, dense each step',times.map(group=>group.sort((a,b)=>a-b)[6].toFixed(2)))
}
assert.ok(Number.isFinite(checksum))

const options = {rtol:1e-13,atol:1e-13}
const syzygy = {name:'syzygy',g:(_,y)=>signedArea(y),slope:(_,y)=>signedAreaRate(y)}
const eight = SIMO.E
for (const [sys,initial,to] of [
  [burrau.system,burrau.y0,20],
  [system,startState(eight.x,eight.y),eight.period*1.01],
]) {
  const stepper = new RegularizedStepper(sys,options)
  const sampleAt = Array.from({length:401},(_,i)=>to*(i/400))
  const run = solve(stepper,initial,{from:0,to,sampleAt,events:[syzygy]})
  assert.equal(run.status,'ok')
  const switches = stepper.switches
  const detector = new SyzygyDetector()
  const reference = []
  stepper.reset(0,initial)
  detector.begin(0,initial)
  while(stepper.t<to) {
    assert.equal(stepper.step(to),'ok')
    reference.push(...detector.scan(stepper))
  }
  assert.deepEqual(run.y,stepper.y)
  assert.equal(switches,stepper.switches)
  assert.deepEqual(run.events.map(e=>e.direction),reference.map(e=>e.direction))
  const worst = Math.max(...reference.map((e,i)=>Math.abs(e.t-run.events[i].t)))
  assert.ok(worst<1e-11)
  if (sys===system) {
    assert.equal(run.events.length,6)
    assert.ok(Math.abs(run.events[5].t-eight.period)<1e-10)
  } else {
    assert.equal(run.events.length,19)
    assert.equal(switches,18)
  }
  console.log({switches,crossings:reference.length,worstTimeDifference:worst})
}
