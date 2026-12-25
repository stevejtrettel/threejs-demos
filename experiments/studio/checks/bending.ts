// Bending geodesic in each model. Reference: the repo's hand-written study().
import { lift } from 'kit/math'
import { tangent } from 'kit/math/functions'
import { geodesicProblem, requireComplete, solve } from 'kit/math/problems'
import { geometry, immersion, method, start, study, initial } from '../../../demos/associate-geodesic/model.ts'
import { sketch } from '../core/steps.ts'
import { rerun } from './keep.ts'
import { signal, computed } from './signals.ts'

let solves=0
const natural=geometry(0,1)                       // independent of the bend
const metricOf=(a:number,s:number)=>s===1?natural:geometry(a,s)
function launch(g:typeof natural,dv:number){ solves++
  return requireComplete(solve(geodesicProblem(g.connection,{initial:tangent(start,[3,dv]),time:[0,1]}),method)).curve }

type In={angle:number,dv:number,stretch:number}
const edits:Partial<In>[]=[
  {angle:.6},{angle:.9},{dv:.1},{angle:.2,dv:.2},   // natural height
  {stretch:1.4},{angle:.5},{dv:.2},{dv:.05},{stretch:1},{angle:1},{}]

function reference(){ const s=study(); return (e:Partial<In>)=>{const a=s.update(e);return [a.lifted,s.solves] as const} }
function A(){ const k=sketch(()=>{}); solves=0
  const angle=k.input('angle',initial.angle),dv=k.input('dv',initial.dv),stretch=k.input('stretch',initial.stretch)
  const g=k.step('metric',[angle,stretch],metricOf)
  const ray=k.step('ray',[g,dv],launch)
  const X=k.step('surface',[angle,stretch],immersion)
  const path=k.step('lift',[X,ray],(X,c)=>lift(X,c))
  k.refresh()
  return (e:Partial<In>)=>{ if(e.angle!==undefined)angle.set(e.angle); if(e.dv!==undefined)dv.set(e.dv); if(e.stretch!==undefined)stretch.set(e.stretch); k.refresh(); return [path.value,solves] as const } }
function B(){ solves=0; const v:In={...initial}; let out:any
  const r=rerun(keep=>{
    const g=v.stretch===1?natural:keep(geometry,v.angle,v.stretch)
    const ray=keep(launch,g,v.dv)
    const X=keep(immersion,v.angle,v.stretch)
    out=keep(lift as any,X,ray)
  }); r.run()
  return (e:Partial<In>)=>{Object.assign(v,e);r.run();return [out,solves] as const} }
function C(){ solves=0; const angle=signal(initial.angle),dv=signal(initial.dv),stretch=signal(initial.stretch)
  const g=computed(()=>stretch()===1?natural:geometry(angle(),stretch()))
  const ray=computed(()=>launch(g(),dv()))
  const X=computed(()=>immersion(angle(),stretch()))
  const path=computed(()=>lift(X(),ray())); path()
  return (e:Partial<In>)=>{ if(e.angle!==undefined)angle.set(e.angle); if(e.dv!==undefined)dv.set(e.dv); if(e.stretch!==undefined)stretch.set(e.stretch); return [path(),solves] as const} }

const rows:Record<string,any>={}
for(const [name,make] of Object.entries({reference,A,B,C})){
  const go=make(); const counts:number[]=[]; const ends:number[][]=[]
  for(const e of edits){const [p,n]=go(e); counts.push(n); const q=p.evaluate(1); ends.push([q.x,q.y,q.z])}
  rows[name]={solves:counts.join(' '),ends}
}
for(const n of ['reference','A','B','C']) console.log(n.padEnd(10),rows[n].solves,' max diff',Math.max(...rows[n].ends.flatMap((p:number[],i:number)=>p.map((x,j)=>Math.abs(x-rows.reference.ends[i][j])))))
